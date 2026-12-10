use serde::Serialize;
use tauri::Manager;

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

#[tauri::command]
fn get_shell_info(app: tauri::AppHandle) -> Result<ShellInfo, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|err| format!("No se pudo resolver el directorio local de la aplicación: {err}"))?;
    Ok(build_shell_info(dir.to_string_lossy().into_owned()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_shell_info])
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
