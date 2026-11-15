import { describe, it, expect } from 'vitest';
import { buildDrumPack } from './pack';
import { createDefaultMetadata } from '../utils/metadata';
import type { Slice } from '../types';

describe('pack input validation', () => {
  const options = { maxDuration: 11.8, metadata: createDefaultMetadata() };
  const slice: Slice = { id: '1', name: 'test', file: new File([], 'test.wav'), duration: 1, status: 'ready' };
  it('rejects empty and oversized kits before loading FFmpeg', async () => {
    await expect(buildDrumPack([], options)).rejects.toThrow('1–24');
    await expect(buildDrumPack(Array(25).fill(slice), options)).rejects.toThrow('1–24');
  });
  it('rejects failed slices and invalid duration limits', async () => {
    await expect(buildDrumPack([{ ...slice, status: 'error' }], options)).rejects.toThrow('ready');
    await expect(buildDrumPack([slice], { ...options, maxDuration: NaN })).rejects.toThrow('duration');
  });
});
