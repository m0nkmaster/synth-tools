import { describe, it, expect } from 'vitest';
import { parseAiff, injectDrumMetadata } from './aiff';
import { makeAiff } from '../test/aiff';
import { createDefaultMetadata } from '../utils/metadata';

describe('AIFF parsing and metadata', () => {
  it('reads the explicit integer bit of an extended sample rate', () => {
    const parsed = parseAiff(makeAiff());
    expect(parsed.sampleRate).toBe(44100);
    expect(parsed.numFrames).toBe(4);
    expect(parsed.chunks.map(c => c.id)).toEqual(['COMM', 'SSND']);
  });

  it('supports views into larger buffers', () => {
    const bytes = makeAiff();
    const padded = new Uint8Array(bytes.length + 10);
    padded.set(bytes, 5);
    expect(parseAiff(padded.subarray(5, 5 + bytes.length)).sampleRate).toBe(44100);
  });

  it('rejects truncated headers, FORM sizes, and signed-size overflow', () => {
    expect(() => parseAiff(new Uint8Array(4))).toThrow('header');
    const bytes = makeAiff();
    expect(() => parseAiff(bytes.slice(0, -1))).toThrow('FORM size');
    new DataView(bytes.buffer).setUint32(16, 0xfffffff8);
    expect(() => parseAiff(bytes)).toThrow('Truncated');
  });

  it('rejects undersized COMM chunks', () => {
    const bytes = makeAiff();
    new DataView(bytes.buffer).setUint32(16, 0);
    expect(() => parseAiff(bytes)).toThrow();
  });

  it('replaces only op-1 metadata and preserves audio and playmodes', () => {
    const metadata = createDefaultMetadata();
    metadata.playmode[0] = 4096;
    const original = makeAiff();
    const first = injectDrumMetadata(original, [0], [4], metadata, 'aifc');
    const second = injectDrumMetadata(first, [0], [4], { ...metadata, name: 'Updated' }, 'aifc');
    const parsed = parseAiff(second);
    expect(parsed.formSize).toBe(second.length - 8);
    expect(parsed.chunks.filter(c => c.id === 'APPL')).toHaveLength(1);
    const appl = parsed.chunks.find(c => c.id === 'APPL')!;
    const json = JSON.parse(new TextDecoder().decode(second.subarray(appl.offset + 12, appl.offset + 8 + appl.size)).replace(/\0.*$/, ''));
    expect(json.name).toBe('Updated');
    expect(json.playmode[0]).toBe(4096);
    const sound = parsed.chunks.find(c => c.id === 'SSND')!;
    expect(second.slice(sound.offset)).toEqual(original.slice(38));
  });
});
