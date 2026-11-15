import { describe, expect, it } from 'vitest';
import { handleAIRequest } from './ai-handler';

describe('AI request validation', () => {
  it('rejects malformed requests before contacting a paid provider', async () => {
    for (const body of [null, {}, { provider: 'unknown', prompt: 'hello', systemPrompt: 'JSON' },
      { provider: 'openai', prompt: '', systemPrompt: 'JSON' },
      { provider: 'openai', prompt: 'x'.repeat(32_001), systemPrompt: 'JSON' }]) {
      await expect(handleAIRequest(body)).rejects.toMatchObject({ name: 'ZodError' });
    }
  });
});
