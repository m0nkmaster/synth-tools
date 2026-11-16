import { parseDelugePatchXml, type DelugeEnvelope, type DelugeOscillator, type DelugePatch } from './delugePatch';
import { BOUNDS, soundConfigSchema, type Layer, type SoundConfig } from '../types/soundConfig';

export interface DelugeImportResult {
  config: SoundConfig;
  warnings: string[];
}

export function importDelugePatchXml(xml: string, fileName?: string): DelugeImportResult {
  return delugePatchToSoundConfig(parseDelugePatchXml(xml), fileName);
}

export function delugePatchToSoundConfig(patch: DelugePatch, fileName?: string): DelugeImportResult {
  const warnings: string[] = [];
  const name = patch.name || fileName?.replace(/\.xml$/i, '') || 'Imported Deluge Patch';
  const envelope = convertEnvelope(patch.envelope1);
  const layers = patch.mode === 'fm'
    ? convertFmLayers(patch, envelope, warnings)
    : convertSubtractiveLayers(patch, envelope, warnings);

  if (layers.length === 0) {
    warnings.push('No supported Deluge oscillators found; inserted a simple sine layer so the patch remains playable.');
    layers.push({
      type: 'oscillator',
      gain: 0.5,
      envelope,
      oscillator: { waveform: 'sine', frequency: 440, detune: 0 },
    });
  }

  const config: SoundConfig = soundConfigSchema.parse({
    synthesis: { layers: layers.slice(0, 8) },
    envelope,
    filter: convertFilter(patch),
    lfo: convertLfo(patch, warnings),
    effects: convertEffects(patch),
    timing: { duration: inferDuration(envelope) },
    dynamics: { velocity: 0.85, normalize: true },
    metadata: {
      name,
      category: inferCategory(name, patch),
      description: `Approximation imported from Deluge ${patch.mode || 'subtractive'} patch.`,
      tags: ['deluge', 'imported', patch.mode || 'subtractive'],
    },
  });

  addUnsupportedWarnings(patch, warnings);
  return { config, warnings };
}

function convertSubtractiveLayers(patch: DelugePatch, envelope: SoundConfig['envelope'], warnings: string[]): Layer[] {
  const layers: Layer[] = [];
  addOscillatorLayer(layers, patch.osc1, unitParam(patch, 'oscAVolume', 1), envelope, patch, warnings);
  addOscillatorLayer(layers, patch.osc2, unitParam(patch, 'oscBVolume', 0), envelope, patch, warnings);

  const noiseGain = unitParam(patch, 'noiseVolume', 0);
  if (noiseGain > 0.02) {
    layers.push({
      type: 'noise',
      gain: clamp(noiseGain * 0.4, 0.02, 0.35),
      envelope,
      noise: { type: 'pink' },
      filter: { type: 'lowpass', frequency: 8000, q: 0.8 },
    });
  }

  return layers;
}

function convertFmLayers(patch: DelugePatch, envelope: SoundConfig['envelope'], warnings: string[]): Layer[] {
  const carrier = patch.osc1;
  const carrierTranspose = (carrier?.transpose ?? 0) + patch.transpose;
  const modulatorTranspose = patch.modulator1?.transpose ?? carrierTranspose + 12;
  const ratio = clamp(Math.pow(2, (modulatorTranspose - carrierTranspose) / 12), BOUNDS.fm.ratio.min, BOUNDS.fm.ratio.max);
  warnings.push('Deluge FM operators and patch cables were converted to a single FM layer approximation.');

  return [{
    type: 'fm',
    gain: clamp(unitParam(patch, 'oscAVolume', 1), 0.1, 1),
    envelope,
    filter: convertLayerFilter(patch),
    fm: {
      ratio,
      waveform: mapWaveform(carrier?.type || 'sine'),
      modulationIndex: clamp(unitParam(patch, 'modulator1Amount', 0) * 1.2, 0, 1),
      feedback: clamp(unitParam(patch, 'modulator1Feedback', 0), 0, 1),
      envelope: patch.envelope2 ? convertEnvelope(patch.envelope2) : undefined,
    },
  }];
}

