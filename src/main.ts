import "@fontsource/fraunces/latin-600.css";
import "@fontsource/nunito/latin-400.css";
import "@fontsource/nunito/latin-600.css";
import "./styles.css";

import type { Window as TauriWindow } from "@tauri-apps/api/window";

import {
  AMBIENT_SCENES,
  isAmbientScene,
  startAmbient,
  type AmbientPlayback,
} from "./ambient";
import { readAutostartEnabled, setAutostartEnabled } from "./autostart";
import { notifyPhase } from "./notify";
import { isTauri } from "./platform";
import { playChime, playFocusStartGong, primeAudio } from "./sound";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  loadTimerState,
  saveSettings,
  saveTimerState,
  type Settings,
  type Theme,
} from "./storage";
import {
  catchUp,
  createInitialState,
  currentRemainingMs,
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
  type Phase,
  type Status,
  type TimerState,
} from "./timer";

const PHASE_LABELS: Record<Phase, string> = {
  focus: "Enfoque",
  shortBreak: "Descanso corto",
  longBreak: "Descanso largo",
};

const PHASE_MESSAGES: Record<Phase, string> = {
  focus: "Hora de enfocarse",
  shortBreak: "Respira un poco",
  longBreak: "Un descanso de verdad",
};

const PRIMARY_LABELS: Record<Status, string> = {
  idle: "Iniciar",
  running: "Pausar",
  paused: "Continuar",
};

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (node === null) throw new Error(`No se encontró el elemento #${id}`);
  return node as T;
}

const timeEl = byId<HTMLParagraphElement>("time");
const phaseLabelEl = byId<HTMLParagraphElement>("phase-label");
const messageEl = byId<HTMLParagraphElement>("phase-message");
const cycleEl = byId<HTMLDivElement>("cycle");
const todayCountEl = byId<HTMLSpanElement>("today-count");
const todayLabelEl = byId<HTMLSpanElement>("today-label");
const primaryEl = byId<HTMLButtonElement>("primary");
const resetEl = byId<HTMLButtonElement>("reset");
const skipEl = byId<HTMLButtonElement>("skip");
const ambientToggle = byId<HTMLButtonElement>("ambient-toggle");
const ambientPanel = byId<HTMLElement>("ambient-panel");
const ambientScene = byId<HTMLSelectElement>("ambient-scene");
const ambientVolume = byId<HTMLInputElement>("ambient-volume");
const ambientLevel = byId<HTMLSpanElement>("ambient-level");
const ambientPlay = byId<HTMLButtonElement>("ambient-play");
const ambientIndicator = byId<HTMLSpanElement>("ambient-indicator");
const ambientError = byId<HTMLParagraphElement>("ambient-error");
const settingsToggleEl = byId<HTMLButtonElement>("settings-toggle");
const settingsPanelEl = byId<HTMLElement>("settings-panel");
const settingsCloseEl = byId<HTMLButtonElement>("settings-close");
const settingsResetEl = byId<HTMLButtonElement>("settings-reset");
const settingsFormEl = byId<HTMLFormElement>("settings-form");
const appEl = byId<HTMLElement>("app");

const ringEl = svgCircleById("ring-progress");

function svgCircleById(id: string): SVGCircleElement {
  const node = document.getElementById(id);
  if (!(node instanceof SVGCircleElement)) {
    throw new Error(`No se encontró el círculo #${id}`);
  }
  return node;
}

const focusInput = byId<HTMLInputElement>("setting-focus");
const shortInput = byId<HTMLInputElement>("setting-short");
const longInput = byId<HTMLInputElement>("setting-long");
const intervalInput = byId<HTMLInputElement>("setting-interval");
const autoStartInput = byId<HTMLInputElement>("setting-auto-start");
const soundInput = byId<HTMLInputElement>("setting-sound");
const notificationsInput = byId<HTMLInputElement>("setting-notifications");
const autostartInput = byId<HTMLInputElement>("setting-autostart");

const themeMedia = window.matchMedia("(prefers-color-scheme: dark)");

let settings = loadSettings();
let ambientPlayback: AmbientPlayback | null = null;
let timer = loadInitialTimer(settings);
let windowHandle: TauriWindow | null = null;
let lastNativeTitle = "";
let lastTrayMinute = -1;

async function invokeUpdateTray(
  tooltip: string,
  running: boolean,
): Promise<void> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("update_tray", { tooltip, running });
  } catch {
    // La bandeja no está disponible (por ejemplo, en el navegador).
  }
}

