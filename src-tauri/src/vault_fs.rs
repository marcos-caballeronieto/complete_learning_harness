use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultValidationResult {
    pub valid: bool,
    pub canonical_path: String,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultEntry {
    pub relative_path: String,
    pub name: String,
    pub kind: String,
    pub extension: Option<String>,
    pub is_markdown: bool,
    pub is_hidden: bool,
    pub size: u64,
    pub modified_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FileMetadata {
    pub size: u64,
    pub created_at: Option<String>,
    pub modified_at: Option<String>,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TextFileReadResult {
    pub relative_path: String,
    pub content: String,
    pub metadata: FileMetadata,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TrashResult {
    pub recovered_by_os: bool,
    pub mechanism: String,
    pub backup_path: Option<String>,
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn normalize_relative_path(path: &Path) -> String {
    path.components()
        .filter_map(|c| match c {
            Component::Normal(s) => Some(s.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/")
}

pub fn system_time_to_iso8601(time: SystemTime) -> String {
    let duration = time
        .duration_since(UNIX_EPOCH)
        .unwrap_or_else(|_| std::time::Duration::from_secs(0));
    let total_secs = duration.as_secs() as i64;
    let millis = duration.subsec_millis();

    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let hour = secs_of_day / 3_600;
    let minute = (secs_of_day % 3_600) / 60;
    let second = secs_of_day % 60;

    // Howard Hinnant civil_from_days algorithm (UTC)
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if month <= 2 { 1 } else { 0 };

    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z")
}

pub fn system_time_to_compact_stamp(time: SystemTime) -> String {
    let iso = system_time_to_iso8601(time);
    iso.replace([':', '-', '.'], "")
}

pub fn resolve_vault_relative_path(
    vault_root: &Path,
    relative_path: &str,
    allow_empty: bool,
) -> Result<PathBuf, String> {
    if relative_path.contains('\0') {
        return Err("La ruta contiene caracteres nulos inválidos.".to_string());
    }

    let normalized_input = relative_path.replace('\\', "/");
    let trimmed = normalized_input.trim_matches('/');

    if trimmed.is_empty() {
        if allow_empty {
            return Ok(vault_root.to_path_buf());
        }
        return Err("La ruta relativa no puede estar vacía.".to_string());
    }

    if normalized_input.starts_with('/') {
        return Err("No se permiten rutas absolutas dentro de la bóveda.".to_string());
    }

    let rel = Path::new(trimmed);
    let mut resolved = vault_root.to_path_buf();

    for component in rel.components() {
        match component {
            Component::Normal(part) => resolved.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!(
                    "Ruta relativa fuera de los límites de la bóveda: {relative_path}"
                ));
            }
        }
    }

    Ok(resolved)
}

pub fn validate_vault_path(
    vault_root: &Path,
    create_if_missing: bool,
) -> Result<VaultValidationResult, String> {
    if !vault_root.exists() {
        if create_if_missing {
            fs::create_dir_all(vault_root).map_err(|err| {
                format!("No se pudo crear la carpeta de la bóveda: {err}")
            })?;
        } else {
            return Ok(VaultValidationResult {
                valid: false,
                canonical_path: vault_root.to_string_lossy().into_owned(),
                reason: Some("La carpeta seleccionada no existe.".to_string()),
            });
        }
    }

    if !vault_root.is_dir() {
        return Ok(VaultValidationResult {
            valid: false,
            canonical_path: vault_root.to_string_lossy().into_owned(),
            reason: Some("La ruta seleccionada no es una carpeta.".to_string()),
        });
    }

    let canonical = fs::canonicalize(vault_root)
        .map_err(|err| format!("No se pudo resolver la ruta de la bóveda: {err}"))?;

    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            if let Ok(canonical_exe_dir) = fs::canonicalize(exe_dir) {
                if canonical.starts_with(&canonical_exe_dir) {
                    return Ok(VaultValidationResult {
                        valid: false,
                        canonical_path: canonical.to_string_lossy().into_owned(),
                        reason: Some(
                            "La bóveda no puede ubicarse dentro de la carpeta de instalación de la aplicación."
                                .to_string(),
                        ),
                    });
                }
            }
        }
    }

    // Verify readability
    fs::read_dir(&canonical)
        .map_err(|err| format!("No se puede leer la carpeta de la bóveda: {err}"))?;

    Ok(VaultValidationResult {
        valid: true,
        canonical_path: canonical.to_string_lossy().into_owned(),
        reason: None,
    })
}

pub fn list_entries(
    vault_root: &Path,
    relative_dir: Option<&str>,
    recursive: bool,
) -> Result<Vec<VaultEntry>, String> {
    let start_rel = relative_dir.unwrap_or("");
    let start_dir = resolve_vault_relative_path(vault_root, start_rel, true)?;

    if !start_dir.exists() || !start_dir.is_dir() {
        return Err("La carpeta solicitada no existe en la bóveda.".to_string());
    }

    let mut entries = Vec::new();
    collect_entries_in_dir(vault_root, &start_dir, recursive, &mut entries)?;
    entries.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
    Ok(entries)
}

fn collect_entries_in_dir(
    vault_root: &Path,
    current_dir: &Path,
    recursive: bool,
    out: &mut Vec<VaultEntry>,
) -> Result<(), String> {
    let read_dir = fs::read_dir(current_dir)
        .map_err(|err| format!("No se pudo listar la carpeta: {err}"))?;

    for item in read_dir {
        let dir_entry = item.map_err(|err| format!("Error al leer entrada: {err}"))?;
        let path = dir_entry.path();
        let meta = dir_entry
            .metadata()
            .map_err(|err| format!("Error al leer metadatos: {err}"))?;
        let rel = path
            .strip_prefix(vault_root)
            .map_err(|err| format!("Error al calcular ruta relativa: {err}"))?;
        let relative_path = normalize_relative_path(rel);
        let name = dir_entry.file_name().to_string_lossy().into_owned();
        let is_hidden = name.starts_with('.');
        let is_dir = meta.is_dir();

        let extension = if is_dir {
            None
        } else {
            path.extension()
                .map(|ext| ext.to_string_lossy().to_ascii_lowercase())
        };
        let is_markdown = extension.as_deref() == Some("md");

        out.push(VaultEntry {
            relative_path,
            name,
            kind: if is_dir {
                "folder".to_string()
            } else {
                "file".to_string()
            },
            extension,
            is_markdown,
            is_hidden,
            size: if is_dir { 0 } else { meta.len() },
            modified_at: meta.modified().ok().map(system_time_to_iso8601),
        });

        if is_dir && recursive {
            collect_entries_in_dir(vault_root, &path, true, out)?;
        }
    }

    Ok(())
}

pub fn read_file_metadata(vault_root: &Path, relative_path: &str) -> Result<FileMetadata, String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;
    let bytes = fs::read(&target)
        .map_err(|err| format!("No se pudo leer el archivo '{relative_path}': {err}"))?;
    let meta = fs::metadata(&target)
        .map_err(|err| format!("No se pudieron leer metadatos de '{relative_path}': {err}"))?;

    Ok(FileMetadata {
        size: meta.len(),
        created_at: meta.created().ok().map(system_time_to_iso8601),
        modified_at: meta.modified().ok().map(system_time_to_iso8601),
        sha256: sha256_hex(&bytes),
    })
}

pub fn read_text_file(vault_root: &Path, relative_path: &str) -> Result<TextFileReadResult, String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;
    let bytes = fs::read(&target)
        .map_err(|err| format!("No se pudo leer el archivo '{relative_path}': {err}"))?;
    let content = String::from_utf8(bytes.clone())
        .map_err(|_| format!("El archivo '{relative_path}' no es UTF-8 válido."))?;
    let meta = fs::metadata(&target)
        .map_err(|err| format!("No se pudieron leer metadatos de '{relative_path}': {err}"))?;

    Ok(TextFileReadResult {
        relative_path: normalize_relative_path(Path::new(relative_path)),
        content,
        metadata: FileMetadata {
            size: meta.len(),
            created_at: meta.created().ok().map(system_time_to_iso8601),
            modified_at: meta.modified().ok().map(system_time_to_iso8601),
            sha256: sha256_hex(&bytes),
        },
    })
}

pub fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "La ruta de destino no tiene carpeta padre.".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|err| format!("No se pudo crear la carpeta padre: {err}"))?;

    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("note");
    let temp_name = format!(".{file_name}.clh-tmp-{}", Uuid::new_v4());
    let temp_path = parent.join(temp_name);

    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|err| format!("No se pudo crear archivo temporal: {err}"))?;

        file.write_all(bytes)
            .map_err(|err| format!("Error al escribir archivo temporal: {err}"))?;
        file.flush()
            .map_err(|err| format!("Error al vaciar búfer del archivo temporal: {err}"))?;
        file.sync_all()
            .map_err(|err| format!("Error al sincronizar archivo temporal en disco: {err}"))?;
        drop(file);

        fs::rename(&temp_path, target)
            .map_err(|err| format!("Error al reemplazar archivo de forma atómica: {err}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }

    write_result
}

pub fn write_text_file_atomic(
    vault_root: &Path,
    relative_path: &str,
    content: &str,
    expected_sha256: Option<&str>,
) -> Result<FileMetadata, String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;

    if let Some(expected) = expected_sha256 {
        if !target.exists() {
            return Err(format!(
                "CONFLICT_EXTERNAL_MODIFICATION: El archivo '{relative_path}' ya no existe en disco."
            ));
        }
        let current_bytes = fs::read(&target)
            .map_err(|err| format!("No se pudo verificar el archivo en disco: {err}"))?;
        let current_hash = sha256_hex(&current_bytes);
        if current_hash != expected {
            return Err(format!(
                "CONFLICT_EXTERNAL_MODIFICATION: El archivo '{relative_path}' cambió externamente antes de guardar."
            ));
        }
    }

    atomic_write_bytes(&target, content.as_bytes())?;
    read_file_metadata(vault_root, relative_path)
}

