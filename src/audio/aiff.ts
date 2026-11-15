import type { DrumMetadata } from '../types';
import { padArray } from '../utils/array';
import { encodePositions } from '../utils/opz';
import { MAX_SLICES, OPZ_DEFAULTS } from '../constants';

type ChunkInfo = {
  id: string;
  offset: number;
  size: number;
};

export type AiffParseResult = {
  chunks: ChunkInfo[];
  numFrames: number;
  formSize: number;
  sampleRate?: number;
};

function readString(buf: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...buf.slice(offset, offset + length));
}

function writeUInt32BE(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

export function parseAiff(buf: Uint8Array): AiffParseResult {
  const type = readString(buf, 8, 4);
  if (buf.length < 12 || readString(buf, 0, 4) !== 'FORM' || (type !== 'AIFF' && type !== 'AIFC')) {
    throw new Error('Invalid AIFF/AIFC header');
  }

  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const formSize = view.getUint32(4);
  const end = formSize + 8;
  if (formSize < 4 || end > buf.length) throw new Error('Invalid AIFF FORM size');

  const chunks: ChunkInfo[] = [];
  let pos = 12;
  while (pos < end) {
    if (pos + 8 > end) throw new Error('Truncated AIFF chunk header');
    const id = readString(buf, pos, 4);
    const size = view.getUint32(pos + 4);
    const next = pos + 8 + size + (size % 2);
    if (next > end) throw new Error(`Truncated AIFF ${id} chunk`);
    chunks.push({ id, offset: pos, size });
    pos = next;
  }

  const comm = chunks.find(c => c.id === 'COMM');
  if (!comm) throw new Error('Missing COMM chunk');
  if (comm.size < 18) throw new Error('Invalid COMM chunk size');
  const numFrames = view.getUint32(comm.offset + 10);
  const rateOffset = comm.offset + 16;
  const exponent = view.getUint16(rateOffset);
  // Extended precision stores the integer bit explicitly, unlike float64.
  const mantissa = view.getUint32(rateOffset + 2) * 2 ** 32 + view.getUint32(rateOffset + 6);
  const sampleRate = (exponent & 0x8000 ? -1 : 1) * (mantissa / 2 ** 63) *
    2 ** ((exponent & 0x7fff || 1) - 16383);

  return { chunks, numFrames, formSize, sampleRate };
}

function buildDrumMetadataChunk(
  startFrames: number[],
  endFrames: number[],
  metadata: DrumMetadata,
  format?: 'aiff' | 'aifc'
): Uint8Array {
  const start = padArray(startFrames, MAX_SLICES, 0);
  const end = padArray(endFrames, MAX_SLICES, 0);
  const positionsStart = encodePositions(start);
  const positionsEnd = encodePositions(end);

  const drumVersion = format === 'aifc' ? 2 : metadata.drumVersion;
  
  // Field order must match TE official format exactly:
  // drum_version, type, name, start, end, octave, pitch, playmode, reverse, volume, dyna_env, fx_*, lfo_*
  const payloadObj: Record<string, unknown> = {
    drum_version: drumVersion,
    type: 'drum',
    name: metadata.name || 'synth-tools', // TE utility requires non-empty name
    start: positionsStart,
    end: positionsEnd,
    octave: metadata.octave,
    pitch: padArray(metadata.pitch ?? [], MAX_SLICES, OPZ_DEFAULTS.PITCH),
    playmode: padArray(metadata.playmode ?? [], MAX_SLICES, OPZ_DEFAULTS.PLAYMODE),
    reverse: padArray(metadata.reverse ?? [], MAX_SLICES, OPZ_DEFAULTS.REVERSE),
    volume: padArray(metadata.volume ?? [], MAX_SLICES, OPZ_DEFAULTS.VOLUME),
    dyna_env: [0, 8192, 0, 8192, 0, 0, 0, 0],
    fx_active: false,
    fx_type: 'delay',
    fx_params: new Array(8).fill(8000),
    lfo_active: false,
    lfo_type: 'tremolo',
    lfo_params: [16000, 16000, 16000, 16000, 0, 0, 0, 0]
  };

  if (format !== 'aifc' && metadata.drumVersion >= 3) {
    payloadObj.dyna_env = [0, 8192, 0, 0, 0, 0, 0, 0];
    payloadObj.editable = true;
    payloadObj.lfo_params = [0, 0, 0, 0, 0, 0, 0, 0];
  }

  const jsonStr = JSON.stringify(payloadObj);
  const jsonBytes = new TextEncoder().encode(jsonStr);
  
  // TE format: 'op-1' + JSON + null terminator + padding to even size
  // The chunk size must be even for TE utility compatibility
  const baseSize = 4 + jsonBytes.length + 1; // op-1 + json + null
  const paddedSize = baseSize % 2 === 0 ? baseSize : baseSize + 1;
  
  const payload = new Uint8Array(paddedSize);
  payload.set([0x6f, 0x70, 0x2d, 0x31], 0); // 'op-1'
  payload.set(jsonBytes, 4);
  payload[4 + jsonBytes.length] = 0; // null terminator
  // Remaining bytes are already 0 (padding)

  const chunk = new Uint8Array(8 + paddedSize);
  chunk.set([0x41, 0x50, 0x50, 0x4c], 0); // 'APPL'
  writeUInt32BE(chunk, 4, paddedSize);
  chunk.set(payload, 8);

  return chunk;
}

export function injectDrumMetadata(
  aiff: Uint8Array,
  startFrames: number[],
  endFrames: number[],
  metadata: DrumMetadata,
  format?: 'aiff' | 'aifc'
): Uint8Array {
  const { chunks } = parseAiff(aiff);
  const metadataChunk = buildDrumMetadataChunk(startFrames, endFrames, metadata, format);
  // Replace our metadata, preserving unrelated application chunks.
  const parts: Uint8Array[] = chunks
    .filter(c => c.id !== 'APPL' || readString(aiff, c.offset + 8, 4) !== 'op-1')
    .map(c => aiff.slice(c.offset, c.offset + 8 + c.size + (c.size % 2)));
  const soundIndex = parts.findIndex(part => readString(part, 0, 4) === 'SSND');
  parts.splice(soundIndex < 0 ? parts.length : soundIndex, 0, metadataChunk);
  const result = new Uint8Array(12 + parts.reduce((size, part) => size + part.length, 0));
  result.set(aiff.subarray(0, 12));
  let offset = 12;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  writeUInt32BE(result, 4, result.length - 8);
  return result;
}
