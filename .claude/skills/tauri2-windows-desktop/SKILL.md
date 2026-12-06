---
name: tauri2-windows-desktop
description: Reglas para apps de escritorio con Tauri 2 en Windows (bandeja, notificaciones, autoarranque, instancia única, permisos). Usar antes de tocar src-tauri.
---

- Usar SOLO Tauri 2. Prohibido: tauri::Builder::system_tray, SystemTray, allowlist en tauri.conf.json (son de v1).
- Bandeja: feature `tray-icon` en Cargo.toml; crear con TrayIconBuilder dentro de `setup`. Menú: Mostrar/Ocultar, Iniciar/Pausar, Salir.
- Cerrar la ventana oculta a la bandeja (on_window_event CloseRequested -> hide + prevent_close). Salir real solo desde el menú de la bandeja.
- Plugins oficiales: notification, autostart, single-instance, store (persistencia). Registrar en lib.rs y declarar permisos en src-tauri/capabilities/default.json.
- Notificaciones en Windows: en `tauri dev` el toast puede mostrar otra identidad de app; el comportamiento definitivo se ve con el instalador (`tauri build`). No tratarlo como bug.
- Tooltip de la bandeja: actualizar como máximo 1 vez por minuto para no gastar CPU.
- Identificador reverso único en tauri.conf.json (com.tuusuario.cozypomodoro), ventana 380x560, no redimensionable, centrada.
- Verificar con: `cargo check` en src-tauri, `npm run build`, y `npm run tauri build`.