function updateTray(force = false): void {
  if (!isTauri()) return;

  const remaining = currentRemainingMs(timer, Date.now());
  const minute = Math.floor(remaining / 60_000);
  if (!force && minute === lastTrayMinute) return;
  lastTrayMinute = minute;

  const tooltip = `Cozy Pomodoro · ${formatTime(remaining)} · ${PHASE_LABELS[timer.phase]}`;
  void invokeUpdateTray(tooltip, timer.status === "running");
}

function updateWindowTitle(title: string): void {
  if (windowHandle === null || title === lastNativeTitle) return;
  lastNativeTitle = title;
  void windowHandle.setTitle(title).catch(() => {
    // Si la ventana aún no está lista, se reintenta en el siguiente render.
  });
}

async function syncAutostart(): Promise<void> {
  const enabled = await readAutostartEnabled();
  if (enabled === null || enabled === settings.startWithWindows) return;

  settings = { ...settings, startWithWindows: enabled };
  saveSettings(settings);
  if (!settingsPanelEl.hidden) syncSettingsForm();
}

async function applyAutostartSetting(enabled: boolean): Promise<void> {
  const applied = await setAutostartEnabled(enabled);
  if (applied) return;

  settings = { ...settings, startWithWindows: !enabled };
  saveSettings(settings);
  if (!settingsPanelEl.hidden) syncSettingsForm();
}

async function setupTauri(): Promise<void> {
  if (!isTauri()) return;

  try {
    const [{ listen }, { getCurrentWindow }] = await Promise.all([
      import("@tauri-apps/api/event"),
      import("@tauri-apps/api/window"),
    ]);

    windowHandle = getCurrentWindow();
    await listen("tray://toggle-timer", () => {
      toggleTimer();
    });

    updateTray(true);
    updateWindowTitle(document.title);
    await syncAutostart();
  } catch {
    // Sin puente de Tauri, la interfaz sigue funcionando en el navegador.
  }
}

/**
 * Web Lock pendiente: ayuda a que el WebView no congele los timers cuando la
 * ventana queda oculta en la bandeja (Windows puede limitarlo igualmente).
 */
function holdBackgroundLock(): void {
  if (!("locks" in navigator)) return;

  void navigator.locks
    .request("cozy-pomodoro-timer", () => new Promise<void>(() => {}))
    .catch(() => {
      // Sin Web Locks, el reloj real de endsAt sigue corrigiendo el desfase.
    });
}

function loadInitialTimer(currentSettings: Settings): TimerState {
  const now = Date.now();
  const key = todayKey(new Date(now));
  const stored = loadTimerState();

  if (stored === null) return createInitialState(currentSettings, key);

  return catchUp(rollDay(stored, key), currentSettings, now);
}

function applyTheme(theme: Theme): void {
  const resolved =
    theme === "system" ? (themeMedia.matches ? "dark" : "light") : theme;
  document.body.dataset.theme = resolved;

  const radios = document.querySelectorAll<HTMLInputElement>(
    'input[name="theme"]',
  );
  for (const radio of radios) {
    radio.checked = radio.value === theme;
  }
}

function messageFor(state: TimerState): string {
  if (state.status === "paused") return "En pausa, sin prisa";
  return PHASE_MESSAGES[state.phase];
}

function renderCycle(): void {
  const total = Math.max(1, Math.round(settings.longBreakInterval));

  if (cycleEl.childElementCount !== total) {
    const dots: HTMLSpanElement[] = [];
    for (let index = 0; index < total; index += 1) {
      const dot = document.createElement("span");
      dot.className = "cycle-dot";
      dot.setAttribute("aria-hidden", "true");
      dots.push(dot);
    }
    cycleEl.replaceChildren(...dots);
  }

  for (let index = 0; index < cycleEl.children.length; index += 1) {
    const dot = cycleEl.children[index];
    if (dot instanceof HTMLElement) {
      dot.classList.toggle("is-filled", index < timer.cycleFocusCount);
    }
  }

  cycleEl.setAttribute(
    "aria-label",
    `${timer.cycleFocusCount} de ${total} enfoques completados`,
  );
}

function render(now: number = Date.now()): void {
  const remaining = currentRemainingMs(timer, now);
  const timeText = formatTime(remaining);

  if (timeEl.textContent !== timeText) {
    timeEl.textContent = timeText;
  }

  phaseLabelEl.textContent = PHASE_LABELS[timer.phase];
  messageEl.textContent = messageFor(timer);
  primaryEl.setAttribute(
    "aria-label",
    `${PRIMARY_LABELS[timer.status]} el temporizador`,
  );

  document.body.dataset.phase = timer.phase;
  document.body.dataset.status = timer.status;

  const elapsed = progress(timer, settings, now);
  ringEl.style.strokeDashoffset = String(100 - elapsed * 100);

  todayCountEl.textContent = String(timer.completedFocusToday);
  todayLabelEl.textContent =
    timer.completedFocusToday === 1 ? "pomodoro hoy" : "pomodoros hoy";

  renderCycle();
  const title = `${timeText} · ${PHASE_LABELS[timer.phase]} · Cozy Pomodoro`;
  document.title = title;
  updateWindowTitle(title);
}

