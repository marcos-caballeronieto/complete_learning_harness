use crate::vault_fs::{
    atomic_write_bytes, resolve_vault_relative_path, sha256_hex, system_time_to_compact_stamp,
};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub fn derive_vault_id(vault_root: &Path) -> String {
    let canonical = fs::canonicalize(vault_root).unwrap_or_else(|_| vault_root.to_path_buf());
    let mut normalized = canonical.to_string_lossy().replace('\\', "/");
    if cfg!(windows) {
        normalized = normalized.to_ascii_lowercase();
    }
    let digest = sha256_hex(normalized.as_bytes());
    digest[..16].to_string()
}

pub fn get_vault_state_dir(app_local_data_dir: &Path, vault_root: &Path) -> PathBuf {
    app_local_data_dir
        .join("vaults")
        .join(derive_vault_id(vault_root))
}

fn resolve_state_base(app_local_data_dir: &Path, vault_root: Option<&Path>) -> PathBuf {
    match vault_root {
        Some(root) => get_vault_state_dir(app_local_data_dir, root),
        None => app_local_data_dir.to_path_buf(),
    }
}

pub fn read_state_json(
    app_local_data_dir: &Path,
    vault_root: Option<&Path>,
    relative_state_path: &str,
) -> Result<Option<Value>, String> {
    let base = resolve_state_base(app_local_data_dir, vault_root);
    let target = resolve_vault_relative_path(&base, relative_state_path, false)?;
    if !target.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&target)
        .map_err(|err| format!("No se pudo leer estado JSON '{relative_state_path}': {err}"))?;
    let parsed: Value = serde_json::from_str(&raw)
        .map_err(|err| format!("Estado JSON inválido en '{relative_state_path}': {err}"))?;
    Ok(Some(parsed))
}

pub fn write_state_json(
    app_local_data_dir: &Path,
    vault_root: Option<&Path>,
    relative_state_path: &str,
    value: &Value,
) -> Result<(), String> {
    let base = resolve_state_base(app_local_data_dir, vault_root);
    let target = resolve_vault_relative_path(&base, relative_state_path, false)?;
    let serialized = serde_json::to_string_pretty(value)
        .map_err(|err| format!("No se pudo serializar estado JSON: {err}"))?;
    atomic_write_bytes(&target, serialized.as_bytes())
}

pub fn delete_vault_state(app_local_data_dir: &Path, vault_root: &Path) -> Result<(), String> {
    let state_dir = get_vault_state_dir(app_local_data_dir, vault_root);
    if state_dir.exists() {
        fs::remove_dir_all(&state_dir)
            .map_err(|err| format!("No se pudo eliminar el estado local de la bóveda: {err}"))?;
    }
    Ok(())
}

pub fn write_conflict_backup(
    app_local_data_dir: &Path,
    vault_root: &Path,
    original_relative_path: &str,
    content_bytes: &[u8],
    timestamp_iso: Option<&str>,
) -> Result<String, String> {
    let state_dir = get_vault_state_dir(app_local_data_dir, vault_root);
    let backups_dir = state_dir.join("conflict-backups");
    let stamp = match timestamp_iso {
        Some(iso) if !iso.trim().is_empty() => iso.replace([':', '-', '.'], ""),
        _ => system_time_to_compact_stamp(SystemTime::now()),
    };
    let sanitized = original_relative_path
        .replace('\\', "/")
        .trim_matches('/')
        .replace('/', "__");
    let target = backups_dir.join(format!("{stamp}_{sanitized}.conflict-backup.md"));
    atomic_write_bytes(&target, content_bytes)?;
    Ok(target.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::TempDir;

    #[test]
    fn vault_state_stays_outside_vault_and_delete_preserves_markdown() {
        let dir = TempDir::new().unwrap();
        let app_data = dir.path().join("app-data");
        let vault = dir.path().join("vault");
        fs::create_dir_all(&vault).unwrap();
        fs::write(vault.join("nota.md"), "# Nota intacta\n").unwrap();

        let id1 = derive_vault_id(&vault);
        let id2 = derive_vault_id(&vault);
        assert_eq!(id1.len(), 16);
        assert_eq!(id1, id2);

        let state_dir = get_vault_state_dir(&app_data, &vault);
        assert!(!state_dir.starts_with(&vault));

        write_state_json(
            &app_data,
            Some(&vault),
            "state-meta.json",
            &json!({ "schemaVersion": 1 }),
        )
        .unwrap();
        let loaded = read_state_json(&app_data, Some(&vault), "state-meta.json")
            .unwrap()
            .unwrap();
        assert_eq!(loaded["schemaVersion"], 1);

        let backup_path = write_conflict_backup(
            &app_data,
            &vault,
            "Carpeta/nota.md",
            b"copia perdedora exacta",
            Some("2026-12-10T18:00:00Z"),
        )
        .unwrap();
        assert_eq!(
            fs::read(backup_path).unwrap(),
            b"copia perdedora exacta"
        );

        delete_vault_state(&app_data, &vault).unwrap();
        assert!(!state_dir.exists());
        assert_eq!(
            fs::read_to_string(vault.join("nota.md")).unwrap(),
            "# Nota intacta\n"
        );
    }
}
