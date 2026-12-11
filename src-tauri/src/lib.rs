pub mod app_state;
pub mod sqlite_index;
pub mod vault_fs;

use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use tauri::Manager;
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::sqlite_index::{IndexHealth, RebuildSummary, SearchResult};
use crate::vault_fs::{FileMetadata, TextFileReadResult, TrashResult, VaultEntry, VaultValidationResult};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfo {
    pub app_name: String,
    pub app_version: String,
    pub platform: String,
    pub locale: String,
    pub offline_only: bool,
    pub app_local_data_dir: String,
}

pub fn build_shell_info(app_local_data_dir: String) -> ShellInfo {
    ShellInfo {
        app_name: "Complete Learning Harness".to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        platform: format!("{}-{}", std::env::consts::OS, std::env::consts::ARCH),
        locale: "es".to_string(),
        offline_only: true,
        app_local_data_dir,
    }
}

fn resolve_app_local_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map_err(|err| format!("No se pudo resolver el directorio local de la aplicación: {err}"))
}

#[tauri::command]
fn get_shell_info(app: tauri::AppHandle) -> Result<ShellInfo, String> {
    let dir = resolve_app_local_data_dir(&app)?;
    Ok(build_shell_info(dir.to_string_lossy().into_owned()))
}

#[tauri::command]
async fn pick_vault_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let picked = handle.dialog().file().blocking_pick_folder();
        Ok(picked.and_then(|file_path| match file_path {
            FilePath::Path(path) => Some(path.to_string_lossy().into_owned()),
            FilePath::Url(url) => url
                .to_file_path()
                .ok()
                .map(|p| p.to_string_lossy().into_owned()),
        }))
    })
    .await
    .map_err(|err| format!("Error al abrir el selector de carpetas: {err}"))?
}

#[tauri::command]
fn validate_vault_path(
    vault_root: String,
    create_if_missing: bool,
) -> Result<VaultValidationResult, String> {
    vault_fs::validate_vault_path(&PathBuf::from(vault_root), create_if_missing)
}

#[tauri::command]
fn list_entries(
    vault_root: String,
    relative_dir: Option<String>,
    recursive: Option<bool>,
) -> Result<Vec<VaultEntry>, String> {
    vault_fs::list_entries(
        &PathBuf::from(vault_root),
        relative_dir.as_deref(),
        recursive.unwrap_or(true),
    )
}

#[tauri::command]
fn read_text_file(vault_root: String, relative_path: String) -> Result<TextFileReadResult, String> {
    vault_fs::read_text_file(&PathBuf::from(vault_root), &relative_path)
}

#[tauri::command]
fn write_text_file_atomic(
    vault_root: String,
    relative_path: String,
    content: String,
    expected_sha256: Option<String>,
) -> Result<FileMetadata, String> {
    vault_fs::write_text_file_atomic(
        &PathBuf::from(vault_root),
        &relative_path,
        &content,
        expected_sha256.as_deref(),
    )
}

#[tauri::command]
fn read_file_metadata(vault_root: String, relative_path: String) -> Result<FileMetadata, String> {
    vault_fs::read_file_metadata(&PathBuf::from(vault_root), &relative_path)
}

#[tauri::command]
fn create_folder(vault_root: String, relative_path: String) -> Result<(), String> {
    vault_fs::create_folder(&PathBuf::from(vault_root), &relative_path)
}

#[tauri::command]
fn rename_entry(
    vault_root: String,
    from_relative_path: String,
    to_relative_path: String,
) -> Result<(), String> {
    vault_fs::rename_entry(
        &PathBuf::from(vault_root),
        &from_relative_path,
        &to_relative_path,
    )
}

#[tauri::command]
fn move_entry(
    vault_root: String,
    from_relative_path: String,
    to_relative_path: String,
) -> Result<(), String> {
    vault_fs::move_entry(
        &PathBuf::from(vault_root),
        &from_relative_path,
        &to_relative_path,
    )
}

#[tauri::command]
fn trash_entry(
    app: tauri::AppHandle,
    vault_root: String,
    relative_path: String,
) -> Result<TrashResult, String> {
    let app_data = resolve_app_local_data_dir(&app)?;
    let vault_path = PathBuf::from(&vault_root);
    let state_dir = app_state::get_vault_state_dir(&app_data, &vault_path);
    vault_fs::trash_entry(&vault_path, &relative_path, &state_dir, true)
}

#[tauri::command]
fn entry_exists(vault_root: String, relative_path: String) -> Result<bool, String> {
    vault_fs::exists(&PathBuf::from(vault_root), &relative_path)
}

