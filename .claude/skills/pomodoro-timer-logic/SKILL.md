---
name: pomodoro-timer-logic
description: Lógica del temporizador pomodoro (máquina de estados, tiempo exacto, ciclos). Usar al implementar o cambiar el timer.
---

- No contar segundos con setInterval acumulando restas (deriva y se congela en segundo plano). Guardar `endsAt = Date.now() + remainingMs` y calcular lo restante contra el reloj en cada tick (250ms).
- Pausar guarda remainingMs; reanudar recalcula endsAt.
- Estados: idle | focus | shortBreak | longBreak, cada uno running o paused.
- Ciclo por defecto: 25 min enfoque, 5 descanso corto, cada 4 enfoques un descanso largo de 15. Todo configurable.
- Al terminar una fase: sonido suave (WebAudio, sin archivos), notificación nativa, y auto-iniciar la siguiente solo si el ajuste está activo.
- Persistir ajustes y contador de sesiones del día. Al reabrir, si endsAt ya pasó, avanzar de fase sin sonido en bucle.
- La lógica va en un módulo puro (src/timer.ts) con pruebas Vitest: transiciones, pausa/reanudar, ciclo largo, expiración mientras la app estaba cerrada.