function persistTimer(): void {
  saveTimerState(timer);
}

function syncSettingsForm(): void {
  focusInput.value = String(settings.focusMinutes);
  shortInput.value = String(settings.shortBreakMinutes);
  longInput.value = String(settings.longBreakMinutes);
  intervalInput.value = String(settings.longBreakInterval);
  autoStartInput.checked = settings.autoStartNext;
  soundInput.checked = settings.soundEnabled;
  notificationsInput.checked = settings.notificationsEnabled;
  autostartInput.checked = settings.startWithWindows;
  applyTheme(settings.theme);
}

function renderAmbient(): void {
  const playing = ambientPlayback !== null;
  ambientScene.value = settings.ambientScene;
  ambientVolume.value = String(settings.ambientVolume);
  ambientLevel.textContent = `${settings.ambientVolume} %`;
  ambientPlay.textContent = playing ? "Pausar" : "Reproducir";
  ambientToggle.classList.toggle("is-playing", playing);
  ambientIndicator.textContent = playing
    ? ` · ${AMBIENT_SCENES[settings.ambientScene]} en reproducción`
    : "";
}

function stopAmbient(): void {
  ambientPlayback?.stop();
  ambientPlayback = null;
}

function playAmbient(): void {
  stopAmbient();
  ambientError.textContent = "";

  function showError(): void {
    stopAmbient();
    ambientError.textContent = "No se pudo reproducir el ambiente. Intenta reproducirlo de nuevo.";
    renderAmbient();
  }

  try {
    const playback = startAmbient(settings.ambientScene, settings.ambientVolume);
    ambientPlayback = playback;
    void playback.ready.catch(() => {
      if (ambientPlayback === playback) showError();
    });
    renderAmbient();
  } catch {
    showError();
  }
}

function openSettings(): void {
  ambientPanel.hidePopover();
  settingsPanelEl.hidden = false;
  appEl.inert = true;
  settingsToggleEl.setAttribute("aria-expanded", "true");
  syncSettingsForm();
  settingsCloseEl.focus();
}

function closeSettings(): void {
  settingsPanelEl.hidden = true;
  appEl.inert = false;
  settingsToggleEl.setAttribute("aria-expanded", "false");
  settingsToggleEl.focus();
}