function addOscillatorLayer(
  layers: Layer[],
  oscillator: DelugeOscillator | undefined,
  gain: number,
  envelope: SoundConfig['envelope'],
  patch: DelugePatch,
  warnings: string[],
): void {
  if (!oscillator || gain <= 0.02) return;
  if (oscillator.sampleBacked) {
    warnings.push(`Sample oscillator '${oscillator.type}' is unsupported and was skipped.`);
    return;
  }
  if (!['sine', 'square', 'saw', 'triangle'].includes(oscillator.type)) {
    warnings.push(`Oscillator type '${oscillator.type}' was approximated as a sine wave.`);
  }

  layers.push({
    type: 'oscillator',
    gain: clamp(gain, 0.05, 1),
    envelope,
    filter: convertLayerFilter(patch),
    oscillator: {
      waveform: mapWaveform(oscillator.type),
      frequency: frequencyFromTranspose(oscillator.transpose + patch.transpose),
      detune: clamp(oscillator.cents, BOUNDS.oscillator.detune.min, BOUNDS.oscillator.detune.max),
      unison: convertUnison(patch),
    },
  });
}

function convertLayerFilter(patch: DelugePatch): Layer['filter'] {
  return {
    type: 'lowpass',
    frequency: filterFrequency(unitParam(patch, 'lpfFrequency', 1)),
    q: filterQ(unitParam(patch, 'lpfResonance', 0)),
  };
}

function convertFilter(patch: DelugePatch): SoundConfig['filter'] {
  return {
    type: 'lowpass',
    frequency: filterFrequency(unitParam(patch, 'lpfFrequency', 1)),
    q: filterQ(unitParam(patch, 'lpfResonance', 0)),
    gain: 0,
  };
}

function convertUnison(patch: DelugePatch): NonNullable<NonNullable<Layer['oscillator']>['unison']> | undefined {
  if (!patch.unison || patch.unison.num <= 1) return undefined;
  return {
    voices: clamp(Math.round(patch.unison.num), BOUNDS.unison.voices.min, BOUNDS.unison.voices.max),
    detune: clamp(patch.unison.detune * 5, BOUNDS.unison.detune.min, BOUNDS.unison.detune.max),
    spread: clamp(patch.unison.spread || 0.35, BOUNDS.unison.spread.min, BOUNDS.unison.spread.max),
  };
}

function convertLfo(patch: DelugePatch, warnings: string[]): SoundConfig['lfo'] {
  const cable = patch.patchCables.find(item => item.source === 'lfo1');
  if (!patch.lfo1 || !cable) return undefined;

  const target = lfoTarget(cable.destination);
  if (!target) {
    warnings.push(`LFO destination '${cable.destination}' is unsupported and was not imported.`);
    return undefined;
  }

  return {
    waveform: mapLfoWaveform(patch.lfo1.type),
    frequency: clamp(0.1 + unitParam(patch, 'lfo1Rate', 0.3) * 12, BOUNDS.lfo.frequency.min, BOUNDS.lfo.frequency.max),
    depth: clamp(Math.abs(cable.amount), 0.02, 1),
    target,
  };
}

function convertEffects(patch: DelugePatch): SoundConfig['effects'] {
  const effects: SoundConfig['effects'] = {};
  const reverb = unitParam(patch, 'reverbAmount', 0);
  const delayFeedback = unitParam(patch, 'delayFeedback', 0);
  const delayRate = unitParam(patch, 'delayRate', 0.3);
  const bitCrush = unitParam(patch, 'bitCrush', 0);
  const sampleRateReduction = unitParam(patch, 'sampleRateReduction', 0);

  if (reverb > 0.05) {
    effects.reverb = { decay: 1 + reverb * 4, damping: 0.45, mix: clamp(reverb * 0.5, 0.05, 0.5) };
  }
  if (delayFeedback > 0.05) {
    effects.delay = { time: clamp(0.05 + delayRate * 0.7, BOUNDS.delay.time.min, BOUNDS.delay.time.max), feedback: clamp(delayFeedback, 0.05, 0.8), mix: 0.25 };
  }
  if (patch.modFXType.toLowerCase().includes('chorus')) {
    effects.chorus = {
      rate: clamp(0.2 + unitParam(patch, 'modFXRate', 0.3) * 4, BOUNDS.chorus.rate.min, BOUNDS.chorus.rate.max),
      depth: clamp(unitParam(patch, 'modFXDepth', 0.5), 0.1, 1),
      mix: 0.35,
      feedback: clamp(unitParam(patch, 'modFXFeedback', 0), 0, 0.7),
      delay: 25,
    };
  }
  if (bitCrush > 0.05 || sampleRateReduction > 0.05) {
    const amount = clamp(Math.max(bitCrush, sampleRateReduction), 0.05, 1);
    effects.distortion = { type: 'bitcrush', amount, mix: clamp(amount * 0.5, 0.05, 0.5) };
  }

  return effects;
}

