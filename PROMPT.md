# Prompt inicial — Cozy Pomodoro

Pega todo lo que está dentro del bloque en tu agente (opencode / Claude Code), abierto en esta carpeta.

```text
Eres un ingeniero de software senior. Construye "Cozy Pomodoro" (nombre del proyecto y del paquete: cozy-pomodoro), una app de escritorio para Windows 10/11: un temporizador Pomodoro con interfaz "cozy" (cálida, suave, acogedora).

ANTES DE ESCRIBIR CÓDIGO
Lee AGENTS.md. Carga y sigue estos skills, en este orden: tauri2-windows-desktop, pomodoro-timer-logic, cozy-ui-system, frontend-design (están en .claude/skills/). Si alguno no se puede cargar, avísame y continúa con las reglas de este prompt.

STACK (obligatorio)
Tauri 2 + Vite + TypeScript, sin framework de UI (DOM + módulos). Vitest para pruebas. Fuentes empaquetadas con @fontsource (Fraunces y Nunito), sin CDN. La app debe funcionar 100% offline.

NOMBRES (obligatorio)
- package.json name: cozy-pomodoro
- Cargo.toml package name: cozy-pomodoro
- tauri.conf.json: productName "Cozy Pomodoro", identifier com.tuusuario.cozypomodoro (pregúntame por el usuario si no lo conoces), título de ventana "Cozy Pomodoro"

FUNCIONALIDAD
1. Pantalla principal: anillo de progreso circular grande con el tiempo restante en el centro, nombre de la fase debajo, botones Iniciar/Pausar, Reiniciar y Saltar fase, y puntos que muestran el progreso del ciclo (4 enfoques).
2. Fases: Enfoque 25 min, Descanso corto 5, Descanso largo 15 cada 4 enfoques. Todo configurable.
3. Panel de ajustes: duraciones, intervalo del descanso largo, auto-iniciar siguiente fase, sonido on/off, notificaciones on/off, iniciar con Windows, tema (claro/oscuro/sistema).
4. Contador de pomodoros completados hoy (persistente, se reinicia cada día).
5. Bandeja del sistema: menú (Mostrar/Ocultar, Iniciar/Pausar, Salir) y tooltip que empieza con "Cozy Pomodoro" y muestra el tiempo restante. Cerrar la ventana la oculta a la bandeja; solo "Salir" cierra de verdad.
6. Notificación nativa y sonido suave (WebAudio) al terminar cada fase.
7. Instancia única: abrir una segunda vez enfoca la ventana existente.
8. Atajos de teclado: Espacio = iniciar/pausar, R = reiniciar, S = saltar.
9. El título de la ventana muestra el tiempo restante (ej. "23:41 · Enfoque · Cozy Pomodoro").

DISEÑO
Aplica cozy-ui-system: paleta crema/terracota/salvia/azul polvo, tipografía Fraunces + Nunito, radios grandes, sombras cálidas, grano sutil, transiciones suaves de color entre fases, modo oscuro cálido, prefers-reduced-motion, textos amables en español. Ventana de 380x560, no redimensionable, centrada. Evita cualquier apariencia genérica de plantilla.

CALIDAD
- La lógica del timer en src/timer.ts, pura, con pruebas Vitest (transiciones, pausa/reanudar, ciclo largo, expiración con la app cerrada).
- TypeScript estricto, sin `any`, sin dependencias innecesarias.
- Ícono de la app y de la bandeja: genéralos tú como SVG/PNG propios (tomate o taza simple y cálida) y crea todos los tamaños con `npx tauri icon`.
- Actualiza README.md con cómo ejecutar, compilar e instalar la app (en español, corto).

PROCESO
Esta carpeta ya existe y contiene .claude/, AGENTS.md, PROMPT.md, README.md y scripts/. NO borres nada de eso.
Trabaja en fases y verifica cada una antes de seguir:
 F0. Ejecuta `powershell -ExecutionPolicy Bypass -File scripts/check-prereqs.ps1`. Si falta algo, detente y dime qué instalar.
 F1. Scaffold: la carpeta no está vacía, así que crea el proyecto Tauri (`npm create tauri-app@latest`, TypeScript + vanilla, nombre cozy-pomodoro) en una carpeta temporal hermana (../cozy-pomodoro-scaffold), copia su contenido aquí (sin sobrescribir .claude, AGENTS.md, PROMPT.md, scripts; fusiona README.md y .gitignore) y borra la temporal. Limpia la plantilla, aplica los NOMBRES de arriba y ventana 380x560. Verifica: `npm install` y `npm run tauri dev` abre la ventana.
 F2. src/timer.ts + pruebas. Verifica: `npx vitest run` en verde.
 F3. UI cozy completa + ajustes + persistencia. Verifica: `npm run build` sin errores.
 F4. Rust: bandeja, ocultar al cerrar, notificaciones, autoarranque, instancia única, capabilities. Verifica: `cargo check` en src-tauri.
 F5. Pulido: atajos, título dinámico, accesibilidad, README. Verifica: `npm run tauri build` genera el instalador (.msi/.exe) en src-tauri/target/release/bundle/.

REGLAS
- Si falta una herramienta (Rust, Build Tools, Node), detente y dime exactamente qué instalar y con qué comando winget; no inventes workarounds.
- No uses APIs de Tauri 1.
- Al terminar cada fase, resume en 3 líneas qué hiciste y qué verificaste. No sigas si una verificación falla: corrige primero.
- Al final, dame una lista corta de cosas que debo comprobar a mano (tema oscuro, bandeja, y una notificación real con un ciclo de 1 minuto).
```

## Atajo: pedir por fases

Para ver la interfaz antes de meter Rust, pega el prompt y añade al final:

> Ejecuta solo F0 a F3 y detente para que yo revise.

Luego: "Continúa con F4 y F5."
