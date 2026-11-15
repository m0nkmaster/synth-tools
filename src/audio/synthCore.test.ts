import { describe, expect, it } from 'vitest';
import { applyADSREnvelope, applyReleaseEnvelope, createFMLayer, applyPitchEnvelopeRealtime } from './synthCore';

describe('envelope scheduling', () => {
  it('keeps a muted layer at exact zero', () => {
    const values: number[] = [];
    const param = { setValueAtTime: (value: number) => values.push(value) } as unknown as AudioParam;
    applyADSREnvelope(param, { attack: 0.01, decay: 0.1, sustain: 1, release: 0.1 }, 0, 0);
    expect(values).toEqual([0]);
  });
  it('preserves the supplied sub oscillator frequency through pitch modulation', () => {
    const values: number[] = [];
    const param = {
      setValueAtTime: (value: number) => values.push(value),
      exponentialRampToValueAtTime: (value: number) => values.push(value),
    } as unknown as AudioParam;
    applyPitchEnvelopeRealtime(param, 220, { amount: 1200, attack: 0.01, decay: 0.1, sustain: 0, release: 0.1 }, 0);
    expect(values).toEqual([220, 440, 220]);
  });
});

describe('FM operator envelopes', () => {
  it('schedules live envelopes and fits offline envelopes within the sound', () => {
    for (const duration of [undefined, 0.1]) {
      const events: [number, number][] = [];
      const record = (value: number, time: number) => events.push([value, time]);
      const ctx = {
        createOscillator: () => ({ frequency: { value: 0 }, connect() {}, start() {} }),
        createGain: () => ({ gain: { value: 0, setValueAtTime: record, exponentialRampToValueAtTime: record }, connect() {} }),
      } as unknown as AudioContext;
      createFMLayer(ctx, { ratio: 1, waveform: 'sine', modulationIndex: 0.5, feedback: 0,
        envelope: { attack: 1, decay: 1, sustain: 0.5, release: 1 } }, 440, 0, [], duration);
      expect(events[1][0]).toBe(220);
      expect(events[2][0]).toBe(110);
      if (duration !== undefined) {
        expect(events.every(([, time]) => time <= duration)).toBe(true);
        expect(events.map(([, time]) => time)).toEqual(events.map(([, time]) => time).sort((a, b) => a - b));
      }
    }
  });
  it('does not turn a silent parameter on during release', () => {
    const values: number[] = [];
    applyReleaseEnvelope({ value: 0, cancelScheduledValues() {}, setValueAtTime: (value: number) => values.push(value) } as unknown as AudioParam, 1, 0);
    expect(values).toEqual([0]);
  });
});
