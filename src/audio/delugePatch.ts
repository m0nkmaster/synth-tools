export interface DelugeOscillator {
  type: string;
  transpose: number;
  cents: number;
  sampleBacked: boolean;
}

export interface DelugeEnvelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export interface DelugeLfo {
  type: string;
  syncLevel?: number;
}

export interface DelugeUnison {
  num: number;
  detune: number;
  spread: number;
}

export interface DelugePatchCable {
  source: string;
  destination: string;
  amount: number;
}

export interface DelugePatch {
  mode: string;
  modFXType: string;
  name?: string;
  transpose: number;
  osc1?: DelugeOscillator;
  osc2?: DelugeOscillator;
  modulator1?: { transpose: number; cents: number };
  modulator2?: { transpose: number; cents: number; toModulator1: boolean };
  lfo1?: DelugeLfo;
  unison?: DelugeUnison;
  params: Record<string, number>;
  envelope1?: DelugeEnvelope;
  envelope2?: DelugeEnvelope;
  patchCables: DelugePatchCable[];
  arpeggiatorMode?: string;
}

export function decodeFixedPointHex(value: string): number {
  const trimmed = value.trim();
  if (!/^0x[0-9a-f]+$/i.test(trimmed)) {
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const unsigned = Number.parseInt(trimmed.slice(2), 16) >>> 0;
  const signed = unsigned > 0x7fffffff ? unsigned - 0x100000000 : unsigned;
  return Math.max(-1, Math.min(1, signed / 0x7fffffff));
}

export function parseDelugePatchXml(xml: string): DelugePatch {
  const Parser = globalThis.DOMParser ?? globalThis.window?.DOMParser;
  if (!Parser) {
    throw new Error('DOMParser is not available');
  }
  const document = new Parser().parseFromString(xml, 'application/xml');
  if (document.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Invalid Deluge XML');
  }

  const root = document.documentElement;
  if (!root || root.tagName !== 'sound') {
    throw new Error('Deluge patch must have a <sound> root');
  }

  const defaultParams = child(root, 'defaultParams');
  const envelope1 = defaultParams ? parseEnvelope(child(defaultParams, 'envelope1')) : undefined;
  const envelope2 = defaultParams ? parseEnvelope(child(defaultParams, 'envelope2')) : undefined;

  return {
    mode: readString(root, 'mode', 'subtractive'),
    modFXType: readString(root, 'modFXType', 'none'),
    name: readString(root, 'name') || undefined,
    transpose: readNumber(root, 'transpose', 0),
    osc1: parseOscillator(child(root, 'osc1')),
    osc2: parseOscillator(child(root, 'osc2')),
    modulator1: parseModulator(child(root, 'modulator1')),
    modulator2: parseModulator(child(root, 'modulator2')),
    lfo1: parseLfo(child(root, 'lfo1')),
    unison: parseUnison(child(root, 'unison')),
    params: defaultParams ? parseParams(defaultParams) : {},
    envelope1,
    envelope2,
    patchCables: defaultParams ? parsePatchCables(defaultParams) : [],
    arpeggiatorMode: readString(child(root, 'arpeggiator'), 'mode') || readString(child(root, 'arpeggiator'), 'arpMode') || undefined,
  };
}

function parseOscillator(element?: Element): DelugeOscillator | undefined {
  if (!element) return undefined;
  const type = readString(element, 'type', 'sine');
  return {
    type,
    transpose: readNumber(element, 'transpose', 0),
    cents: readNumber(element, 'cents', 0),
    sampleBacked: type === 'sample' || child(element, 'sampleRanges') !== undefined,
  };
}

function parseModulator(element?: Element): { transpose: number; cents: number; toModulator1: boolean } | undefined {
  if (!element) return undefined;
  return {
    transpose: readNumber(element, 'transpose', 0),
    cents: readNumber(element, 'cents', 0),
    toModulator1: readNumber(element, 'toModulator1', 0) === 1,
  };
}

function parseLfo(element?: Element): DelugeLfo | undefined {
  if (!element) return undefined;
  return {
    type: readString(element, 'type', 'triangle'),
    syncLevel: readOptionalNumber(element, 'syncLevel'),
  };
}

function parseUnison(element?: Element): DelugeUnison | undefined {
  if (!element) return undefined;
  return {
    num: readNumber(element, 'num', 1),
    detune: readNumber(element, 'detune', 0),
    spread: readNumber(element, 'spread', 0),
  };
}

function parseEnvelope(element?: Element): DelugeEnvelope | undefined {
  if (!element) return undefined;
  return {
    attack: readFixedParam(element, 'attack', -1),
    decay: readFixedParam(element, 'decay', -1),
    sustain: readFixedParam(element, 'sustain', -1),
    release: readFixedParam(element, 'release', -1),
  };
}

function parseParams(defaultParams: Element): Record<string, number> {
  const params: Record<string, number> = {};
  for (const attribute of Array.from(defaultParams.attributes)) {
    params[attribute.name] = decodeFixedPointHex(attribute.value);
  }

  for (const element of Array.from(defaultParams.children)) {
    if (element.children.length === 0) {
      params[element.tagName] = decodeFixedPointHex(element.textContent ?? '0');
    }
  }

  return params;
}

function parsePatchCables(defaultParams: Element): DelugePatchCable[] {
  const container = child(defaultParams, 'patchCables');
  if (!container) return [];

  return Array.from(container.children)
    .filter(element => element.tagName === 'patchCable')
    .map(element => ({
      source: readString(element, 'source', ''),
      destination: readString(element, 'destination', ''),
      amount: readFixedParam(element, 'amount', 0),
    }))
    .filter(cable => cable.source !== '' && cable.destination !== '');
}

function readFixedParam(element: Element, key: string, fallback: number): number {
  const value = readString(element, key);
  return value ? decodeFixedPointHex(value) : fallback;
}

function readOptionalNumber(element: Element | undefined, key: string): number | undefined {
  if (!element) return undefined;
  const value = readString(element, key);
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readNumber(element: Element | undefined, key: string, fallback: number): number {
  return readOptionalNumber(element, key) ?? fallback;
}

function readString(element: Element | undefined, key: string, fallback = ''): string {
  if (!element) return fallback;
  const attribute = element.getAttribute(key);
  if (attribute !== null) return attribute;
  const childElement = child(element, key);
  return childElement?.textContent?.trim() || fallback;
}

function child(element: Element | undefined, tagName: string): Element | undefined {
  if (!element) return undefined;
  return Array.from(element.children).find(candidate => candidate.tagName === tagName);
}
