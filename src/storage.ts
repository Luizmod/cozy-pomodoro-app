import { isAmbientScene, type AmbientScene } from "./ambient";
import {
  DEFAULT_CONFIG,
  type Phase,
  type Status,
  type TimerConfig,
  type TimerState,
} from "./timer";

export type Theme = "light" | "dark" | "system";

export interface Settings extends TimerConfig {
  soundEnabled: boolean;
  ambientScene: AmbientScene;
  ambientVolume: number;
  notificationsEnabled: boolean;
  startWithWindows: boolean;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_CONFIG,
  soundEnabled: true,
  ambientScene: "rain",
  ambientVolume: 40,
  notificationsEnabled: true,
  startWithWindows: false,
  theme: "system",
};

const SETTINGS_KEY = "cozy-pomodoro:settings";
const TIMER_KEY = "cozy-pomodoro:timer";

export function loadSettings(storage?: Storage): Settings {
  try {
    const store = storage ?? window.localStorage;
    const raw = store.getItem(SETTINGS_KEY);
    if (raw === null) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage?: Storage): void {
  try {
    const store = storage ?? window.localStorage;
    store.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la app sigue funcionando.
  }
}

export function loadTimerState(storage?: Storage): TimerState | null {
  try {
    const store = storage ?? window.localStorage;
    const raw = store.getItem(TIMER_KEY);
    if (raw === null) return null;
    return sanitizeTimerState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveTimerState(state: TimerState, storage?: Storage): void {
  try {
    const store = storage ?? window.localStorage;
    store.setItem(TIMER_KEY, JSON.stringify(state));
  } catch {
    // Igual que con los ajustes: no interrumpir el temporizador.
  }
}

function sanitizeSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS };

  return {
    focusMinutes: numberOr(value.focusMinutes, 1, 120, 25),
    shortBreakMinutes: numberOr(value.shortBreakMinutes, 1, 60, 5),
    longBreakMinutes: numberOr(value.longBreakMinutes, 1, 90, 15),
    longBreakInterval: Math.round(numberOr(value.longBreakInterval, 2, 12, 4)),
    autoStartNext: boolOr(value.autoStartNext, false),
    soundEnabled: boolOr(value.soundEnabled, true),
    ambientScene: isAmbientScene(value.ambientScene)
      ? value.ambientScene
      : DEFAULT_SETTINGS.ambientScene,
    ambientVolume: Math.round(
      numberOr(value.ambientVolume, 0, 100, DEFAULT_SETTINGS.ambientVolume),
    ),
    notificationsEnabled: boolOr(value.notificationsEnabled, true),
    startWithWindows: boolOr(value.startWithWindows, false),
    theme: themeOr(value.theme, "system"),
  };
}

function sanitizeTimerState(value: unknown): TimerState | null {
  if (!isRecord(value)) return null;

  const phase = value.phase;
  const status = value.status;
  if (!isPhase(phase) || !isStatus(status)) return null;

  const remainingMs = value.remainingMs;
  if (typeof remainingMs !== "number" || !Number.isFinite(remainingMs)) {
    return null;
  }

  const endsAt =
    typeof value.endsAt === "number" && Number.isFinite(value.endsAt)
      ? value.endsAt
      : null;

  if (status === "running" && endsAt === null) return null;

  const cycleFocusCount = integerOr(value.cycleFocusCount, 0);
  const completedFocusToday = integerOr(value.completedFocusToday, 0);
  const dayKey =
    typeof value.dayKey === "string" && value.dayKey.length > 0
      ? value.dayKey
      : null;

  if (dayKey === null) return null;

  return {
    phase,
    status,
    remainingMs: Math.max(0, remainingMs),
    endsAt,
    cycleFocusCount,
    completedFocusToday,
    dayKey,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPhase(value: unknown): value is Phase {
  return value === "focus" || value === "shortBreak" || value === "longBreak";
}

function isStatus(value: unknown): value is Status {
  return value === "idle" || value === "running" || value === "paused";
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function numberOr(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function integerOr(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
}

function themeOr(value: unknown, fallback: Theme): Theme {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : fallback;
}
