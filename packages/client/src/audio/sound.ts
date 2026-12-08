/**
 * Sons do jogo, todos sintetizados na hora com Web Audio — nenhum arquivo de áudio,
 * nada copiado de outro jogo. Cada efeito é uma pequena receita de osciladores e ruído.
 */

export type Cue =
  | "select"
  | "step"
  | "sail"
  | "found"
  | "build"
  | "coin"
  | "bell"
  | "turn"
  | "combat"
  | "victory"
  | "defeat"
  | "letter"
  | "error";

const SOUND_KEY = "mare-tenebrosum:sound";

let context: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = readEnabled();
let musicTimer: number | null = null;

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export const isSoundEnabled = (): boolean => enabled;

/** O navegador só libera áudio depois de um toque do jogador; chamamos isto no primeiro gesto. */
const audio = (): { ctx: AudioContext; out: GainNode } | null => {
  if (!enabled) return null;
  if (typeof window.AudioContext !== "function") return null;
  if (context === null) {
    context = new window.AudioContext();
    master = context.createGain();
    master.gain.value = 0.35;
    master.connect(context.destination);
  }
  if (context.state === "suspended") void context.resume();
  if (master === null) return null;
  return { ctx: context, out: master };
};

interface Tone {
  readonly freq: number;
  readonly at?: number;
  readonly length?: number;
  readonly type?: OscillatorType;
  readonly volume?: number;
  readonly slideTo?: number;
}

const tone = (ctx: AudioContext, out: AudioNode, { freq, at = 0, length = 0.15, type = "triangle", volume = 0.5, slideTo }: Tone): void => {
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.02);
};

const noise = (ctx: AudioContext, out: AudioNode, { at = 0, length = 0.2, volume = 0.4, filter = 900 }: { at?: number; length?: number; volume?: number; filter?: number }): void => {
  const start = ctx.currentTime + at;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * length)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = filter;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(lowpass).connect(gain).connect(out);
  source.start(start);
};

// Notas (Hz) de um modo dórico em ré, que soa "antigo".
const D4 = 293.66;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392;
const A4 = 440;
const B4 = 493.88;
const C5 = 523.25;
const D5 = 587.33;

const RECIPES: Readonly<Record<Cue, (ctx: AudioContext, out: AudioNode) => void>> = {
  select: (ctx, out) => tone(ctx, out, { freq: A4 * 2, length: 0.06, volume: 0.15, type: "square" }),
  step: (ctx, out) => noise(ctx, out, { length: 0.07, volume: 0.25, filter: 500 }),
  sail: (ctx, out) => noise(ctx, out, { length: 0.35, volume: 0.25, filter: 700 }),
  found: (ctx, out) => [D4, F4, A4, D5].forEach((freq, i) => tone(ctx, out, { freq, at: i * 0.09, length: 0.3, volume: 0.35 })),
  build: (ctx, out) => [0, 0.12, 0.24].forEach((at) => noise(ctx, out, { at, length: 0.05, volume: 0.5, filter: 2400 })),
  coin: (ctx, out) => {
    tone(ctx, out, { freq: B4 * 2, length: 0.08, volume: 0.25, type: "square" });
    tone(ctx, out, { freq: E4 * 4, at: 0.07, length: 0.18, volume: 0.2, type: "square" });
  },
  bell: (ctx, out) => {
    tone(ctx, out, { freq: G4, length: 1.2, volume: 0.4, type: "sine" });
    tone(ctx, out, { freq: G4 * 2.76, length: 0.8, volume: 0.12, type: "sine" });
  },
  turn: (ctx, out) => {
    tone(ctx, out, { freq: D5, length: 0.5, volume: 0.25, type: "sine" });
    tone(ctx, out, { freq: A4, at: 0.18, length: 0.6, volume: 0.25, type: "sine" });
  },
  combat: (ctx, out) => {
    noise(ctx, out, { length: 0.5, volume: 0.8, filter: 300 });
    tone(ctx, out, { freq: 90, length: 0.4, volume: 0.5, type: "sawtooth", slideTo: 40 });
  },
  victory: (ctx, out) => [D4, A4, D5, F4 * 2, A4 * 2].forEach((freq, i) => tone(ctx, out, { freq, at: i * 0.16, length: 0.5, volume: 0.35 })),
  defeat: (ctx, out) => [A4, F4, E4, D4].forEach((freq, i) => tone(ctx, out, { freq, at: i * 0.25, length: 0.6, volume: 0.3, type: "sine" })),
  letter: (ctx, out) => noise(ctx, out, { length: 0.25, volume: 0.3, filter: 3000 }),
  error: (ctx, out) => tone(ctx, out, { freq: 140, length: 0.15, volume: 0.3, type: "square", slideTo: 110 })
};

export const playCue = (cue: Cue): void => {
  const sound = audio();
  if (sound === null) return;
  RECIPES[cue](sound.ctx, sound.out);
};

// Música: um alaúde imaginário tocando frases curtas no modo dórico, com muito silêncio entre elas.
const PHRASES: readonly (readonly number[])[] = [
  [D4, F4, G4, A4],
  [A4, G4, F4, E4, D4],
  [D4, A4, C5, B4, A4],
  [F4, E4, D4],
  [G4, A4, C5, D5, A4]
];

const playPhrase = (): void => {
  const sound = audio();
  if (sound === null) return;
  const phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)] ?? [];
  phrase.forEach((freq, i) => tone(sound.ctx, sound.out, { freq, at: i * 0.42, length: 0.9, volume: 0.09, type: "triangle" }));
  tone(sound.ctx, sound.out, { freq: D4 / 2, length: phrase.length * 0.42 + 0.6, volume: 0.05, type: "sine" });
};

export const startMusic = (): void => {
  if (musicTimer !== null || !enabled) return;
  playPhrase();
  musicTimer = window.setInterval(playPhrase, 7000);
};

export const stopMusic = (): void => {
  if (musicTimer === null) return;
  window.clearInterval(musicTimer);
  musicTimer = null;
};

export const setSoundEnabled = (value: boolean): void => {
  enabled = value;
  try {
    window.localStorage.setItem(SOUND_KEY, value ? "on" : "off");
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
  if (value) {
    startMusic();
    playCue("select");
  } else {
    stopMusic();
  }
};