function readNumber(
  input: HTMLInputElement,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(input.value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function readTheme(value: string | undefined): Theme {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : settings.theme;
}

function readSettingsFromForm(): Settings {
  const checkedTheme = document.querySelector<HTMLInputElement>(
    'input[name="theme"]:checked',
  );

  return {
    ...settings,
    focusMinutes: readNumber(focusInput, settings.focusMinutes, 1, 120),
    shortBreakMinutes: readNumber(
      shortInput,
      settings.shortBreakMinutes,
      1,
      60,
    ),
    longBreakMinutes: readNumber(longInput, settings.longBreakMinutes, 1, 90),
    longBreakInterval: Math.round(
      readNumber(intervalInput, settings.longBreakInterval, 2, 12),
    ),
    autoStartNext: autoStartInput.checked,
    soundEnabled: soundInput.checked,
    notificationsEnabled: notificationsInput.checked,
    startWithWindows: autostartInput.checked,
    theme: readTheme(checkedTheme?.value),
  };
}

function commitSettings(next: Settings): void {
  const themeChanged = next.theme !== settings.theme;
  const autostartChanged = next.startWithWindows !== settings.startWithWindows;
  settings = next;
  saveSettings(settings);

  if (themeChanged) {
    applyTheme(settings.theme);
  }

  if (timer.status === "idle") {
    timer = { ...timer, remainingMs: phaseDurationMs(timer.phase, settings) };
    persistTimer();
  }

  if (autostartChanged) {
    void applyAutostartSetting(next.startWithWindows);
  }

  updateTray(true);
  render();
}

function toggleTimer(fromPlayControl = false): void {
  primeAudio();
  const now = Date.now();
  const playStartCue =
    fromPlayControl &&
    timer.phase === "focus" &&
    timer.status === "idle" &&
    settings.soundEnabled &&
    !settings.autoStartNext;

  timer =
    timer.status === "running"
      ? pauseTimer(timer, now)
      : startTimer(timer, settings, now);

  if (playStartCue) playFocusStartGong();
  persistTimer();
  updateTray(true);
  render(now);
}

primaryEl.addEventListener("click", () => toggleTimer(true));

resetEl.addEventListener("click", () => {
  timer = resetTimer(timer, settings);
  persistTimer();
  updateTray(true);
  render();
});

skipEl.addEventListener("click", () => {
  timer = skipPhase(timer, settings);
  persistTimer();
  updateTray(true);
  render();
});

settingsToggleEl.addEventListener("click", openSettings);
settingsCloseEl.addEventListener("click", closeSettings);

for (const [scene, label] of Object.entries(AMBIENT_SCENES)) {
  ambientScene.add(new Option(label, scene));
}

ambientScene.addEventListener("change", () => {
  const scene = ambientScene.value;
  if (!isAmbientScene(scene)) return;

  settings = { ...settings, ambientScene: scene };
  saveSettings(settings);
  ambientError.textContent = "";
  if (ambientPlayback) playAmbient();
});

ambientVolume.addEventListener("input", () => {
  settings = { ...settings, ambientVolume: ambientVolume.valueAsNumber };
  ambientPlayback?.setVolume(settings.ambientVolume);
  ambientLevel.textContent = `${settings.ambientVolume} %`;
});

ambientVolume.addEventListener("change", () => saveSettings(settings));

ambientPlay.addEventListener("click", () => {
  if (ambientPlayback) {
    stopAmbient();
    renderAmbient();
  } else {
    playAmbient();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !settingsPanelEl.hidden) {
    closeSettings();
    return;
  }

  if (!settingsPanelEl.hidden) {
    trapFocusInSettings(event);
    return;
  }

  if (
    ambientPanel.matches(":popover-open") ||
    (event.code === "Space" && event.target === ambientToggle)
  ) {
    return;
  }

  if (
    event.defaultPrevented ||
    event.repeat ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey
  ) {
    return;
  }

  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select") !== null)
  ) {
    return;
  }

  switch (event.code) {
    case "Space":
      event.preventDefault();
      toggleTimer(true);
      break;
    case "KeyR":
      event.preventDefault();
      resetEl.click();
      break;
    case "KeyS":
      event.preventDefault();
      skipEl.click();
      break;
  }
});

function trapFocusInSettings(event: KeyboardEvent): void {
  if (event.key !== "Tab") return;

  const focusable = Array.from(
    settingsPanelEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ),
  );
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

settingsFormEl.addEventListener("submit", (event) => {
  event.preventDefault();
});

const numberInputs = [focusInput, shortInput, longInput, intervalInput];
for (const input of numberInputs) {
  input.addEventListener("change", () => {
    commitSettings(readSettingsFromForm());
  });
}

const toggleInputs = [
  autoStartInput,
  soundInput,
  notificationsInput,
  autostartInput,
];
for (const input of toggleInputs) {
  input.addEventListener("change", () => {
    commitSettings(readSettingsFromForm());
  });
}

const themeRadios = document.querySelectorAll<HTMLInputElement>(
  'input[name="theme"]',
);
for (const radio of themeRadios) {
  radio.addEventListener("change", () => {
    commitSettings(readSettingsFromForm());
  });
}

settingsResetEl.addEventListener("click", () => {
  const autostartWasEnabled = settings.startWithWindows;
  settings = { ...DEFAULT_SETTINGS };
  saveSettings(settings);
  syncSettingsForm();
  stopAmbient();
  ambientError.textContent = "";
  renderAmbient();

  if (timer.status === "idle") {
    timer = { ...timer, remainingMs: phaseDurationMs(timer.phase, settings) };
    persistTimer();
  }

  if (autostartWasEnabled) {
    void applyAutostartSetting(false);
  }

  updateTray(true);
  render();
});

themeMedia.addEventListener("change", () => {
  if (settings.theme === "system") {
    applyTheme("system");
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) persistTimer();
});

window.addEventListener("beforeunload", persistTimer);

let lastSavedAt = 0;

window.setInterval(() => {
  const now = Date.now();
  const key = todayKey(new Date(now));

  if (timer.dayKey !== key) {
    timer = rollDay(timer, key);
  }

  const result = tick(timer, settings, now);
  timer = result.state;

  if (result.events.length > 0) {
    for (const event of result.events) {
      if (settings.soundEnabled) playChime(event.phase);
      if (settings.notificationsEnabled) void notifyPhase(event.phase);
    }
    persistTimer();
    lastSavedAt = now;
  } else if (timer.status === "running" && now - lastSavedAt > 30_000) {
    persistTimer();
    lastSavedAt = now;
  }

  updateTray(result.events.length > 0);
  render(now);
}, 250);

applyTheme(settings.theme);
renderAmbient();
persistTimer();
render();
holdBackgroundLock();
void setupTauri();
