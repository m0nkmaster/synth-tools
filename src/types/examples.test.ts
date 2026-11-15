import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { removeSynthesisLayer, soundConfigSchema, type Layer } from './soundConfig';

describe('shipped presets', () => {
  const directory = new URL('../../examples/', import.meta.url);
  for (const name of readdirSync(directory).filter(name => name.endsWith('.json'))) {
    it(`${name} matches the supported synthesizer schema`, () => {
      const data = JSON.parse(readFileSync(new URL(name, directory), 'utf8'));
      expect(soundConfigSchema.safeParse(data).success).toBe(true);
      for (const layer of data.synthesis.layers) {
        if (layer.fm?.modulatesLayer !== undefined) {
          expect(data.synthesis.layers[layer.fm.modulatesLayer].type).toBe('fm');
        }
      }
    });
  }
});


describe('layer removal', () => {
  it('preserves FM routing when layer indices shift and clears a removed target', () => {
    const layers: Layer[] = [
      { type: 'noise', gain: 1 },
      { type: 'fm', gain: 1, fm: { ratio: 1, waveform: 'sine', modulationIndex: 0.5, feedback: 0 } },
      { type: 'fm', gain: 1, fm: { ratio: 2, waveform: 'sine', modulationIndex: 0.5, feedback: 0, modulatesLayer: 1 } },
    ];
    expect(removeSynthesisLayer(layers, 0)[1].fm?.modulatesLayer).toBe(0);
    expect(removeSynthesisLayer(layers, 1)[1].fm?.modulatesLayer).toBeUndefined();
    expect(layers[2].fm?.modulatesLayer).toBe(1);
  });
});