pub fn create_folder(vault_root: &Path, relative_path: &str) -> Result<(), String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;
    fs::create_dir_all(&target)
        .map_err(|err| format!("No se pudo crear la carpeta '{relative_path}': {err}"))
}

pub fn rename_entry(
    vault_root: &Path,
    from_relative_path: &str,
    to_relative_path: &str,
) -> Result<(), String> {
    let from = resolve_vault_relative_path(vault_root, from_relative_path, false)?;
    let to = resolve_vault_relative_path(vault_root, to_relative_path, false)?;

    if !from.exists() {
        return Err(format!("El origen '{from_relative_path}' no existe."));
    }
    if to.exists() {
        return Err(format!(
            "Ya existe un elemento en el destino '{to_relative_path}'."
        ));
    }

    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("No se pudo preparar la carpeta destino: {err}"))?;
    }

    fs::rename(&from, &to)
        .map_err(|err| format!("No se pudo renombrar '{from_relative_path}': {err}"))
}

pub fn move_entry(
    vault_root: &Path,
    from_relative_path: &str,
    to_relative_path: &str,
) -> Result<(), String> {
    rename_entry(vault_root, from_relative_path, to_relative_path)
}

pub fn trash_entry(
    vault_root: &Path,
    relative_path: &str,
    fallback_state_dir: &Path,
    use_os_trash: bool,
) -> Result<TrashResult, String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;
    if !target.exists() {
        return Err(format!("No se encontró '{relative_path}' para eliminar."));
    }

    #[cfg(not(target_os = "android"))]
    if use_os_trash {
        if trash::delete(&target).is_ok() {
            return Ok(TrashResult {
                recovered_by_os: true,
                mechanism: "os-trash".to_string(),
                backup_path: None,
            });
        }
    }

    #[cfg(target_os = "android")]
    let _ = use_os_trash;

    let trash_dir = fallback_state_dir.join("trash");
    fs::create_dir_all(&trash_dir)
        .map_err(|err| format!("No se pudo preparar la papelera local de respaldo: {err}"))?;

    let sanitized = normalize_relative_path(Path::new(relative_path)).replace('/', "__");
    let stamp = system_time_to_compact_stamp(SystemTime::now());
    let backup_path = trash_dir.join(format!("{stamp}_{sanitized}"));

    if fs::rename(&target, &backup_path).is_err() {
        // Cross-volume fallback: copy first, then remove original
        copy_path_recursively(&target, &backup_path)?;
        if target.is_dir() {
            fs::remove_dir_all(&target)
                .map_err(|err| format!("No se pudo eliminar carpeta original tras respaldo: {err}"))?;
        } else {
            fs::remove_file(&target)
                .map_err(|err| format!("No se pudo eliminar archivo original tras respaldo: {err}"))?;
        }
    }

    Ok(TrashResult {
        recovered_by_os: false,
        mechanism: "app-state-trash".to_string(),
        backup_path: Some(backup_path.to_string_lossy().into_owned()),
    })
}

