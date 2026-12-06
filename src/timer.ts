export type Phase = "focus" | "shortBreak" | "longBreak";

export type Status = "idle" | "running" | "paused";

export interface TimerConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartNext: boolean;
}

export interface TimerState {
  phase: Phase;
  status: Status;
  /** Duración restante congelada (pausado, idle) o nominal mientras corre. */
  remainingMs: number;
  /** Momento en que termina la fase, solo mientras corre. */
  endsAt: number | null;
  /** Enfoques completados dentro del ciclo actual (0..longBreakInterval). */
  cycleFocusCount: number;
  /** Pomodoros completados en el día indicado por dayKey. */
  completedFocusToday: number;
  /** Fecha local del contador diario, formato YYYY-MM-DD. */
  dayKey: string;
}

export interface PhaseCompleteEvent {
  phase: Phase;
  nextPhase: Phase;
}

export interface TickResult {
  state: TimerState;
  events: PhaseCompleteEvent[];
}

const MINUTE_MS = 60_000;
const MAX_CATCH_UP_STEPS = 1_000;

export const DEFAULT_CONFIG: TimerConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartNext: false,
};

export function phaseDurationMs(phase: Phase, config: TimerConfig): number {
  switch (phase) {
    case "focus":
      return Math.max(0, config.focusMinutes) * MINUTE_MS;
    case "shortBreak":
      return Math.max(0, config.shortBreakMinutes) * MINUTE_MS;
    case "longBreak":
      return Math.max(0, config.longBreakMinutes) * MINUTE_MS;
  }
}

export function todayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createInitialState(
  config: TimerConfig,
  dayKey: string,
): TimerState {
  return {
    phase: "focus",
    status: "idle",
    remainingMs: phaseDurationMs("focus", config),
    endsAt: null,
    cycleFocusCount: 0,
    completedFocusToday: 0,
    dayKey,
  };
}

/** Reinicia el contador diario cuando cambia la fecha. */
export function rollDay(state: TimerState, dayKey: string): TimerState {
  if (state.dayKey === dayKey) return state;
  return { ...state, completedFocusToday: 0, dayKey };
}

export function currentRemainingMs(state: TimerState, now: number): number {
  if (state.status === "running" && state.endsAt !== null) {
    return Math.max(0, state.endsAt - now);
  }
  return Math.max(0, state.remainingMs);
}

export function startTimer(
  state: TimerState,
  config: TimerConfig,
  now: number,
): TimerState {
  if (state.status === "running") return state;

  const remaining =
    state.remainingMs > 0
      ? state.remainingMs
      : phaseDurationMs(state.phase, config);

  return {
    ...state,
    status: "running",
    remainingMs: remaining,
    endsAt: now + remaining,
  };
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  if (state.status !== "running") return state;

  return {
    ...state,
    status: "paused",
    remainingMs: currentRemainingMs(state, now),
    endsAt: null,
  };
}

/** Vuelve la fase actual a su duración completa, sin iniciar. */
export function resetTimer(state: TimerState, config: TimerConfig): TimerState {
  return {
    ...state,
    status: "idle",
    remainingMs: phaseDurationMs(state.phase, config),
    endsAt: null,
  };
}

export function skipPhase(state: TimerState, config: TimerConfig): TimerState {
  const next = nextWhenSkipping(state);
  return {
    ...state,
    phase: next.phase,
    cycleFocusCount: next.cycleFocusCount,
    status: "idle",
    remainingMs: phaseDurationMs(next.phase, config),
    endsAt: null,
  };
}

/**
 * Avanza el temporizador hasta `now`. Si una fase terminó, emite un evento por
 * cada transición. Con autoStartNext activo encadena fases usando el reloj real.
 */
export function tick(
  state: TimerState,
  config: TimerConfig,
  now: number,
): TickResult {
  const events: PhaseCompleteEvent[] = [];

  if (state.status !== "running" || state.endsAt === null) {
    return { state, events };
  }

  let current = state;
  let steps = 0;

  while (
    current.status === "running" &&
    current.endsAt !== null &&
    current.endsAt <= now &&
    steps < MAX_CATCH_UP_STEPS
  ) {
    steps += 1;

    const finishedPhase = current.phase;
    const finishedAt = current.endsAt;
    const next = nextAfterCompletion(current, config);
    const nextDuration = phaseDurationMs(next.phase, config);
    const completedFocusToday =
      current.completedFocusToday + (finishedPhase === "focus" ? 1 : 0);

    events.push({ phase: finishedPhase, nextPhase: next.phase });

    if (config.autoStartNext) {
      current = {
        ...current,
        phase: next.phase,
        cycleFocusCount: next.cycleFocusCount,
        completedFocusToday,
        status: "running",
        remainingMs: nextDuration,
        endsAt: finishedAt + nextDuration,
      };
    } else {
      current = {
        ...current,
        phase: next.phase,
        cycleFocusCount: next.cycleFocusCount,
        completedFocusToday,
        status: "idle",
        remainingMs: nextDuration,
        endsAt: null,
      };
    }
  }

  return { state: current, events };
}

/**
 * Al reabrir la app: avanza todas las fases vencidas sin sonido ni avisos.
 * Devuelve el estado ya al día (o en la fase que esté corriendo ahora).
 */
export function catchUp(
  state: TimerState,
  config: TimerConfig,
  now: number,
): TimerState {
  return tick(state, config, now).state;
}

/** Progreso de la fase actual, de 0 a 1. */
export function progress(
  state: TimerState,
  config: TimerConfig,
  now: number,
): number {
  const duration = phaseDurationMs(state.phase, config);
  if (duration <= 0) return 1;
  const remaining = currentRemainingMs(state, now);
  return Math.min(1, Math.max(0, 1 - remaining / duration));
}

export function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function nextAfterCompletion(
  state: TimerState,
  config: TimerConfig,
): { phase: Phase; cycleFocusCount: number } {
  if (state.phase === "focus") {
    const cycleFocusCount = state.cycleFocusCount + 1;
    return {
      phase:
        cycleFocusCount >= config.longBreakInterval
          ? "longBreak"
          : "shortBreak",
      cycleFocusCount,
    };
  }

  if (state.phase === "longBreak") {
    return { phase: "focus", cycleFocusCount: 0 };
  }

  return { phase: "focus", cycleFocusCount: state.cycleFocusCount };
}

function nextWhenSkipping(state: TimerState): {
  phase: Phase;
  cycleFocusCount: number;
} {
  if (state.phase === "focus") {
    return { phase: "shortBreak", cycleFocusCount: state.cycleFocusCount };
  }

  if (state.phase === "longBreak") {
    return { phase: "focus", cycleFocusCount: 0 };
  }

  return { phase: "focus", cycleFocusCount: state.cycleFocusCount };
}
