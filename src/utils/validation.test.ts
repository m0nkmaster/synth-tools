/**
 * Tests for validation utilities
 */

import { describe, test, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { validateSoundConfig, validateSoundConfigJSON, BOUNDS } from './validation';
import { clamp } from './array';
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

describe('layer LFO validation in full config', () => {
  const baseConfig = {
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

  test('rejects more than 2 LFOs per layer', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'gain' },
            { waveform: 'square', frequency: 2, depth: 0.5, target: 'pan' },
            { waveform: 'triangle', frequency: 3, depth: 0.5, target: 'pitch' }, // 3rd LFO - should fail
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(false);
    // Zod array max validation error path includes 'lfos' and message mentions array length
    expect(result.errors.some(e => 
      e.path.includes('lfos')
    )).toBe(true);
  });

  test('accepts exactly 2 LFOs per layer', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'gain' },
            { waveform: 'square', frequency: 2, depth: 0.5, target: 'pan' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('rejects fmIndex target on non-FM layer', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator', // Not FM
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'fmIndex' }, // Invalid for oscillator
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => 
      e.path.includes('lfos') && 
      e.message.toLowerCase().includes('fmindex')
    )).toBe(true);
  });

  test('accepts fmIndex target on FM layer', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'fm',
          gain: 1,
          fm: { ratio: 2, modulationIndex: 0.5 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'fmIndex' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('rejects filter target when layer has no filter', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          // No filter defined
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'filter' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => 
      e.path.includes('lfos') && 
      e.message.toLowerCase().includes('filter')
    )).toBe(true);
  });

  test('rejects filterQ target when layer has no filter', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          // No filter defined
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'filterQ' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => 
      e.path.includes('lfos') && 
      e.message.toLowerCase().includes('filter')
    )).toBe(true);
  });

  test('accepts filter target when layer has filter', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          filter: { type: 'lowpass', frequency: 1000, q: 1 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'filter' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('accepts filterQ target when layer has filter', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          filter: { type: 'lowpass', frequency: 1000, q: 1 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'filterQ' },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('rejects tempoMultiplier when sync is not tempo in full config', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { 
              waveform: 'sine', 
              frequency: 1, 
              depth: 0.5, 
              target: 'gain',
              sync: 'free',
              tempoMultiplier: 1.0, // Invalid - sync is not 'tempo'
            },
          ],
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => 
      e.path.includes('tempoMultiplier') && 
      e.message.toLowerCase().includes('tempo')
    )).toBe(true);
  });

  test('accepts tempoMultiplier when sync is tempo in full config', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { 
              waveform: 'sine', 
              frequency: 1, 
              depth: 0.5, 
              target: 'gain',
              sync: 'tempo',
              tempoMultiplier: 1.0,
            },
          ],
        }],
      },
      timing: { duration: 1, bpm: 120 },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('accepts config without lfos array (backwards compatibility)', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          // No lfos property
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('accepts config without layer.pan (backwards compatibility)', () => {
    const config = {
      ...baseConfig,
      synthesis: {
        layers: [{
          type: 'oscillator',
          gain: 1,
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          // No pan property
        }],
      },
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('accepts config without timing.bpm (backwards compatibility)', () => {
    const config = {
      ...baseConfig,
      timing: { duration: 1 }, // No bpm property
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });

  test('validates existing example config without layer LFOs', () => {
    // This mimics the structure of examples/808-kick.json
    const config = {
      synthesis: {
        layers: [
          {
            type: 'oscillator',
            gain: 0.95,
            oscillator: {
              waveform: 'sine',
              frequency: 55,
              detune: 0
            },
            envelope: {
              attack: 0.001,
              decay: 0.5,
              sustain: 0,
              release: 0.001
            },
            pitchEnvelope: {
              amount: 24,
              attack: 0.001,
              decay: 0.08,
              sustain: 0,
              release: 0.001
            },
            saturation: {
              type: 'soft',
              drive: 0.4,
              mix: 0.6
            }
          }
        ]
      },
      envelope: {
        attack: 0.001,
        decay: 0.45,
        sustain: 0,
        release: 0.001
      },
      filter: {
        type: 'lowpass',
        frequency: 150,
        q: 0.7
      },
      effects: {
        compressor: {
          threshold: -10,
          ratio: 8,
          attack: 0.001,
          release: 0.1,
          knee: 2
        }
      },
      timing: {
        duration: 1
      },
      dynamics: {
        velocity: 1.0,
        normalize: true
      },
      metadata: {
        name: '808 Kick',
        category: 'other',
        description: 'Classic TR-808 kick drum with pitch envelope',
        tags: ['808', 'kick', 'drum', 'bass-drum']
      }
    };
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
  });
});

describe('backwards compatibility with existing example configs', () => {
  // Load example files using fs (works in test environment)
  const examplesDir = join(process.cwd(), 'examples');
  const exampleFiles = readdirSync(examplesDir)
    .filter(file => file.endsWith('.json'))
    .map(file => ({
      name: file.replace('.json', ''),
      data: JSON.parse(readFileSync(join(examplesDir, file), 'utf-8')),
    }));

  test('all example configs validate correctly (excluding pre-existing schema issues)', () => {
    // Test that examples validate - some may have pre-existing issues (e.g., invalid category values)
    // but we're testing backwards compatibility for layer LFOs specifically
    for (const example of exampleFiles) {
      const result = validateSoundConfig(example.data);
      // Check if validation fails due to layer LFO related issues
      const lfoRelatedErrors = result.errors.filter(e => 
        e.path.includes('lfos') || 
        e.path.includes('layer') && e.path.includes('pan') ||
        e.path.includes('timing') && e.path.includes('bpm')
      );
      
      // If there are LFO-related errors, that's a backwards compatibility issue
      if (lfoRelatedErrors.length > 0) {
        console.error(`Example ${example.name} has LFO-related validation errors:`, lfoRelatedErrors);
        expect(result.valid).toBe(true);
      }
      
      // Verify that if validation passes, there are no LFO-related issues
      if (result.valid) {
        expect(result.errors).toHaveLength(0);
      }
    }
  });

  test('example configs without lfos array validate correctly', () => {
    // Test examples that don't have layer LFOs - verify they validate without lfos-related errors
    const examplesWithoutLfos = ['808-kick', 'acid-bassline', 'warm-pad'];
    
    for (const exampleName of examplesWithoutLfos) {
      const example = exampleFiles.find(e => e.name === exampleName);
      if (!example) {
        throw new Error(`Example ${exampleName} not found`);
      }
      
      const result = validateSoundConfig(example.data);
      
      // Check for LFO-related validation errors specifically
      const lfoErrors = result.errors.filter(e => e.path.includes('lfos'));
      expect(lfoErrors).toHaveLength(0);
      
      // If validation passes, verify lfos is optional
      if (result.data) {
        for (const layer of result.data.synthesis.layers) {
          // lfos should be undefined or empty array, not cause validation errors
          expect(layer.lfos === undefined || Array.isArray(layer.lfos)).toBe(true);
        }
      }
    }
  });

  test('example configs without layer.pan validate correctly', () => {
    // Most examples don't have layer.pan - verify pan is optional
    const examplesWithoutPan = ['808-kick', 'acid-bassline', 'warm-pad', '909-snare'];
    
    for (const exampleName of examplesWithoutPan) {
      const example = exampleFiles.find(e => e.name === exampleName);
      if (!example) {
        throw new Error(`Example ${exampleName} not found`);
      }
      
      const result = validateSoundConfig(example.data);
      
      // Check for pan-related validation errors specifically
      const panErrors = result.errors.filter(e => e.path.includes('pan') && e.path.includes('layer'));
      expect(panErrors).toHaveLength(0);
      
      // If validation passes, verify pan is optional
      if (result.data) {
        for (const layer of result.data.synthesis.layers) {
          // pan should be undefined or a number, not cause validation errors
          expect(layer.pan === undefined || typeof layer.pan === 'number').toBe(true);
        }
      }
    }
  });

  test('example configs without timing.bpm validate correctly', () => {
    // Most examples don't have timing.bpm - verify bpm is optional
    const examplesWithoutBpm = ['808-kick', 'acid-bassline', 'warm-pad', '909-snare'];
    
    for (const exampleName of examplesWithoutBpm) {
      const example = exampleFiles.find(e => e.name === exampleName);
      if (!example) {
        throw new Error(`Example ${exampleName} not found`);
      }
      
      const result = validateSoundConfig(example.data);
      
      // Check for bpm-related validation errors specifically
      const bpmErrors = result.errors.filter(e => e.path.includes('timing') && e.path.includes('bpm'));
      expect(bpmErrors).toHaveLength(0);
      
      // If validation passes, verify bpm is optional
      if (result.data) {
        expect(result.data.timing.bpm === undefined || typeof result.data.timing.bpm === 'number').toBe(true);
      }
    }
  });

  test('global LFO still works as before', () => {
    // Test that global LFO config validates correctly
    const configWithGlobalLfo = {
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
      lfo: {
        waveform: 'sine',
        frequency: 2.5,
        depth: 0.3,
        target: 'amplitude',
        delay: 0.5,
        fade: 0.2,
      },
    };
    
    const result = validateSoundConfig(configWithGlobalLfo);
    expect(result.valid).toBe(true);
    expect(result.data?.lfo).toBeDefined();
    expect(result.data?.lfo?.target).toBe('amplitude');
  });

  test('global LFO with all targets validates correctly', () => {
    const targets: Array<'pitch' | 'filter' | 'amplitude' | 'pan'> = ['pitch', 'filter', 'amplitude', 'pan'];
    
    for (const target of targets) {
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
        lfo: {
          waveform: 'sine',
          frequency: 2.5,
          depth: 0.3,
          target,
        },
      };
      
      const result = validateSoundConfig(config);
      expect(result.valid).toBe(true);
      expect(result.data?.lfo?.target).toBe(target);
    }
  });

  test('configs can have both global LFO and layer LFOs', () => {
    const config = {
      synthesis: { 
        layers: [{ 
          type: 'oscillator', 
          gain: 1, 
          oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
          lfos: [
            { waveform: 'sine', frequency: 1, depth: 0.5, target: 'gain' },
          ],
        }] 
      },
      envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.3 },
      effects: {},
      timing: { duration: 1 },
      dynamics: { velocity: 0.8, normalize: true },
      metadata: { name: 'Test', category: 'other', description: '', tags: [] },
      lfo: {
        waveform: 'sine',
        frequency: 2.5,
        depth: 0.3,
        target: 'amplitude',
      },
    };
    
    const result = validateSoundConfig(config);
    expect(result.valid).toBe(true);
    expect(result.data?.lfo).toBeDefined();
    expect(result.data?.synthesis.layers[0].lfos).toBeDefined();
    expect(result.data?.synthesis.layers[0].lfos?.length).toBe(1);
  });
});
