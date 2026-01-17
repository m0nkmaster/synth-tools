/**
 * Real-time synthesizer for live MIDI input
 * Uses AudioContext (not OfflineAudioContext) for immediate playback
 * Shares core audio graph creation with static synthesizer via synthCore
 */

import type { SoundConfig } from '../types/soundConfig';
import {
  createLayerSources,
  createFilter,
  createSaturation,
  createLayerPanner,
  createEffectsChain,
  createLFO,
  createLayerLFO,
  createPersistentLFOSource,
  connectLFOModulationRouting,
  applyADSREnvelope,
  applyReleaseEnvelope,
  applyFilterEnvelope,
  applyPitchEnvelopeRealtime,
  isFMLayerResult,
  type FMLayerResult,
  type PersistentLFOSource,
} from './synthCore';

// Safe value helper - returns fallback for non-finite values
function safe(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

interface ActiveVoice {
  note: number;
  sources: AudioScheduledSourceNode[];
  gainNode: GainNode;
  filterNode?: BiquadFilterNode;
  filterBaseFreq?: number;
  releaseTime: number;
  startTime: number;
  lfoSources?: AudioScheduledSourceNode[];
}

export class RealtimeSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsInput: AudioNode | null = null;
  private effectsOutput: AudioNode | null = null;
  private activeVoices: Map<number, ActiveVoice> = new Map();
  private config: SoundConfig;
  private maxPolyphony = 16;
  // Persistent LFOs for 'free' sync mode - shared across voices
  // Key format: "layerIndex-lfoIndex" e.g. "0-0" for layer 0, LFO 0
  private persistentLayerLFOs: Map<string, PersistentLFOSource> = new Map();

  constructor(config: SoundConfig) {
    this.config = config;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      // Match the static synth's output level (no arbitrary reduction)
      this.masterGain.gain.value = 1.0;

      // Create effects chain
      this.rebuildEffectsChain();
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    return this.ctx;
  }

  private rebuildEffectsChain(): void {
    if (!this.ctx || !this.masterGain) return;

    // Disconnect old effects chain if it exists
    if (this.effectsOutput) {
      try {
        this.effectsOutput.disconnect();
      } catch {
        // Already disconnected
      }
    }

    // Create new effects chain
    const effects = createEffectsChain(this.ctx, this.config.effects);
    this.effectsInput = effects.input;
    this.effectsOutput = effects.output;
    effects.output.connect(this.masterGain);
  }

  updateConfig(config: SoundConfig): void {
    this.config = config;
    // Rebuild effects chain when config changes
    this.rebuildEffectsChain();
    // Clear persistent LFOs when config changes (they'll be recreated on next noteOn)
    this.clearPersistentLFOs();
  }

  private clearPersistentLFOs(): void {
    for (const persistentLFO of this.persistentLayerLFOs.values()) {
      try {
        persistentLFO.source.stop();
        persistentLFO.output.disconnect();
      } catch {
        // Already stopped or disconnected
      }
    }
    this.persistentLayerLFOs.clear();
  }

  noteOn(note: number, velocity: number): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    // Steal oldest voice if at max polyphony
    if (this.activeVoices.size >= this.maxPolyphony) {
      const oldest = Array.from(this.activeVoices.entries()).sort(
        (a, b) => a[1].startTime - b[1].startTime
      )[0];
      if (oldest) {
        this.releaseVoice(oldest[0], true);
      }
    }

    // Release any existing voice on this note
    if (this.activeVoices.has(note)) {
      this.releaseVoice(note, true);
    }

    const baseFreq = 440 * Math.pow(2, (note - 69) / 12);
    const velocityGain = (velocity / 127) * this.config.dynamics.velocity;
    const { attack, decay, sustain, release } = this.config.envelope;

    // Create voice using shared core
    const voice = this.createVoice(
      ctx,
      baseFreq,
      velocityGain,
      now,
      attack,
      decay,
      sustain,
      release
    );

    this.activeVoices.set(note, {
      note,
      sources: voice.sources,
      gainNode: voice.gainNode,
      filterNode: voice.filterNode,
      filterBaseFreq: voice.filterBaseFreq,
      releaseTime: voice.releaseTime,
      lfoSources: voice.lfoSources,
      startTime: now,
    });
  }

  noteOff(note: number): void {
    this.releaseVoice(note, false);
  }

  private createVoice(
    ctx: AudioContext,
    frequency: number,
    velocity: number,
    startTime: number,
    attack: number,
    decay: number,
    sustain: number,
    release: number
  ): Omit<ActiveVoice, 'note' | 'startTime'> {
    const gainNode = ctx.createGain();
    const allSources: AudioScheduledSourceNode[] = [];
    const lfoSources: AudioScheduledSourceNode[] = [];
    let filterNode: BiquadFilterNode | undefined;
    let filterBaseFreq: number | undefined;

    // Create layer mix node
    const layerMix = ctx.createGain();

    // === FM ROUTING: Two-pass processing ===
    // Pass 1: Create all layers, collecting FM layer results for routing
    interface LayerInfo {
      layerIndex: number;
      layer: SoundConfig['synthesis']['layers'][0];
      layerGain: GainNode;
      result: ReturnType<typeof createLayerSources>;
    }
    const layerInfos: LayerInfo[] = [];
    const fmLayerResults: Map<number, FMLayerResult> = new Map();

    for (let i = 0; i < this.config.synthesis.layers.length; i++) {
      const layer = this.config.synthesis.layers[i];
      const layerGain = ctx.createGain();

      // Use shared core for layer creation - always use MIDI frequency
      const result = createLayerSources(
        ctx,
        layer,
        frequency, // Use MIDI note frequency, not config frequency
        startTime
      );
      allSources.push(...result.sources);

      // Track FM layers for routing
      if (isFMLayerResult(result)) {
        fmLayerResults.set(i, result);
      }

      // Apply pitch envelope to oscillator sources
      if (layer.oscillator?.pitchEnvelope) {
        const pitchEnv = layer.oscillator.pitchEnvelope;
        for (const source of result.sources) {
          if (source instanceof OscillatorNode) {
            applyPitchEnvelopeRealtime(source.frequency, frequency, pitchEnv, startTime);
          }
        }
      }

      // Layer filter with envelope (matching static synth)
      let layerOutput: AudioNode = result.output;
      let layerFilter: BiquadFilterNode | null = null;
      if (layer.filter) {
        layerFilter = createFilter(ctx, layer.filter);
        result.output.connect(layerFilter);
        layerOutput = layerFilter;
        
        // Apply filter envelope if defined
        if (layer.filter.envelope) {
          applyFilterEnvelope(
            layerFilter.frequency,
            layer.filter.frequency,
            layer.filter.envelope,
            startTime
          );
        }
      }

      // Layer saturation (matching static synth)
      if (layer.saturation) {
        const sat = createSaturation(ctx, layer.saturation);
        layerOutput.connect(sat);
        layerOutput = sat;
      }

      // Create panner if layer.pan is defined (after saturation, before layer gain)
      let layerPanner: StereoPannerNode | null = null;
      if (layer.pan !== undefined) {
        const panner = createLayerPanner(ctx, layer.pan);
        if (panner) {
          layerPanner = panner;
          layerOutput.connect(panner);
          layerOutput = panner;
        }
      }

      // Apply per-layer envelope if defined, otherwise use layer gain
      if (layer.envelope) {
        applyADSREnvelope(
          layerGain.gain,
          layer.envelope,
          layer.gain,
          startTime
        );
      } else {
        layerGain.gain.value = safe(layer.gain, 1);
      }

      layerOutput.connect(layerGain);
      
      // Process layer LFOs if present
      if (layer.lfos && layer.lfos.length > 0) {
        for (let lfoIndex = 0; lfoIndex < layer.lfos.length; lfoIndex++) {
          const lfo = layer.lfos[lfoIndex];
          const syncMode = lfo.sync ?? 'free';
          
          if (syncMode === 'free') {
            // 'free' mode: use persistent LFO that maintains phase across notes
            const lfoKey = `${i}-${lfoIndex}`;
            let persistentLFO = this.persistentLayerLFOs.get(lfoKey);
            
            if (!persistentLFO) {
              // Create persistent LFO on first use
              persistentLFO = createPersistentLFOSource(ctx, lfo, this.config.timing.bpm);
              this.persistentLayerLFOs.set(lfoKey, persistentLFO);
            }
            
            // Connect modulation routing for this voice
            const routingResult = connectLFOModulationRouting(
              ctx,
              lfo,
              persistentLFO.output,
              layerGain,
              layerFilter,
              result.sources,
              startTime,
              layerPanner,
              isFMLayerResult(result) ? result.modulationOutput : null
            );
            
            // Handle outputNode if it changes signal routing
            if (routingResult.outputNode) {
              if (routingResult.outputNode !== layerOutput) {
                layerGain.disconnect();
                routingResult.outputNode.connect(layerGain);
                layerOutput = routingResult.outputNode;
                layerPanner = routingResult.outputNode instanceof StereoPannerNode ? routingResult.outputNode : layerPanner;
              }
            }
          } else {
            // 'retrigger' or 'tempo' mode: create per-voice LFO (phase resets per note)
            const lfoResult = createLayerLFO(
              ctx,
              lfo,
              layerGain,
              layerFilter,
              result.sources,
              startTime,
              this.config.timing.bpm,
              layerPanner,
              isFMLayerResult(result) ? result.modulationOutput : null
            );
            // Track LFO sources for cleanup
            lfoSources.push(...lfoResult.sources);
            // Handle outputNode if it changes signal routing (most targets return null)
            if (lfoResult.outputNode) {
              // If LFO returns a new output node (e.g., pan target creates panner), update layerOutput
              // Only reconnect if it's a different node than what's already in the chain
              if (lfoResult.outputNode !== layerOutput) {
                layerGain.disconnect();
                lfoResult.outputNode.connect(layerGain);
                layerOutput = lfoResult.outputNode;
                layerPanner = lfoResult.outputNode instanceof StereoPannerNode ? lfoResult.outputNode : layerPanner;
              }
            }
          }
        }
      }
      
      layerInfos.push({ layerIndex: i, layer, layerGain, result });
    }

    // Pass 2: Wire up FM modulation routing
    for (const { layerIndex, layer, layerGain } of layerInfos) {
      const fmResult = fmLayerResults.get(layerIndex);
      
      if (fmResult && layer.fm?.modulatesLayer !== undefined) {
        // This FM layer modulates another FM layer
        const targetIndex = layer.fm.modulatesLayer;
        const targetFM = fmLayerResults.get(targetIndex);
        
        if (targetFM) {
          // Route modulation output to target's carrier frequency
          fmResult.modulationOutput.connect(targetFM.carrierFrequencyParam);
          // Don't connect to mixer (this is a modulator, not an audio output)
        } else {
          // Target not found or not an FM layer - fall back to audio output
          layerGain.connect(layerMix);
        }
      } else {
        // Normal audio output to mixer
        layerGain.connect(layerMix);
      }
    }

    // Global filter with envelope (matching static synth)
    if (this.config.filter) {
      filterNode = createFilter(ctx, this.config.filter);
      filterBaseFreq = this.config.filter.frequency;
      layerMix.connect(filterNode);
      filterNode.connect(gainNode);
      
      // Apply global filter envelope if defined
      if (this.config.filter.envelope) {
        applyFilterEnvelope(
          filterNode.frequency,
          this.config.filter.frequency,
          this.config.filter.envelope,
          startTime
        );
      }
    } else {
      layerMix.connect(gainNode);
    }

    // Apply envelope using shared core
    applyADSREnvelope(
      gainNode.gain,
      { attack, decay, sustain, release },
      velocity,
      startTime
    );

    // Determine what to connect to effects
    let outputNode: AudioNode = gainNode;

    // LFO modulation (using shared core)
    if (this.config.lfo) {
      const lfoResult = createLFO(ctx, this.config.lfo, gainNode, filterNode ?? null, allSources, startTime);
      if (lfoResult.output) {
        outputNode = lfoResult.output;
      }
      lfoSources.push(...lfoResult.sources);
    }

    // Connect to effects chain or master
    if (this.effectsInput) {
      outputNode.connect(this.effectsInput);
    } else if (this.masterGain) {
      outputNode.connect(this.masterGain);
    }

    return {
      sources: allSources,
      gainNode,
      filterNode,
      filterBaseFreq,
      releaseTime: release,
      lfoSources: lfoSources.length > 0 ? lfoSources : undefined,
    };
  }

  private releaseVoice(note: number, immediate: boolean): void {
    const active = this.activeVoices.get(note);
    if (!active) return;

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const releaseTime = immediate ? 0.01 : Math.max(0.001, active.releaseTime);

    // Apply release envelope using shared core
    applyReleaseEnvelope(active.gainNode.gain, releaseTime, now);

    // Apply filter release envelope if applicable
    if (active.filterNode && active.filterBaseFreq !== undefined && this.config.filter?.envelope) {
      const filterRelease = this.config.filter.envelope.release;
      const safeRelease = Math.max(0.001, immediate ? 0.01 : filterRelease);
      const targetFreq = Math.max(20, active.filterBaseFreq);
      
      active.filterNode.frequency.cancelScheduledValues(now);
      active.filterNode.frequency.setValueAtTime(active.filterNode.frequency.value, now);
      active.filterNode.frequency.exponentialRampToValueAtTime(targetFreq, now + safeRelease);
    }

    // Stop sources after release
    const stopTime = now + releaseTime + 0.01;
    active.sources.forEach((src) => {
      try {
        src.stop(stopTime);
      } catch {
        // Source already stopped
      }
    });

    // Stop LFO sources
    active.lfoSources?.forEach((src) => {
      try {
        src.stop(stopTime);
      } catch {
        // Source already stopped
      }
    });

    // Clean up after release
    setTimeout(
      () => {
        try {
          active.gainNode.disconnect();
          active.filterNode?.disconnect();
        } catch {
          // Already disconnected
        }
      },
      (releaseTime + 0.1) * 1000
    );

    this.activeVoices.delete(note);
  }

  allNotesOff(): void {
    for (const note of this.activeVoices.keys()) {
      this.releaseVoice(note, true);
    }
  }

  dispose(): void {
    this.allNotesOff();
    this.clearPersistentLFOs();
    if (this.ctx) {
      this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.effectsInput = null;
  }

  getActiveNoteCount(): number {
    return this.activeVoices.size;
  }
}
