use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State,
};

struct TrayMenuState {
    toggle_item: MenuItem<tauri::Wry>,
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            show_main_window(app);
        }
    }
}

#[tauri::command]
fn update_tray(
    app: AppHandle,
    state: State<'_, TrayMenuState>,
    tooltip: String,
    running: bool,
) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_tooltip(Some(tooltip))
            .map_err(|error| error.to_string())?;
    }

    state
        .toggle_item
        .set_text(if running { "Pausar" } else { "Iniciar" })
        .map_err(|error| error.to_string())?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // La instancia única debe registrarse antes que el resto de plugins.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![update_tray])
        .setup(|app| {
            let show_hide = MenuItem::with_id(
                app,
                "show-hide",
                "Mostrar/Ocultar",
                true,
                None::<&str>,
            )?;
            let toggle_timer = MenuItem::with_id(
                app,
                "toggle-timer",
                "Iniciar",
                true,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_hide, &toggle_timer, &quit])?;

            let Some(icon) = app.default_window_icon().cloned() else {
                return Err("Falta el icono de la aplicación".into());
            };

            TrayIconBuilder::with_id("main")
                .icon(icon)
                .tooltip("Cozy Pomodoro")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show-hide" => toggle_main_window(app),
                    "toggle-timer" => {
                        let _ = app.emit("tray://toggle-timer", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            app.manage(TrayMenuState {
                toggle_item: toggle_timer,
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error al ejecutar Cozy Pomodoro");
}
