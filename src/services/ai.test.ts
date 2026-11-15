import { afterEach, describe, expect, it } from 'vitest';
import { generateBatchSoundConfigs, generateBatchSoundConfigsChunked, planDrumKit } from './ai';
import { DEFAULT_SOUND_CONFIG } from '../types/soundConfig';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const ideas = [
  { name: 'Kick', description: 'Deep kick', category: 'kick' as const },
  { name: 'Snare', description: 'Dry snare', category: 'snare' as const },
];
function respond(value: unknown) {
  globalThis.fetch = (async () => Response.json({ text: JSON.stringify(value) })) as typeof fetch;
}

describe('AI response boundaries', () => {
  it('rejects missing, extra, or null batch entries instead of shifting names', async () => {
    for (const configs of [[], [DEFAULT_SOUND_CONFIG], [null, DEFAULT_SOUND_CONFIG], Array(3).fill(DEFAULT_SOUND_CONFIG)]) {
      respond({ configs });
      await expect(generateBatchSoundConfigs(ideas, 'openai')).rejects.toThrow();
    }
  });
  it('validates batch configs and keeps names paired with their slots', async () => {
    respond({ configs: [DEFAULT_SOUND_CONFIG, DEFAULT_SOUND_CONFIG] });
    const result = await generateBatchSoundConfigs(ideas, 'anthropic');
    expect(result.map(config => config.metadata.name)).toEqual(['Kick', 'Snare']);
    expect(result.every(config => config.envelope.sustain === 0)).toBe(true);
  });
  it('reports failed chunks and still advances progress', async () => {
    respond({ configs: [] });
    const progress: number[] = [];
    const result = await generateBatchSoundConfigsChunked(ideas, 'gemini', count => progress.push(count));
    expect(result.configs).toEqual([null, null]);
    expect(result.errors[0].chunkIndex).toBe(0);
    expect(progress).toEqual([1]);
  });
  it('requires a complete kit plan with supported categories', async () => {
    respond({ kitName: 'Broken', sounds: ideas });
    await expect(planDrumKit('drums', 'openai')).rejects.toThrow();
    respond({ kitName: 'Kit', sounds: Array(24).fill(ideas[0]) });
    expect((await planDrumKit('drums', 'openai')).sounds).toHaveLength(24);
  });
});