#[tauri::command]
fn get_app_state_dir(app: tauri::AppHandle) -> Result<String, String> {
    let dir = resolve_app_local_data_dir(&app)?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
fn get_vault_state_dir(app: tauri::AppHandle, vault_root: String) -> Result<String, String> {
    let dir = resolve_app_local_data_dir(&app)?;
    let state = app_state::get_vault_state_dir(&dir, &PathBuf::from(vault_root));
    Ok(state.to_string_lossy().into_owned())
}

#[tauri::command]
fn read_state_json(
    app: tauri::AppHandle,
    vault_root: Option<String>,
    relative_state_path: String,
) -> Result<Option<Value>, String> {
    let dir = resolve_app_local_data_dir(&app)?;
    let root_buf = vault_root.map(PathBuf::from);
    app_state::read_state_json(&dir, root_buf.as_deref(), &relative_state_path)
}

#[tauri::command]
fn write_state_json(
    app: tauri::AppHandle,
    vault_root: Option<String>,
    relative_state_path: String,
    data: Value,
) -> Result<(), String> {
    let dir = resolve_app_local_data_dir(&app)?;
    let root_buf = vault_root.map(PathBuf::from);
    app_state::write_state_json(&dir, root_buf.as_deref(), &relative_state_path, &data)
}

#[tauri::command]
fn delete_vault_state(app: tauri::AppHandle, vault_root: String) -> Result<(), String> {
    let dir = resolve_app_local_data_dir(&app)?;
    app_state::delete_vault_state(&dir, &PathBuf::from(vault_root))
}

#[tauri::command]
fn write_conflict_backup(
    app: tauri::AppHandle,
    vault_root: String,
    original_relative_path: String,
    content_bytes: Vec<u8>,
    timestamp_iso: String,
) -> Result<String, String> {
    let dir = resolve_app_local_data_dir(&app)?;
    app_state::write_conflict_backup(
        &dir,
        &PathBuf::from(vault_root),
        &original_relative_path,
        &content_bytes,
        Some(&timestamp_iso),
    )
}

#[tauri::command]
fn index_check_health(app: tauri::AppHandle, vault_root: String) -> Result<IndexHealth, String> {
    let app_data = resolve_app_local_data_dir(&app)?;
    let state_dir = app_state::get_vault_state_dir(&app_data, &PathBuf::from(vault_root));
    sqlite_index::check_health(&state_dir)
}

#[tauri::command]
fn index_rebuild_from_vault(
    app: tauri::AppHandle,
    vault_root: String,
) -> Result<RebuildSummary, String> {
    let app_data = resolve_app_local_data_dir(&app)?;
    let vault_path = PathBuf::from(&vault_root);
    let state_dir = app_state::get_vault_state_dir(&app_data, &vault_path);
    sqlite_index::rebuild_index_from_vault(&vault_path, &state_dir)
}

#[tauri::command]
fn index_search_fts(
    app: tauri::AppHandle,
    vault_root: String,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<SearchResult>, String> {
    let app_data = resolve_app_local_data_dir(&app)?;
    let state_dir = app_state::get_vault_state_dir(&app_data, &PathBuf::from(vault_root));
    let db_path = sqlite_index::index_db_path(&state_dir);
    let mut conn = sqlite_index::open_connection(&db_path)?;
    sqlite_index::run_migrations(&mut conn)?;
    sqlite_index::search_fts(&conn, &query, limit.unwrap_or(50))
}

#[tauri::command]
fn index_delete(app: tauri::AppHandle, vault_root: String) -> Result<(), String> {
    let app_data = resolve_app_local_data_dir(&app)?;
    let state_dir = app_state::get_vault_state_dir(&app_data, &PathBuf::from(vault_root));
    sqlite_index::delete_index(&state_dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_shell_info,
            pick_vault_folder,
            validate_vault_path,
            list_entries,
            read_text_file,
            write_text_file_atomic,
            read_file_metadata,
            create_folder,
            rename_entry,
            move_entry,
            trash_entry,
            entry_exists,
            get_app_state_dir,
            get_vault_state_dir,
            read_state_json,
            write_state_json,
            delete_vault_state,
            write_conflict_backup,
            index_check_health,
            index_rebuild_from_vault,
            index_search_fts,
            index_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::build_shell_info;

    #[test]
    fn shell_info_defaults_are_spanish_and_offline() {
        let info = build_shell_info("C:\\Temp\\clh-state".to_string());
        assert_eq!(info.app_name, "Complete Learning Harness");
        assert_eq!(info.locale, "es");
        assert!(info.offline_only);
        assert_eq!(info.app_local_data_dir, "C:\\Temp\\clh-state");
    }
}
