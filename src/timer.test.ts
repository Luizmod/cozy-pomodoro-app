import { describe, expect, it } from "vitest";
import {
  catchUp,
  createInitialState,
  currentRemainingMs,
  DEFAULT_CONFIG,
  formatTime,
  pauseTimer,
  phaseDurationMs,
  progress,
  resetTimer,
  rollDay,
  skipPhase,
  startTimer,
  tick,
  todayKey,
  type TimerConfig,
  type TimerState,
} from "./timer";

const MINUTE = 60_000;
const T0 = new Date(2026, 11, 6, 9, 0, 0).getTime();
const DAY = "2026-12-06";

const config: TimerConfig = { ...DEFAULT_CONFIG };

function fresh(): TimerState {
  return createInitialState(config, DAY);
}

function runningFocus(at = T0, cfg: TimerConfig = config): TimerState {
  return startTimer(fresh(), cfg, at);
}

describe("creación y duraciones", () => {
  it("empieza en enfoque de 25 minutos, idle y sin ciclo", () => {
    const state = fresh();
    expect(state.phase).toBe("focus");
    expect(state.status).toBe("idle");
    expect(state.remainingMs).toBe(25 * MINUTE);
    expect(state.endsAt).toBeNull();
    expect(state.cycleFocusCount).toBe(0);
    expect(state.completedFocusToday).toBe(0);
    expect(state.dayKey).toBe(DAY);
  });

  it("calcula la duración de cada fase desde la configuración", () => {
    expect(phaseDurationMs("focus", config)).toBe(25 * MINUTE);
    expect(phaseDurationMs("shortBreak", config)).toBe(5 * MINUTE);
    expect(phaseDurationMs("longBreak", config)).toBe(15 * MINUTE);
  });

  it("genera la clave del día en formato local", () => {
    expect(todayKey(new Date(2026, 0, 2, 23, 59))).toBe("2026-01-02");
  });
});

describe("iniciar, pausar y reanudar", () => {
  it("iniciar fija endsAt y descuenta contra el reloj", () => {
    const state = runningFocus();
    expect(state.status).toBe("running");
    expect(state.endsAt).toBe(T0 + 25 * MINUTE);
    expect(currentRemainingMs(state, T0 + 60_000)).toBe(24 * MINUTE);
  });

  it("pausar congela el restante y reanudar recalcula endsAt", () => {
    const running = runningFocus();
    const paused = pauseTimer(running, T0 + 10 * MINUTE);

    expect(paused.status).toBe("paused");
    expect(paused.endsAt).toBeNull();
    expect(paused.remainingMs).toBe(15 * MINUTE);

    const resumed = startTimer(paused, config, T0 + 60 * MINUTE);
    expect(resumed.status).toBe("running");
    expect(resumed.endsAt).toBe(T0 + 75 * MINUTE);
  });

  it("reiniciar devuelve la fase actual a su duración completa", () => {
    const running = runningFocus();
    const reset = resetTimer(running, config);
    expect(reset.status).toBe("idle");
    expect(reset.remainingMs).toBe(25 * MINUTE);
    expect(reset.endsAt).toBeNull();
  });
});

