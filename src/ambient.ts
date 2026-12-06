import { getAudioContext } from "./sound";
import rainUrl from "./assets/ambient/lluvia.mp3?url";
import stormUrl from "./assets/ambient/storm.mp3?url";
import forestUrl from "./assets/ambient/forest.mp3?url";
import windUrl from "./assets/ambient/wind.mp3?url";
import creekUrl from "./assets/ambient/creek.mp3?url";

export const AMBIENT_SCENES = {
  rain: "Lluvia",
  storm: "Tormenta",
  forest: "Bosque nocturno",
  wind: "Tarde ventosa",
  creek: "Riachuelo acogedor",
} as const;

export type AmbientScene = keyof typeof AMBIENT_SCENES;

export function isAmbientScene(value: unknown): value is AmbientScene {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AMBIENT_SCENES, value);
}

const RECORDINGS: Record<AmbientScene, string> = {
  rain: rainUrl,
  storm: stormUrl,
  forest: forestUrl,
  wind: windUrl,
  creek: creekUrl,
};

const FADE_SECONDS = 0.22;

function prepareLoop(context: AudioContext, recording: AudioBuffer): AudioBuffer {
  const { length, numberOfChannels, sampleRate } = recording;
  // Se omiten los extremos del MP3 y se mezcla el final con el inicio.
  const trim = Math.min(Math.round(0.15 * sampleRate), Math.floor(length / 8));
  const overlap = Math.min(sampleRate, Math.floor((length - 2 * trim) / 4));
  const loopLength = length - 2 * trim - overlap;
  const loop = context.createBuffer(numberOfChannels, loopLength, sampleRate);
  let peak = 0;
  let sumSquares = 0;

  for (let channel = 0; channel < numberOfChannels; channel++) {
    const input = recording.getChannelData(channel);
    const output = loop.getChannelData(channel);
    output.set(input.subarray(trim + overlap, length - trim));
    for (let index = 0; index < overlap; index++) {
      const progress = index / overlap;
      const position = loopLength - overlap + index;
      output[position] = output[position] * (1 - progress) + input[trim + index] * progress;
    }
    for (const sample of output) {
      peak = Math.max(peak, Math.abs(sample));
      sumSquares += sample * sample;
    }
  }

  const rms = Math.sqrt(sumSquares / (loopLength * numberOfChannels));
  const gain = Math.min(0.10 / rms, 0.78 / peak, 4);
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const samples = loop.getChannelData(channel);
    for (let index = 0; index < samples.length; index++) {
      samples[index] *= gain;
    }
  }
  return loop;
}

export interface AmbientPlayback {
  ready: Promise<void>;
  setVolume(volume: number): void;
  stop(): void;
}

export function startAmbient(scene: AmbientScene, volume: number): AmbientPlayback {
  const context = getAudioContext();
  if (!context) throw new Error("El audio no está disponible");

  const controller = new AbortController();
  const master = context.createGain();
  let source: AudioBufferSourceNode | undefined;
  let level = volume;

  // El desbloqueo debe iniciarse en el gesto del usuario, antes de leer el archivo.
  const resumed = context.state === "running" ? Promise.resolve() : context.resume();
  const recording = fetch(RECORDINGS[scene], { signal: controller.signal }).then(async (response) => {
    if (!response.ok) throw new Error("No se pudo leer la grabación");
    return context.decodeAudioData(await response.arrayBuffer());
  });

  const ready = Promise.all([resumed, recording]).then(([, buffer]) => {
    if (controller.signal.aborted) return;
    source = context.createBufferSource();
    source.buffer = prepareLoop(context, buffer);
    source.loop = true;
    source.connect(master).connect(context.destination);
    source.addEventListener("ended", () => master.disconnect(), { once: true });

    const now = context.currentTime;
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime((level / 100) ** 1.4, now + FADE_SECONDS);
    source.start(now);
  });

  return {
    ready,
    setVolume(nextVolume) {
      level = nextVolume;
      if (!source) return;

      const now = context.currentTime;
      master.gain.cancelAndHoldAtTime(now);
      master.gain.setTargetAtTime((level / 100) ** 1.4, now, 0.035);
    },
    stop() {
      controller.abort();
      if (!source) return;

      const now = context.currentTime;
      master.gain.cancelAndHoldAtTime(now);
      master.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
      source.stop(now + FADE_SECONDS);
    },
  };
}
