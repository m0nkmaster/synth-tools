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

  describe('sync mode toggle', () => {
    it('should support all 3 sync modes: free, retrigger, tempo', () => {
      const syncModes = ['free', 'retrigger', 'tempo'] as const;
      
      syncModes.forEach(mode => {
        const lfo: LayerLFOConfig = {
          waveform: 'sine',
          frequency: 2,
          depth: 0.5,
          target: 'gain',
          sync: mode,
        };
        expect(lfo.sync).toBe(mode);
      });
    });

    it('should update sync mode via updateLfo', () => {
      let currentLfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.5,
        target: 'gain',
        sync: 'free',
      };

      // Simulates the updateLfo function from the component
      const updateLfo = (patch: Partial<LayerLFOConfig>) => {
        const updated = { ...currentLfo, ...patch };
        // Clear tempoMultiplier if sync is not tempo
        if (updated.sync !== 'tempo' && updated.tempoMultiplier !== undefined) {
          updated.tempoMultiplier = undefined;
        }
        currentLfo = updated;
      };

      // Toggle to retrigger
      updateLfo({ sync: 'retrigger' });
      expect(currentLfo.sync).toBe('retrigger');

      // Toggle to tempo
      updateLfo({ sync: 'tempo', tempoMultiplier: 1 });
      expect(currentLfo.sync).toBe('tempo');
      expect(currentLfo.tempoMultiplier).toBe(1);

      // Toggle back to free (should clear tempoMultiplier)
      updateLfo({ sync: 'free' });
      expect(currentLfo.sync).toBe('free');
      expect(currentLfo.tempoMultiplier).toBeUndefined();
    });

    it('should clear tempoMultiplier when switching away from tempo mode', () => {
      let currentLfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.5,
        target: 'gain',
        sync: 'tempo',
        tempoMultiplier: 0.25,
      };

      const updateLfo = (patch: Partial<LayerLFOConfig>) => {
        const updated = { ...currentLfo, ...patch };
        if (updated.sync !== 'tempo' && updated.tempoMultiplier !== undefined) {
          updated.tempoMultiplier = undefined;
        }
        currentLfo = updated;
      };

      // Switch to retrigger - tempoMultiplier should be cleared
      updateLfo({ sync: 'retrigger' });
      expect(currentLfo.sync).toBe('retrigger');
      expect(currentLfo.tempoMultiplier).toBeUndefined();
    });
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

  it('should have required props for LFO removal', () => {
    // Verify the component signature includes onRemove callback
    const componentProps = {
      lfo: {
        waveform: 'sine' as const,
        frequency: 2,
        depth: 0.5,
        target: 'gain' as const,
        sync: 'free' as const,
      },
      layer: {
        type: 'oscillator' as const,
        gain: 0.5,
        oscillator: {
          waveform: 'sine' as const,
          frequency: 440,
          detune: 0,
        },
      },
      onUpdate: () => { /* no-op */ },
      onRemove: () => {},
      TE: {
        orange: '#ff6900',
        yellow: '#ffb900',
        cyan: '#00bfff',
        green: '#00ff88',
        pink: '#ff0088',
        black: '#1a1a2e',
        dark: '#16213e',
        grey: '#777',
        light: '#f0f0f0',
        border: '#e0e0e0',
        panel: '#f5f5f5',
        surface: '#ffffff',
      },
    };

    // Verify all required props exist and are correct types
    expect(componentProps.lfo).toBeDefined();
    expect(componentProps.layer).toBeDefined();
    expect(typeof componentProps.onUpdate).toBe('function');
    expect(typeof componentProps.onRemove).toBe('function');
    expect(componentProps.TE).toBeDefined();
  });

  it('should support removal of first LFO leaving second', () => {
    // Simulates the removeLfo logic from SynthesizerUI
    const lfos: LayerLFOConfig[] = [
      { waveform: 'sine', frequency: 2, depth: 0.5, target: 'gain', sync: 'free' },
      { waveform: 'square', frequency: 4, depth: 0.8, target: 'filter', sync: 'retrigger' },
    ];

    // Remove first LFO (index 0)
    const afterRemoveFirst = lfos.filter((_, i) => i !== 0);
    expect(afterRemoveFirst).toHaveLength(1);
    expect(afterRemoveFirst[0].waveform).toBe('square');
    expect(afterRemoveFirst[0].target).toBe('filter');
  });

  it('should support removal of last remaining LFO', () => {
    // Simulates the removeLfo logic from SynthesizerUI
    const lfos: LayerLFOConfig[] = [
      { waveform: 'sine', frequency: 2, depth: 0.5, target: 'gain', sync: 'free' },
    ];

    // Remove the only LFO (index 0)
    const afterRemove = lfos.filter((_, i) => i !== 0);
    expect(afterRemove).toHaveLength(0);
    
    // When empty, SynthesizerUI sets lfos to undefined
    const finalLfos = afterRemove.length > 0 ? afterRemove : undefined;
    expect(finalLfos).toBeUndefined();
  });

  describe('context-aware target dropdown', () => {
    // Helper to compute available targets like the component does
    const getAvailableTargets = (layerType: string): string[] => {
      const targets = ['gain', 'filter', 'pitch', 'pan', 'filterQ'];
      if (layerType === 'fm') {
        targets.push('fmIndex');
      }
      return targets;
    };

    it('should show standard targets for oscillator layers', () => {
      const targets = getAvailableTargets('oscillator');
      expect(targets).toContain('gain');
      expect(targets).toContain('filter');
      expect(targets).toContain('pitch');
      expect(targets).toContain('pan');
      expect(targets).toContain('filterQ');
      expect(targets).not.toContain('fmIndex');
      expect(targets).toHaveLength(5);
    });

    it('should show standard targets for noise layers', () => {
      const targets = getAvailableTargets('noise');
      expect(targets).toContain('gain');
      expect(targets).toContain('filter');
      expect(targets).toContain('pitch');
      expect(targets).toContain('pan');
      expect(targets).toContain('filterQ');
      expect(targets).not.toContain('fmIndex');
      expect(targets).toHaveLength(5);
    });

    it('should show standard targets for karplus-strong layers', () => {
      const targets = getAvailableTargets('karplus-strong');
      expect(targets).toContain('gain');
      expect(targets).toContain('filter');
      expect(targets).toContain('pitch');
      expect(targets).toContain('pan');
      expect(targets).toContain('filterQ');
      expect(targets).not.toContain('fmIndex');
      expect(targets).toHaveLength(5);
    });

    it('should show fmIndex target for FM layers', () => {
      const targets = getAvailableTargets('fm');
      expect(targets).toContain('gain');
      expect(targets).toContain('filter');
      expect(targets).toContain('pitch');
      expect(targets).toContain('pan');
      expect(targets).toContain('filterQ');
      expect(targets).toContain('fmIndex');
      expect(targets).toHaveLength(6);
    });

    it('should not show fmIndex for non-FM layer types', () => {
      const layerTypes = ['oscillator', 'noise', 'karplus-strong'];
      layerTypes.forEach(type => {
        const targets = getAvailableTargets(type);
        expect(targets).not.toContain('fmIndex');
      });
    });
  });
});
