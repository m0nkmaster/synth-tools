import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { importDelugePatchXml } from './delugeAdapter';
import { decodeFixedPointHex, parseDelugePatchXml } from './delugePatch';
import { synthesizeSound } from './synthesizer';
import { soundConfigSchema } from '../types/soundConfig';

if (!globalThis.DOMParser) {
  Object.defineProperty(globalThis, 'DOMParser', { value: new JSDOM('').window.DOMParser, configurable: true });
}

const attributeXml = `<?xml version="1.0" encoding="UTF-8"?>
<sound mode="subtractive" modFXType="StereoChorus">
  <osc1 type="saw" transpose="-12" cents="0" />
  <osc2 type="square" transpose="0" cents="5" />
  <lfo1 type="triangle" syncLevel="0" />
  <unison num="2" detune="2" spread="0" />
  <defaultParams oscAVolume="0x7FFFFFFF" oscBVolume="0x00000000" noiseVolume="0x80000000" lpfFrequency="0x4CCCCCA8" lpfResonance="0x80000000" lfo1Rate="0x1999997E" modFXDepth="0xE6666654" reverbAmount="0xE6666654">
    <envelope1 attack="0x99999995" decay="0xE6666654" sustain="0x7FFFFFFF" release="0xE6666654" />
    <patchCables>
      <patchCable source="lfo1" destination="lpfFrequency" amount="0x028F5C28" />
    </patchCables>
  </defaultParams>
</sound>`;

const childXml = `<?xml version="1.0" encoding="UTF-8"?>
<sound>
  <osc1><type>square</type><transpose>12</transpose><cents>0</cents></osc1>
  <mode>fm</mode>
  <modulator1><transpose>24</transpose><cents>0</cents></modulator1>
  <defaultParams>
    <oscAVolume>0x7FFFFFFF</oscAVolume>
    <modulator1Amount>0xD4000000</modulator1Amount>
    <modulator1Feedback>0x8C000000</modulator1Feedback>
    <lpfFrequency>0x7FFFFFFF</lpfFrequency>
    <lpfResonance>0x00000000</lpfResonance>
    <envelope1><attack>0xB333332A</attack><decay>0xDC28F5B2</decay><sustain>0xCCCCCCBF</sustain><release>0xC28F5C1D</release></envelope1>
    <envelope2><attack>0x80000000</attack><decay>0x06000000</decay><sustain>0x80000000</sustain><release>0xCCCCCCBF</release></envelope2>
  </defaultParams>
</sound>`;

const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<sound mode="subtractive">
  <osc1 type="sample"><sampleRanges><sampleRange fileName="SAMPLES/PAD.wav" /></sampleRanges></osc1>
  <defaultParams oscAVolume="0x7FFFFFFF" lpfFrequency="0x7FFFFFFF">
    <envelope1 attack="0x80000000" decay="0x99999995" sustain="0x80000000" release="0x99999995" />
  </defaultParams>
</sound>`;

describe('Deluge patch import', () => {
  it('parses attribute-style XML', () => {
    const patch = parseDelugePatchXml(attributeXml);
    expect(patch.mode).toBe('subtractive');
    expect(patch.osc1?.type).toBe('saw');
    expect(patch.envelope1?.sustain).toBeCloseTo(1);
    expect(patch.patchCables[0]).toMatchObject({ source: 'lfo1', destination: 'lpfFrequency' });
  });

  it('parses child-element-style XML', () => {
    const patch = parseDelugePatchXml(childXml);
    expect(patch.mode).toBe('fm');
    expect(patch.osc1?.transpose).toBe(12);
    expect(patch.params.modulator1Amount).toBeLessThan(0);
  });

  it('decodes fixed-point hex params', () => {
    expect(decodeFixedPointHex('0x7FFFFFFF')).toBeCloseTo(1);
    expect(decodeFixedPointHex('0x00000000')).toBe(0);
    expect(decodeFixedPointHex('0x80000000')).toBe(-1);
  });

  it('converts subtractive patches to valid SoundConfig', () => {
    const { config, warnings } = importDelugePatchXml(attributeXml, 'Rob Bass.XML');
    expect(soundConfigSchema.safeParse(config).success).toBe(true);
    expect(config.synthesis.layers[0].type).toBe('oscillator');
    expect(config.synthesis.layers[0].oscillator?.waveform).toBe('sawtooth');
    expect(config.effects.chorus).toBeDefined();
    expect(warnings).toEqual([]);
  });

  it('converts basic FM patches to valid SoundConfig', () => {
    const { config, warnings } = importDelugePatchXml(childXml, '068 FM Bells 1.XML');
    expect(soundConfigSchema.safeParse(config).success).toBe(true);
    expect(config.synthesis.layers[0].type).toBe('fm');
    expect(config.synthesis.layers[0].fm?.ratio).toBeCloseTo(2);
    expect(warnings.some(warning => warning.includes('FM'))).toBe(true);
  });

  it('warns on sample-backed patches without crashing', () => {
    const { config, warnings } = importDelugePatchXml(sampleXml, 'Sample Patch.XML');
    expect(soundConfigSchema.safeParse(config).success).toBe(true);
    expect(config.synthesis.layers.length).toBe(1);
    expect(warnings.some(warning => warning.includes('Sample oscillator'))).toBe(true);
  });

  it('smoke-tests imported configs with synthesizeSound', async () => {
    const { config } = importDelugePatchXml(childXml, '068 FM Bells 1.XML');
    const buffer = await synthesizeSound(config);
    expect(buffer.length).toBeGreaterThan(0);
    expect(buffer.sampleRate).toBe(44100);
  });
});
