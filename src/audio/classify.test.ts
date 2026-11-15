import { describe, it, expect } from 'vitest';
import { classifySamples } from './classify';

describe('sample classification', () => {
  it('identifies a sustained A4 using real samples', () => {
    const samples = Float32Array.from({ length: 44100 }, (_, i) => Math.sin(2 * Math.PI * 440 * i / 44100));
    const result = classifySamples(samples, 44100);
    expect(result.type).toBe('melodic');
    expect(result.noteName).toBe('A4');
    expect(result.midiNote).toBe(69);
  });
  it('returns unknown for silence and empty input', () => {
    expect(classifySamples(new Float32Array(100), 44100)).toEqual({ type: 'unknown', confidence: 0 });
    expect(classifySamples(new Float32Array(), 44100)).toEqual({ type: 'unknown', confidence: 0 });
  });
  it('keeps confidence finite for a one-sample impulse', () => {
    const result = classifySamples(new Float32Array([1]), 44100);
    expect(Number.isFinite(result.confidence)).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });
});