describe("transiciones de fase", () => {
  it("al terminar un enfoque pasa a descanso corto y cuenta el pomodoro", () => {
    const state = runningFocus();
    const { state: next, events } = tick(state, config, T0 + 25 * MINUTE);

    expect(events).toEqual([
      { phase: "focus", nextPhase: "shortBreak" },
    ]);
    expect(next.phase).toBe("shortBreak");
    expect(next.status).toBe("idle");
    expect(next.remainingMs).toBe(5 * MINUTE);
    expect(next.cycleFocusCount).toBe(1);
    expect(next.completedFocusToday).toBe(1);
  });

  it("no avanza antes de tiempo", () => {
    const state = runningFocus();
    const { state: next, events } = tick(state, config, T0 + 24 * MINUTE);
    expect(events).toHaveLength(0);
    expect(next).toBe(state);
  });

  it("con autoStartNext encadena la siguiente fase corriendo", () => {
    const autoConfig: TimerConfig = { ...config, autoStartNext: true };
    const state = runningFocus(T0, autoConfig);
    const { state: next } = tick(state, autoConfig, T0 + 25 * MINUTE);

    expect(next.phase).toBe("shortBreak");
    expect(next.status).toBe("running");
    expect(next.endsAt).toBe(T0 + 30 * MINUTE);
    expect(currentRemainingMs(next, T0 + 27 * MINUTE)).toBe(3 * MINUTE);
  });

  it("tras 4 enfoques llega el descanso largo y el ciclo se reinicia", () => {
    const autoConfig: TimerConfig = { ...config, autoStartNext: true };
    let state = runningFocus(T0, autoConfig);
    const completions: string[] = [];

    const moments = [
      T0 + 25 * MINUTE,
      T0 + 30 * MINUTE,
      T0 + 55 * MINUTE,
      T0 + 60 * MINUTE,
      T0 + 85 * MINUTE,
      T0 + 90 * MINUTE,
      T0 + 115 * MINUTE,
    ];

    for (const moment of moments) {
      const result = tick(state, autoConfig, moment);
      completions.push(...result.events.map((event) => event.phase));
      state = result.state;
    }

    expect(state.phase).toBe("longBreak");
    expect(state.status).toBe("running");
    expect(state.cycleFocusCount).toBe(4);
    expect(state.completedFocusToday).toBe(4);
    expect(completions).toEqual([
      "focus",
      "shortBreak",
      "focus",
      "shortBreak",
      "focus",
      "shortBreak",
      "focus",
    ]);

    const afterLong = tick(state, autoConfig, T0 + 130 * MINUTE).state;
    expect(afterLong.phase).toBe("focus");
    expect(afterLong.cycleFocusCount).toBe(0);
    expect(afterLong.completedFocusToday).toBe(4);
  });

  it("saltar enfoque no cuenta el pomodoro y pasa a descanso corto", () => {
    const skipped = skipPhase(fresh(), config);
    expect(skipped.phase).toBe("shortBreak");
    expect(skipped.cycleFocusCount).toBe(0);
    expect(skipped.completedFocusToday).toBe(0);
    expect(skipped.status).toBe("idle");
  });

  it("saltar descanso vuelve a enfoque y saltar descanso largo reinicia el ciclo", () => {
    const shortBreak: TimerState = { ...fresh(), phase: "shortBreak" };
    expect(skipPhase(shortBreak, config).phase).toBe("focus");

    const longBreak: TimerState = {
      ...fresh(),
      phase: "longBreak",
      cycleFocusCount: 4,
    };
    const afterLong = skipPhase(longBreak, config);
    expect(afterLong.phase).toBe("focus");
    expect(afterLong.cycleFocusCount).toBe(0);
  });
});

describe("app cerrada", () => {
  it("recupera el tiempo perdido y deja la fase que corresponde, sin eventos", () => {
    const autoConfig: TimerConfig = { ...config, autoStartNext: true };
    const state = runningFocus(T0, autoConfig);

    const caught = catchUp(state, autoConfig, T0 + 50 * MINUTE);

    expect(caught.phase).toBe("focus");
    expect(caught.status).toBe("running");
    expect(caught.endsAt).toBe(T0 + 55 * MINUTE);
    expect(caught.cycleFocusCount).toBe(1);
    expect(caught.completedFocusToday).toBe(1);
  });

  it("sin auto-inicio se detiene en la fase siguiente", () => {
    const state = runningFocus();
    const caught = catchUp(state, config, T0 + 3 * 60 * MINUTE);

    expect(caught.phase).toBe("shortBreak");
    expect(caught.status).toBe("idle");
    expect(caught.remainingMs).toBe(5 * MINUTE);
    expect(caught.completedFocusToday).toBe(1);
  });
});

describe("contador diario y presentación", () => {
  it("reinicia el contador cuando cambia el día", () => {
    const state: TimerState = {
      ...fresh(),
      completedFocusToday: 7,
    };
    const rolled = rollDay(state, "2026-12-07");
    expect(rolled.completedFocusToday).toBe(0);
    expect(rolled.dayKey).toBe("2026-12-07");
    expect(rollDay(rolled, "2026-12-07")).toBe(rolled);
  });

  it("formatea el tiempo con dos dígitos", () => {
    expect(formatTime(25 * MINUTE)).toBe("25:00");
    expect(formatTime(59_500)).toBe("01:00");
    expect(formatTime(1_000)).toBe("00:01");
    expect(formatTime(0)).toBe("00:00");
    expect(formatTime(-500)).toBe("00:00");
  });

  it("calcula el progreso de la fase", () => {
    const state = runningFocus();
    expect(progress(state, config, T0)).toBe(0);
    expect(progress(state, config, T0 + 12.5 * MINUTE)).toBeCloseTo(0.5);
    expect(progress(state, config, T0 + 30 * MINUTE)).toBe(1);
  });
});
