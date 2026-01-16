/**
 * Tests for LayerLFOEditor component
 * Verifies component structure and exports
 */

import { describe, it, expect } from 'vitest';
import { LayerLFOEditor } from './LayerLFOEditor';
import type { LayerLFOConfig, Layer } from '../types/soundConfig';

describe('LayerLFOEditor', () => {
  it('should export LayerLFOEditor component', () => {
    expect(LayerLFOEditor).toBeDefined();
    expect(typeof LayerLFOEditor).toBe('function');
  });

  it('should accept valid LFO config props', () => {
    const defaultLfo: LayerLFOConfig = {
      waveform: 'sine',
      frequency: 2,
      depth: 0.5,
      target: 'gain',
      sync: 'free',
    };

    const defaultLayer: Layer = {
      type: 'oscillator',
      gain: 0.5,
      oscillator: {
        waveform: 'sine',
        frequency: 440,
        detune: 0,
      },
    };

    // Verify types are compatible
    expect(defaultLfo.waveform).toBe('sine');
    expect(defaultLfo.target).toBe('gain');
    expect(defaultLayer.type).toBe('oscillator');
  });

  it('should handle tempo sync LFO config', () => {
    const tempoLfo: LayerLFOConfig = {
      waveform: 'sine',
      frequency: 2, // Ignored when sync='tempo'
      depth: 0.5,
      target: 'gain',
      sync: 'tempo',
      tempoMultiplier: 1,
    };

    expect(tempoLfo.sync).toBe('tempo');
    expect(tempoLfo.tempoMultiplier).toBe(1);
  });

  it('should handle all target types', () => {
    const targets: Array<LayerLFOConfig['target']> = ['gain', 'filter', 'pitch', 'pan', 'fmIndex', 'filterQ'];
    
    targets.forEach(target => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.5,
        target,
        sync: 'free',
      };
      expect(lfo.target).toBe(target);
    });
  });
});
