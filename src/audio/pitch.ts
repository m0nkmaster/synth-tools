import { convertToWav } from './convert';
import { frequencyToNote, semitonesToPitchParam } from '../utils/audio';
import { PITCH, AUDIO, FORMATS } from '../config';

export async function detectPitch(file: File): Promise<{ note: string | null; frequency: number | null }> {
  let ac: AudioContext | undefined;
  try {
    const isAiff = FORMATS.AIFF_EXTENSIONS.some(ext => file.name.toLowerCase().endsWith(ext));
    const blob = isAiff ? await convertToWav(file) : file;
    const buf = await blob.arrayBuffer();
    ac = new AudioContext();
    const audioBuffer = await ac.decodeAudioData(buf);
    const data = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    
    // Skip initial silence
    let startIdx = 0;
    for (let i = 0; i < Math.min(data.length, sampleRate); i++) {
      if (Math.abs(data[i]) > AUDIO.RMS_THRESHOLD) {
        startIdx = i;
        break;
      }
    }
    
    const analyzeLength = Math.min(PITCH.WINDOW_SIZE, data.length - startIdx);
    if (analyzeLength < PITCH.MIN_WINDOW_SIZE) {
      return { note: null, frequency: null };
    }
    
    const freq = detectPitchSamples(data.slice(startIdx, startIdx + analyzeLength), sampleRate);
    
    if (!freq || freq < PITCH.MIN_FREQUENCY || freq > PITCH.MAX_FREQUENCY) {
      return { note: null, frequency: null };
    }
    
    return { note: frequencyToNote(freq), frequency: freq };
  } catch {
    return { note: null, frequency: null };
  } finally {
    await ac?.close().catch(() => {});
  }
}

/** Find the first strong autocorrelation peak, avoiding octave/subharmonic guesses. */
export function detectPitchSamples(samples: Float32Array, sampleRate: number): number | null {
  const buffer = samples.subarray(0, PITCH.WINDOW_SIZE);
  const size = buffer.length;
  if (size < PITCH.MIN_WINDOW_SIZE || !Number.isFinite(sampleRate) || sampleRate <= 0) return null;
  let energy = 0;
  for (const value of buffer) energy += value * value;
  if (Math.sqrt(energy / size) < AUDIO.RMS_THRESHOLD) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / PITCH.MAX_FREQUENCY));
  const maxLag = Math.min(Math.ceil(sampleRate / PITCH.MIN_FREQUENCY), Math.floor(size / 2));
  const correlations = new Float64Array(maxLag + 1);
  for (let lag = minLag - 1; lag <= maxLag; lag++) {
    let sum = 0, left = 0, right = 0;
    for (let i = 0; i < size - lag; i++) {
      sum += buffer[i] * buffer[i + lag];
      left += buffer[i] ** 2;
      right += buffer[i + lag] ** 2;
    }
    correlations[lag] = left && right ? sum / Math.sqrt(left * right) : 0;
  }
  for (let lag = minLag; lag < maxLag; lag++) {
    const [before, peak, after] = [correlations[lag - 1], correlations[lag], correlations[lag + 1]];
    if (peak < 0.8 || peak <= before || peak < after) continue;
    const denominator = before - 2 * peak + after;
    const adjustment = denominator ? 0.5 * (before - after) / denominator : 0;
    const frequency = sampleRate / (lag + adjustment);
    return frequency >= PITCH.MIN_FREQUENCY && frequency <= PITCH.MAX_FREQUENCY ? frequency : null;
  }
  return null;
}

export function semitonesToNote(baseFreq: number | null, semitones: number): string | null {
  if (!baseFreq) return null;
  const targetFreq = baseFreq * Math.pow(2, semitones / 12);
  return frequencyToNote(targetFreq);
}

// Re-export from utils for convenience
export { frequencyToNote, semitonesToPitchParam };
