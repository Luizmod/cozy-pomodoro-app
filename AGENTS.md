# Cozy Pomodoro (cozy-pomodoro)

App de escritorio para Windows 10/11: temporizador Pomodoro con interfaz cozy.

## Reglas permanentes
- Stack: Tauri 2 + Vite + TypeScript (sin framework de UI). Tests con Vitest.
- Idioma de la interfaz y de la documentación: español.
- Funciona 100% offline: fuentes empaquetadas, sin CDN, sin telemetría.
- Skills en .claude/skills/: tauri2-windows-desktop (siempre antes de tocar src-tauri), pomodoro-timer-logic (al tocar el timer), cozy-ui-system y frontend-design (al tocar la UI).
- Nunca usar APIs de Tauri 1 (SystemTray, allowlist).
- Verificaciones: `npx vitest run`, `npm run build`, `cargo check` (en src-tauri), `npm run tauri build`.
- Si falta una herramienta, indicar el comando winget exacto en vez de improvisar.
