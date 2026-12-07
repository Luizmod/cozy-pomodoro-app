import type { Phase } from "./timer";
import bowlUrl from "./assets/cuenco-descanso.wav?url";

let audioContext: AudioContext | null = null;
let bowlBuffer: Promise<AudioBuffer> | undefined;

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

function loadBowl(context: AudioContext): Promise<AudioBuffer> {
  bowlBuffer ??= fetch(bowlUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error("No se pudo cargar el cuenco");
      return context.decodeAudioData(await response.arrayBuffer());
    })
    .catch((error: unknown) => {
      bowlBuffer = undefined;
      throw error;
    });
  return bowlBuffer;
}

/** El cuenco señala el final del descanso. La campanita avisa del fin del enfoque. */
export function playChime(finished: Phase): void {
  const context = getAudioContext();
  if (context === null) return;

  if (context.state === "suspended") {
    void context.resume();
  }

  if (finished !== "focus") {
    void loadBowl(context).then((buffer) => {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = 0.42;
      source.connect(gain).connect(context.destination);
      source.addEventListener("ended", () => gain.disconnect(), { once: true });
      source.start();
    }).catch(() => playNotes(context, finished));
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
