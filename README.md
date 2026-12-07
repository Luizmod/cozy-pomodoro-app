# Cozy Pomodoro

Temporizador Pomodoro de escritorio para Windows 10/11 con una interfaz cálida y tranquila. Funciona 100% offline: fuentes empaquetadas, sin CDN y sin telemetría.

Hecho con Tauri 2 + Vite + TypeScript, sin framework de UI.

## Requisitos

- Node.js 20 o superior
- Rust (stable) con las Visual Studio Build Tools (C++)
- WebView2 Runtime (viene con Windows 11 y con Edge en Windows 10)

Puedes comprobar todo con:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check-prereqs.ps1
```

## Uso

```powershell
npm install
npm run tauri dev
```

## Pruebas

La lógica del temporizador vive en `src/timer.ts` y se prueba con Vitest:

```powershell
npx vitest run
```

## Compilar el instalador

```powershell
npm run tauri build
```

El instalador (MSI y NSIS) queda en `src-tauri/target/release/bundle/`.

## Cómo se usa la app

- **Iniciar / Pausar**: botón principal o la tecla `Espacio`.
- **Gong suave**: avisa al iniciar manualmente un enfoque desde el botón principal o con `Espacio`. Suena si «Sonido suave al terminar» está habilitado y el inicio automático está desactivado.
- **Reiniciar**: vuelve la fase actual a su duración completa (`R`).
- **Saltar**: pasa a la siguiente fase sin contar el pomodoro (`S`).
- **Aviso de fin de fase**: la campanita indica que terminó el enfoque. Un cuenco tibetano señala el fin de los descansos cortos y largos. Ambos avisos se controlan con «Sonido suave al terminar» en Ajustes.
- **Ambiente**: reproduce lluvia, tormenta, bosque nocturno, tarde ventosa o riachuelo acogedor. Puedes ajustar el volumen y pausar el sonido desde el mismo panel. Las grabaciones vienen incluidas en la app y funcionan sin conexión. La selección y el volumen se guardan entre sesiones. Consulta las [fuentes y licencias de audio](src/assets/ambient/FUENTES.md).
- **Ajustes**: duraciones, descanso largo cada N enfoques, auto-inicio, sonido, notificaciones, tema (claro / oscuro / sistema) e inicio con Windows.
- **Bandeja**: cerrar la ventana la oculta; la app sigue corriendo. El menú de la bandeja permite mostrar/ocultar, iniciar/pausar y salir.
- El contador de pomodoros del día se guarda y se reinicia solo al cambiar de fecha.

Ciclo por defecto: 25 min de enfoque, 5 min de descanso corto y 15 min de descanso largo cada 4 enfoques.