fn copy_path_recursively(src: &Path, dst: &Path) -> Result<(), String> {
    if src.is_dir() {
        fs::create_dir_all(dst)
            .map_err(|err| format!("No se pudo copiar carpeta a papelera: {err}"))?;
        for entry in fs::read_dir(src).map_err(|err| format!("Error leyendo carpeta: {err}"))? {
            let entry = entry.map_err(|err| format!("Error leyendo entrada: {err}"))?;
            copy_path_recursively(&entry.path(), &dst.join(entry.file_name()))?;
        }
    } else {
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("No se pudo crear carpeta destino: {err}"))?;
        }
        fs::copy(src, dst)
            .map_err(|err| format!("No se pudo copiar archivo a papelera: {err}"))?;
    }
    Ok(())
}

pub fn exists(vault_root: &Path, relative_path: &str) -> Result<bool, String> {
    let target = resolve_vault_relative_path(vault_root, relative_path, false)?;
    Ok(target.exists())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn validates_and_creates_vault_and_rejects_traversal() {
        let dir = TempDir::new().unwrap();
        let new_vault = dir.path().join("mi-boveda");

        let missing = validate_vault_path(&new_vault, false).unwrap();
        assert!(!missing.valid);

        let created = validate_vault_path(&new_vault, true).unwrap();
        assert!(created.valid);
        assert!(new_vault.is_dir());

        assert!(resolve_vault_relative_path(&new_vault, "../escape.md", false).is_err());
        assert!(resolve_vault_relative_path(&new_vault, "/abs/path.md", false).is_err());
    }

    #[test]
    fn writes_reads_renames_moves_and_preserves_unknown_files() {
        let dir = TempDir::new().unwrap();
        let vault = dir.path().join("vault");
        let state = dir.path().join("state");
        fs::create_dir_all(&vault).unwrap();

        create_folder(&vault, "Estudio/Gramática española").unwrap();
        assert!(exists(&vault, "Estudio/Gramática española").unwrap());

        let initial_content = "# Verbos\n\nTexto con acentos: áéíóú ñ.\n[[Conjugación]]\n";
        let meta = write_text_file_atomic(
            &vault,
            "Estudio/Gramática española/Verbos regulares.md",
            initial_content,
            None,
        )
        .unwrap();

        let read_back =
            read_text_file(&vault, "Estudio/Gramática española/Verbos regulares.md").unwrap();
        assert_eq!(read_back.content, initial_content);
        assert_eq!(read_back.metadata.sha256, meta.sha256);

        // Conflict guard rejects stale hash without overwriting
        let conflict_err = write_text_file_atomic(
            &vault,
            "Estudio/Gramática española/Verbos regulares.md",
            "overwrite attempt",
            Some("0000"),
        )
        .unwrap_err();
        assert!(conflict_err.starts_with("CONFLICT_EXTERNAL_MODIFICATION:"));
        assert_eq!(
            read_text_file(&vault, "Estudio/Gramática española/Verbos regulares.md")
                .unwrap()
                .content,
            initial_content
        );

        // Unknown external files remain untouched
        let raw_bytes: Vec<u8> = vec![0x00, 0xFF, 0x10, 0x42];
        fs::write(vault.join("externo.txt"), b"no tocar").unwrap();
        fs::write(vault.join("datos.bin"), &raw_bytes).unwrap();
        fs::write(vault.join(".stfolder"), b"").unwrap();

        let entries = list_entries(&vault, None, true).unwrap();
        assert!(entries.iter().any(|e| e.relative_path == "externo.txt" && !e.is_markdown));
        assert!(entries.iter().any(|e| e.relative_path == ".stfolder" && e.is_hidden));

        // Rename and move keep bytes identical
        rename_entry(
            &vault,
            "Estudio/Gramática española/Verbos regulares.md",
            "Estudio/Gramática española/Verbos.md",
        )
        .unwrap();
        move_entry(
            &vault,
            "Estudio/Gramática española/Verbos.md",
            "Archivo/Verbos.md",
        )
        .unwrap();
        assert_eq!(
            read_text_file(&vault, "Archivo/Verbos.md").unwrap().content,
            initial_content
        );
        assert_eq!(fs::read(vault.join("externo.txt")).unwrap(), b"no tocar");
        assert_eq!(fs::read(vault.join("datos.bin")).unwrap(), raw_bytes);

        // Trash fallback moves into app state without losing recovery copy
        let trashed = trash_entry(&vault, "Archivo/Verbos.md", &state, false).unwrap();
        assert!(!trashed.recovered_by_os);
        assert_eq!(trashed.mechanism, "app-state-trash");
        assert!(!exists(&vault, "Archivo/Verbos.md").unwrap());
        let backup = PathBuf::from(trashed.backup_path.unwrap());
        assert_eq!(fs::read_to_string(backup).unwrap(), initial_content);
    }
}
