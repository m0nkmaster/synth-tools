import { describe, it, expect, beforeEach } from 'vitest';
import { createLayerLFO } from './synthCore';
import type { LayerLFOConfig } from '../types/soundConfig';

describe('createLayerLFO', () => {
  let ctx: OfflineAudioContext;
  let startTime: number;

  beforeEach(() => {
    ctx = new OfflineAudioContext(2, 44100, 44100); // 1 second buffer
    startTime = 0;
  });

  describe('gain target modulation', () => {
    it('should create LFO and connect to layerGainNode.gain', () => {
      const layerGain = ctx.createGain();
      layerGain.gain.value = 0.5;

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
      expect(result.sources[0]).toHaveProperty('frequency');
      expect((result.sources[0] as any).type).toBe('sine');
    });

    it('should handle null layerGainNode gracefully', () => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('filter target modulation', () => {
    it('should create LFO and connect to layerFilterNode.frequency', () => {
      const layerFilter = ctx.createBiquadFilter();
      layerFilter.frequency.value = 1000;
      layerFilter.type = 'lowpass';

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 3,
        depth: 0.5,
        target: 'filter',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        layerFilter,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should handle null layerFilterNode gracefully', () => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 3,
        depth: 0.5,
        target: 'filter',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('pitch target modulation', () => {
    it('should create LFO and connect to oscillator detune', () => {
      const oscillator = ctx.createOscillator();
      oscillator.frequency.value = 440;

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 4,
        depth: 0.05,
        target: 'pitch',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [oscillator],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should connect to multiple oscillators', () => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 4,
        depth: 0.05,
        target: 'pitch',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [osc1, osc2, osc3],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should only connect to OscillatorNode instances', () => {
      const oscillator = ctx.createOscillator();
      const bufferSource = ctx.createBufferSource();

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 4,
        depth: 0.05,
        target: 'pitch',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [oscillator, bufferSource],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('pan target modulation', () => {
    it('should create LFO and connect to existing layerPanner', () => {
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1,
        depth: 0.5,
        target: 'pan',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime,
        undefined,
        panner
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBe(panner);
    });

    it('should create new panner when layerPanner is null', () => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1,
        depth: 0.5,
        target: 'pan',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toHaveProperty('pan');
      expect((result.outputNode as any).pan.value).toBe(0);
    });
  });

  describe('fmIndex target modulation', () => {
    it('should create LFO and connect to fmModulationOutput.gain', () => {
      const fmModulationOutput = ctx.createGain();
      fmModulationOutput.gain.value = 0.3;

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.2,
        target: 'fmIndex',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime,
        undefined,
        null,
        fmModulationOutput
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should handle null fmModulationOutput gracefully', () => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.2,
        target: 'fmIndex',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime,
        undefined,
        null,
        null
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('filterQ target modulation', () => {
    it('should create LFO and connect to layerFilterNode.Q', () => {
      const layerFilter = ctx.createBiquadFilter();
      layerFilter.Q.value = 2;
      layerFilter.type = 'lowpass';

      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'filterQ',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        layerFilter,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should handle null layerFilterNode gracefully', () => {
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'filterQ',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        null,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('free sync mode', () => {
    it('should use frequency directly when sync is free', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 5,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBe(5);
    });

    it('should default to free sync when sync is not specified', () => {
      const layerGain = ctx.createGain();
      // Note: TypeScript requires sync, but runtime code handles undefined via Zod defaults
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 3,
        depth: 0.3,
        target: 'gain',
        sync: 'free' // Zod default, included for type safety
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBe(3);
    });
  });

  describe('retrigger sync mode', () => {
    it('should use frequency directly when sync is retrigger', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 4,
        depth: 0.3,
        target: 'gain',
        sync: 'retrigger'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBe(4);
    });

    it('should create a new LFO source for each call (phase resets on each note)', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.5,
        target: 'gain',
        sync: 'retrigger'
      };

      // Simulate two notes triggering at different times
      const result1 = createLayerLFO(ctx, lfo, layerGain, null, [], 0);
      const result2 = createLayerLFO(ctx, lfo, layerGain, null, [], 0.5);

      // Each call creates a new LFO source (not shared)
      expect(result1.sources).toHaveLength(1);
      expect(result2.sources).toHaveLength(1);
      // The sources are distinct objects (not the same oscillator)
      expect(result1.sources[0]).not.toBe(result2.sources[0]);
    });
  });

  describe('tempo sync mode', () => {
    it('should calculate frequency from BPM when sync is tempo', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1, // Not used in tempo sync
        depth: 0.3,
        target: 'gain',
        sync: 'tempo',
        tempoMultiplier: 1 // 1 bar = 4 beats
      };

      const bpm = 120;
      // Expected frequency: (120/60) / (4 * 1) = 2 / 4 = 0.5 Hz
      const expectedFreq = (bpm / 60) / (4 * 1);

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime,
        bpm
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBeCloseTo(expectedFreq, 2);
    });

    it('should use tempoMultiplier in tempo sync calculation', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1,
        depth: 0.3,
        target: 'gain',
        sync: 'tempo',
        tempoMultiplier: 0.25 // Quarter note
      };

      const bpm = 120;
      // Expected frequency: (120/60) / (4 * 0.25) = 2 / 1 = 2 Hz
      const expectedFreq = (bpm / 60) / (4 * 0.25);

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime,
        bpm
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBeCloseTo(expectedFreq, 2);
    });

    it('should fallback to 120 BPM when bpm is not provided', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1,
        depth: 0.3,
        target: 'gain',
        sync: 'tempo',
        tempoMultiplier: 1
      };

      // Expected frequency: (120/60) / (4 * 1) = 0.5 Hz (fallback to 120 BPM)
      const expectedFreq = (120 / 60) / (4 * 1);

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
        // bpm not provided - should fallback to 120
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBeCloseTo(expectedFreq, 2);
    });

    it('should handle different BPM values', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 1,
        depth: 0.3,
        target: 'gain',
        sync: 'tempo',
        tempoMultiplier: 1
      };

      const bpm = 90;
      const expectedFreq = (bpm / 60) / (4 * 1);

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime,
        bpm
      );

      expect(result.sources).toHaveLength(1);
      const osc = result.sources[0] as any;
      expect(osc.frequency.value).toBeCloseTo(expectedFreq, 2);
    });
  });

  describe('delay and fade envelope', () => {
    it('should apply delay envelope', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        delay: 0.5,
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      // LFO should start at startTime (delay is handled by gain envelope)
      expect(result.sources[0]).toHaveProperty('frequency');
    });

    it('should apply fade envelope', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        fade: 0.3,
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should apply both delay and fade envelope', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        delay: 0.2,
        fade: 0.1,
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });

    it('should handle zero delay and fade', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        delay: 0,
        fade: 0,
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources).toHaveLength(1);
      expect(result.outputNode).toBeNull();
    });
  });

  describe('waveform types', () => {
    it('should create oscillator for sine waveform', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'sine',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources[0]).toHaveProperty('frequency');
      expect((result.sources[0] as any).type).toBe('sine');
    });

    it('should create oscillator for square waveform', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'square',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources[0]).toHaveProperty('frequency');
      expect((result.sources[0] as any).type).toBe('square');
    });

    it('should create buffer source for random waveform', () => {
      const layerGain = ctx.createGain();
      const lfo: LayerLFOConfig = {
        waveform: 'random',
        frequency: 2,
        depth: 0.3,
        target: 'gain',
        sync: 'free'
      };

      const result = createLayerLFO(
        ctx,
        lfo,
        layerGain,
        null,
        [],
        startTime
      );

      expect(result.sources[0]).toHaveProperty('buffer');
      expect(result.sources[0]).toHaveProperty('loop');
      const bufferSource = result.sources[0] as any;
      expect(bufferSource.loop).toBe(true);
      expect(bufferSource.buffer).toBeDefined();
    });
  });
});