function convertEnvelope(envelope?: DelugeEnvelope): SoundConfig['envelope'] {
  if (!envelope) return { attack: 0.01, decay: 0.4, sustain: 0.7, release: 0.2 };
  return {
    attack: timeFromUnit(toUnit(envelope.attack), BOUNDS.envelope.attack.min, BOUNDS.envelope.attack.max),
    decay: timeFromUnit(toUnit(envelope.decay), BOUNDS.envelope.decay.min, BOUNDS.envelope.decay.max),
    sustain: toUnit(envelope.sustain),
    release: timeFromUnit(toUnit(envelope.release), BOUNDS.envelope.release.min, BOUNDS.envelope.release.max),
  };
}

function addUnsupportedWarnings(patch: DelugePatch, warnings: string[]): void {
  const unsupportedPatchCables = patch.patchCables.filter(cable => cable.source !== 'lfo1' && cable.source !== 'velocity');
  if (unsupportedPatchCables.length > 0) {
    warnings.push(`${unsupportedPatchCables.length} Deluge patch cable(s) were not imported.`);
  }
  if (patch.arpeggiatorMode && patch.arpeggiatorMode !== 'off') {
    warnings.push('Deluge arpeggiator settings are not imported.');
  }
}

function mapWaveform(type: string): NonNullable<Layer['oscillator']>['waveform'] {
  if (type === 'square') return 'square';
  if (type === 'saw') return 'sawtooth';
  if (type === 'triangle') return 'triangle';
  return 'sine';
}

function mapLfoWaveform(type: string): NonNullable<SoundConfig['lfo']>['waveform'] {
  if (type === 'square') return 'square';
  if (type === 'saw') return 'sawtooth';
  if (type === 'sawtooth') return 'sawtooth';
  if (type === 'sine') return 'sine';
  return 'triangle';
}

function lfoTarget(destination: string): NonNullable<SoundConfig['lfo']>['target'] | undefined {
  const normalized = destination.toLowerCase();
  if (normalized.includes('lpf') || normalized.includes('filter')) return 'filter';
  if (normalized.includes('pitch') || normalized.includes('phase')) return 'pitch';
  if (normalized.includes('volume')) return 'amplitude';
  if (normalized.includes('pan')) return 'pan';
  return undefined;
}

function unitParam(patch: DelugePatch, key: string, fallback: number): number {
  const value = patch.params[key];
  return value === undefined ? fallback : toUnit(value);
}

function toUnit(value: number): number {
  return clamp((value + 1) / 2, 0, 1);
}

function filterFrequency(unit: number): number {
  return clamp(20 * Math.pow(1000, clamp(unit, 0, 1)), BOUNDS.filter.frequency.min, BOUNDS.filter.frequency.max);
}

function filterQ(unit: number): number {
  return clamp(0.3 + unit * 8, BOUNDS.filter.q.min, 20);
}

function timeFromUnit(unit: number, min: number, max: number): number {
  return min + Math.pow(clamp(unit, 0, 1), 2.5) * (max - min);
}

function frequencyFromTranspose(semitones: number): number {
  return clamp(440 * Math.pow(2, semitones / 12), BOUNDS.oscillator.frequency.min, BOUNDS.oscillator.frequency.max);
}

function inferDuration(envelope: SoundConfig['envelope']): number {
  return clamp(envelope.attack + envelope.decay + envelope.release + 0.5, BOUNDS.timing.duration.min, 6);
}

function inferCategory(name: string, patch: DelugePatch): SoundConfig['metadata']['category'] {
  const lower = name.toLowerCase();
  if (lower.includes('bass')) return 'bass';
  if (lower.includes('lead')) return 'lead';
  if (lower.includes('pad') || lower.includes('atmos')) return 'pad';
  if (lower.includes('fx')) return 'fx';
  if (patch.mode === 'fm') return 'lead';
  return 'other';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
