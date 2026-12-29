import type { SoundName } from './types';

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;

  if (!audioContext) {
    try {
      audioContext = new AudioCtor();
    } catch {
      return null;
    }
  }
  return audioContext;
}

interface ToneOptions {
  frequency: number;
  endFrequency?: number;
  start?: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
}

function addTone(ctx: AudioContext, options: ToneOptions) {
  const { frequency, endFrequency = frequency, start = 0, duration, type = 'sine', volume = 0.1 } = options;
  const t0 = ctx.currentTime + start;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, t0);
  if (endFrequency !== frequency) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), t0 + duration);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(t0);
  oscillator.stop(t0 + duration + 0.03);
}

function addNoise(ctx: AudioContext, start: number, duration: number, volume: number) {
  const frameCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frameCount) ** 2;
  }

  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const t0 = ctx.currentTime + start;

  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1500, t0);
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(t0);
}

export function playSound(name: SoundName, enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    switch (name) {
      case 'select':
        addTone(ctx, { frequency: 680, endFrequency: 620, duration: 0.035, type: 'triangle', volume: 0.025 });
        break;
      case 'move':
        addTone(ctx, { frequency: 250, endFrequency: 150, duration: 0.09, type: 'triangle', volume: 0.14 });
        addNoise(ctx, 0, 0.025, 0.05);
        break;
      case 'capture':
        addTone(ctx, { frequency: 190, endFrequency: 85, duration: 0.13, type: 'triangle', volume: 0.15 });
        addNoise(ctx, 0, 0.05, 0.1);
        break;
      case 'check':
        addTone(ctx, { frequency: 660, endFrequency: 760, start: 0.0, duration: 0.1, type: 'sine', volume: 0.1 });
        addTone(ctx, { frequency: 880, endFrequency: 990, start: 0.11, duration: 0.14, type: 'sine', volume: 0.11 });
        break;
      case 'promote':
        [440, 554, 659, 880].forEach((frequency, index) => {
          addTone(ctx, {
            frequency,
            endFrequency: frequency * 1.02,
            start: index * 0.07,
            duration: 0.13,
            type: 'triangle',
            volume: 0.08,
          });
        });
        break;
      case 'gameOver':
        [392, 494, 587, 784].forEach((frequency, index) => {
          addTone(ctx, {
            frequency,
            duration: 0.55,
            start: index * 0.09,
            type: 'sine',
            volume: 0.075,
          });
        });
        break;
      case 'illegal':
        addTone(ctx, { frequency: 140, endFrequency: 110, duration: 0.09, type: 'square', volume: 0.035 });
        break;
    }
  } catch {
    // Sound is a nice-to-have. Never let audio problems block a move.
  }
}
