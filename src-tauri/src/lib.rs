use tauri::{Manager, WindowEvent, Emitter}; 
use device_query::{DeviceQuery, DeviceState};
use std::thread;
use std::time::{Duration, Instant};


#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
    .setup(|app| {
            let app_handle = app.handle().clone();
            
            // --- WHAT CHANGED: Hardware Inactivity Thread ---
            thread::spawn(move || {
                let device_state = DeviceState::new();
                let mut last_mouse = device_state.get_mouse().coords;
                let mut last_keys = device_state.get_keys();
                let mut last_activity = Instant::now();
                let mut is_afk = false;

                loop {
                    let current_mouse = device_state.get_mouse().coords;
                    let current_keys = device_state.get_keys();

                    // If user moved mouse or pressed a key
                    if current_mouse != last_mouse || current_keys != last_keys {
                        last_mouse = current_mouse;
                        last_keys = current_keys;
                        last_activity = Instant::now();
                        
                        if is_afk {
                            let _ = app_handle.emit("system-active", ()); // They returned
                            is_afk = false;
                        }
                    } else {
                        // User is idle
                        let inactive_secs = last_activity.elapsed().as_secs();
                        
                        // We emit an idle tick to Vue every second after 5 seconds of inactivity
                        if inactive_secs >= 5 {
                            is_afk = true;
                            let _ = app_handle.emit("system-idle-tick", inactive_secs);
                        }
                    }
                    
                    thread::sleep(Duration::from_millis(1000));
                }
            });

            Ok(())
        })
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
