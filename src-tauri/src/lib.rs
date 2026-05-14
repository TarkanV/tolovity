use tauri::WindowEvent;
use tauri::Manager; 

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                // If it's the coach window, hide it instead of closing it
                if window.label() == "coach" {
                    window.hide().unwrap();
                    api.prevent_close();
                }
            }
            _ => {}
        }) 
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                let label = window.label();
                
                // 1. If it's the coach window, just hide it (Don't kill the app)
                if label == "coach" {
                    window.hide().unwrap();
                    api.prevent_close();
                } 
                // 2. NEW: If it's the main window, kill the entire application
                else if label == "main" {
                    window.app_handle().exit(0);
                }
            }
            _ => {}
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
