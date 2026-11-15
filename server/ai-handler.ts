/**
 * AI request handler - proxies requests to OpenAI, Gemini, and Anthropic
 */

import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import Anthropic from '@anthropic-ai/sdk';

const requestSchema = z.object({
  provider: z.enum(['openai', 'gemini', 'anthropic']),
  action: z.enum(['generate', 'batch', 'plan']).default('generate'),
  prompt: z.string().trim().min(1).max(32_000),
  systemPrompt: z.string().trim().min(1).max(64_000),
  jsonSchema: z.record(z.string(), z.unknown()).optional(),
});

export interface AIResponse {
  text: string;
}

function getOpenAIKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY not set');
  return key;
}

function getGeminiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY not set');
  return key;
}

function getOpenAIModel(): string {
  return process.env.OPENAI_MODEL || 'gpt-4.1-mini';
}

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
}

function getAnthropicKey(): string {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY not set');
  return key;
}

function getAnthropicModel(): string {
  return process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
}

async function callOpenAI(
  prompt: string,
  systemPrompt: string
): Promise<string> {
  const apiKey = getOpenAIKey();

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    signal: AbortSignal.timeout(80_000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: getOpenAIModel(),
      instructions: systemPrompt,
      max_output_tokens: 8192,
      input: prompt,
      text: {
        format: { type: 'json_object' },
      },
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      `OpenAI: ${(errorData as { error?: { message?: string } }).error?.message || response.statusText}`
    );
  }

  const data = await response.json();

  type OutputItem = {
    type: string;
    content?: { type: string; text?: string }[];
  };
  const outputText = (data as { output?: OutputItem[] }).output
    ?.find((item: OutputItem) => item.type === 'message')
    ?.content?.find(
      (c: { type: string; text?: string }) => c.type === 'output_text'
    )?.text;

  if (!outputText) {
    throw new Error('OpenAI: No text generated');
  }

  return outputText;
}

async function callGemini(
  prompt: string,
  systemPrompt: string,
  jsonSchema?: Record<string, unknown>
): Promise<string> {
  const apiKey = getGeminiKey();
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 80_000 } });

  const config: {
    systemInstruction: string;
    maxOutputTokens: number;
    responseMimeType: string;
    responseJsonSchema?: Record<string, unknown>;
  } = {
    systemInstruction: systemPrompt,
    maxOutputTokens: 8192,
    responseMimeType: 'application/json',
  };

  if (jsonSchema) {
    config.responseJsonSchema = jsonSchema;
  }

  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: prompt,
    config,
  });

  const text = response.text;

  if (!text) {
    throw new Error('Gemini: No text generated');
  }

  return text;
}

async function callAnthropic(
  prompt: string,
  systemPrompt: string
): Promise<string> {
  const client = new Anthropic({ apiKey: getAnthropicKey() });

  const message = await client.messages.create(
    {
      model: getAnthropicModel(),
      max_tokens: 8192,
      system: systemPrompt,
      messages: [{ role: 'user', content: `${prompt}\n\nReturn raw JSON only, no markdown.` }],
    },
    { timeout: 80_000 }
  );

  const textBlock = message.content.find((block) => block.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('Anthropic: No text generated');
  }

  return textBlock.text;
}

export async function handleAIRequest(body: unknown): Promise<AIResponse> {
  const { provider, prompt, systemPrompt, jsonSchema } = requestSchema.parse(body);

  let text: string;

  if (provider === 'openai') {
    text = await callOpenAI(prompt, systemPrompt);
  } else if (provider === 'anthropic') {
    text = await callAnthropic(prompt, systemPrompt);
  } else {
    text = await callGemini(prompt, systemPrompt, jsonSchema);
  }

  return { text };
}

