/**
 * Tests for validation utilities
 */

import { describe, test, expect } from 'vitest';
import { clamp, validateSoundConfig, validateSoundConfigJSON, BOUNDS } from './validation';
import { layerLfoSchema } from '../types/soundConfig';

describe('clamp', () => {
  test('clamps value below min', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
  });

  test('clamps value above max', () => {
    expect(clamp(15, 0, 10)).toBe(10);
  });

  test('returns value when in range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });
});

describe('validateSoundConfig', () => {
  const validConfig = {
    synthesis: { 
      layers: [{ 
        type: 'oscillator', 
        gain: 1, 
        oscillator: { waveform: 'sine', frequency: 440, detune: 0 } 
      }] 
    },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.3 },
    effects: {},
    timing: { duration: 1 },
    dynamics: { velocity: 0.8, normalize: true },
    metadata: { name: 'Test', category: 'other', description: '', tags: [] },
  };

  test('accepts valid config', () => {
    const result = validateSoundConfig(validConfig);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toBeDefined();
  });

  test('rejects missing required fields', () => {
    const result = validateSoundConfig({});
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('rejects out-of-range envelope values', () => {
    const result = validateSoundConfig({
      ...validConfig,
      envelope: { attack: 100, decay: 100, sustain: 5, release: 100 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.path.includes('envelope'))).toBe(true);
  });

  test('rejects out-of-range filter values', () => {
    const result = validateSoundConfig({
      ...validConfig,
      filter: { type: 'lowpass', frequency: 50000, q: 200 },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.path.includes('filter'))).toBe(true);
  });

  test('rejects invalid enum values', () => {
    const result = validateSoundConfig({
      ...validConfig,
      synthesis: {
        layers: [{
          type: 'invalid-type',
          gain: 1,
        }]
      }
    });
    expect(result.valid).toBe(false);
  });
});

describe('validateSoundConfigJSON', () => {
  test('rejects invalid JSON syntax', () => {
    const result = validateSoundConfigJSON('{ invalid json }');
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('accepts valid JSON config', () => {
    const config = {
      synthesis: { 
        layers: [{ 
          type: 'oscillator', 
          gain: 1, 
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 } 
        }] 
      },
      envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.3 },
      effects: {},
      timing: { duration: 1 },
      dynamics: { velocity: 0.8, normalize: true },
      metadata: { name: 'Test', category: 'other', description: '', tags: [] },
    };
    const result = validateSoundConfigJSON(JSON.stringify(config));
    expect(result.valid).toBe(true);
  });
});

describe('BOUNDS', () => {
  test('exports parameter bounds', () => {
    expect(BOUNDS.envelope.attack.min).toBe(0.001);
    expect(BOUNDS.envelope.attack.max).toBe(5);
    expect(BOUNDS.oscillator.frequency.min).toBe(20);
    expect(BOUNDS.oscillator.frequency.max).toBe(20000);
    expect(BOUNDS.timing.duration.min).toBe(0.1);
    expect(BOUNDS.timing.duration.max).toBe(12);
  });

  test('exports timing.bpm bounds', () => {
    expect(BOUNDS.timing.bpm.min).toBe(20);
    expect(BOUNDS.timing.bpm.max).toBe(300);
  });

  test('exports layer.pan bounds', () => {
    expect(BOUNDS.layer.pan.min).toBe(-1);
    expect(BOUNDS.layer.pan.max).toBe(1);
  });

  test('exports layerLfo bounds', () => {
    expect(BOUNDS.layerLfo.frequency.min).toBe(0.01);
    expect(BOUNDS.layerLfo.frequency.max).toBe(20);
    expect(BOUNDS.layerLfo.depth.min).toBe(0);
    expect(BOUNDS.layerLfo.depth.max).toBe(1);
    expect(BOUNDS.layerLfo.delay.min).toBe(0);
    expect(BOUNDS.layerLfo.delay.max).toBe(10);
    expect(BOUNDS.layerLfo.fade.min).toBe(0);
    expect(BOUNDS.layerLfo.fade.max).toBe(10);
    expect(BOUNDS.layerLfo.tempoMultiplier.min).toBe(0.0625);
    expect(BOUNDS.layerLfo.tempoMultiplier.max).toBe(16);
  });
});

describe('layerLfoSchema', () => {
  test('validates correct layer LFO config', () => {
    const validLfo = {
      waveform: 'sine',
      frequency: 2.5,
      depth: 0.5,
      target: 'gain',
      sync: 'free',
    };
    const result = layerLfoSchema.safeParse(validLfo);
    expect(result.success).toBe(true);
  });

  test('validates layer LFO with optional fields', () => {
    const validLfo = {
      waveform: 'triangle',
      frequency: 1.0,
      depth: 0.3,
      target: 'filter',
      delay: 0.5,
      fade: 0.2,
      sync: 'retrigger',
    };
    const result = layerLfoSchema.safeParse(validLfo);
    expect(result.success).toBe(true);
  });

  test('validates tempo sync with tempoMultiplier', () => {
    const validLfo = {
      waveform: 'sine',
      frequency: 1.0,
      depth: 0.5,
      target: 'pitch',
      sync: 'tempo',
      tempoMultiplier: 1.0,
    };
    const result = layerLfoSchema.safeParse(validLfo);
    expect(result.success).toBe(true);
  });

  test('rejects tempoMultiplier when sync is not tempo', () => {
    const invalidLfo = {
      waveform: 'sine',
      frequency: 1.0,
      depth: 0.5,
      target: 'gain',
      sync: 'free',
      tempoMultiplier: 1.0,
    };
    const result = layerLfoSchema.safeParse(invalidLfo);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some(issue => 
        issue.path.includes('tempoMultiplier') && 
        issue.message.includes('tempo')
      )).toBe(true);
    }
  });

  test('defaults sync to free when not provided', () => {
    const lfo = {
      waveform: 'sine',
      frequency: 1.0,
      depth: 0.5,
      target: 'gain',
    };
    const result = layerLfoSchema.safeParse(lfo);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sync).toBe('free');
    }
  });

  test('rejects out-of-range frequency', () => {
    const invalidLfo = {
      waveform: 'sine',
      frequency: 25, // exceeds max of 20
      depth: 0.5,
      target: 'gain',
    };
    const result = layerLfoSchema.safeParse(invalidLfo);
    expect(result.success).toBe(false);
  });

  test('rejects out-of-range depth', () => {
    const invalidLfo = {
      waveform: 'sine',
      frequency: 1.0,
      depth: 1.5, // exceeds max of 1
      target: 'gain',
    };
    const result = layerLfoSchema.safeParse(invalidLfo);
    expect(result.success).toBe(false);
  });
});
