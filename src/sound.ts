import type { Phase } from "./timer";
import bowlUrl from "./assets/cuenco-descanso.wav?url";
import gongUrl from "./assets/gong-suave.wav?url";

let audioContext: AudioContext | null = null;
const clipBuffers = new Map<string, Promise<AudioBuffer>>();

export function getAudioContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (audioContext === null) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

/** Desbloquea el audio en el primer gesto del usuario. */
export function primeAudio(): void {
  const context = getAudioContext();
  if (context !== null && context.state === "suspended") {
    void context.resume();
  }
}

function loadClip(context: AudioContext, url: string): Promise<AudioBuffer> {
  const cached = clipBuffers.get(url);
  if (cached) return cached;

  const clip = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error("No se pudo cargar el aviso sonoro");
      return context.decodeAudioData(await response.arrayBuffer());
    })
    .catch((error: unknown) => {
      clipBuffers.delete(url);
      throw error;
    });
  clipBuffers.set(url, clip);
  return clip;
}

async function playClip(context: AudioContext, url: string): Promise<void> {
  const buffer = await loadClip(context, url);
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.value = 0.42;
  source.connect(gain).connect(context.destination);
  source.addEventListener("ended", () => gain.disconnect(), { once: true });
  source.start();
}

export function playFocusStartGong(): void {
  const context = getAudioContext();
  if (context) void playClip(context, gongUrl).catch(() => {
    // Un fallo de audio no impide que comience la sesión.
  });
}

/** El cuenco señala el final del descanso. La campanita avisa del fin del enfoque. */
export function playChime(finished: Phase): void {
  const context = getAudioContext();
  if (context === null) return;

  if (context.state === "suspended") {
    void context.resume();
  }

  if (finished !== "focus") {
    void playClip(context, bowlUrl).catch(() => playNotes(context, finished));
    return;
  }

  playNotes(context, finished);
}

function playNotes(context: AudioContext, finished: Phase): void {
  const frequencies =
    finished === "focus" ? [523.25, 659.25, 783.99] : [659.25, 523.25];
  const startAt = context.currentTime + 0.03;

  frequencies.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const noteStart = startAt + index * 0.17;
    const noteEnd = noteStart + 0.9;

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0, noteStart);
    gain.gain.linearRampToValueAtTime(0.09, noteStart + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start(noteStart);
    oscillator.stop(noteEnd + 0.02);
  });
}
