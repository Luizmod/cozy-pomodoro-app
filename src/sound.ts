import type { Phase } from "./timer";

let audioContext: AudioContext | null = null;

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

/** Campanita suave, sin archivos: dos o tres notas con envolvente. */
export function playChime(finished: Phase): void {
  const context = getAudioContext();
  if (context === null) return;

  if (context.state === "suspended") {
    void context.resume();
  }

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
