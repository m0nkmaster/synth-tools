import { AUDIO, OPZ } from '../config';
import { transcodeAndConcat } from './ffmpeg';
import { injectDrumMetadata, parseAiff } from './aiff';
import { calculateSliceBoundaries } from '../utils/opz';
import type { DrumMetadata, Slice } from '../types';

export type BuildPackOptions = {
  maxDuration: number;
  metadata: DrumMetadata;
  format?: 'aiff' | 'aifc'; // Optional format parameter (defaults to aiff)
};

export async function buildDrumPack(
  slices: Slice[],
  options: BuildPackOptions
): Promise<Blob> {
  if (slices.length < 1 || slices.length > OPZ.MAX_SLICES) {
    throw new Error(`Pack must contain 1–${OPZ.MAX_SLICES} slices`);
  }
  if (slices.some(slice => slice.status !== 'ready')) throw new Error('All slices must be ready');
  if (!Number.isFinite(options.maxDuration) || options.maxDuration <= 0) {
    throw new Error('Invalid maximum duration');
  }
  const files = slices.map((s) => s.file);
  // frames are the actual frame counts of each input WAV file
  const { data, frames: sliceFrames } = await transcodeAndConcat(files, { 
    format: options.format 
  });

  // Validate output file structure
  const { numFrames } = parseAiff(data);
  if (sliceFrames.some(frames => frames <= 0) || numFrames !== sliceFrames.reduce((a, b) => a + b, 0)) {
    throw new Error('Invalid audio frame counts');
  }
  const limit = Math.min(options.maxDuration, OPZ.MAX_DURATION_SECONDS);
  if (numFrames > Math.floor(limit * AUDIO.SAMPLE_RATE)) {
    throw new Error(`Pack exceeds ${limit} seconds`);
  }

  // Calculate slice boundaries from frame counts
  // Uses TE format: exclusive end positions, no gaps
  const { start: startFrames, end: endFrames } = calculateSliceBoundaries(
    sliceFrames
  );

  const annotated = injectDrumMetadata(
    data,
    startFrames,
    endFrames,
    options.metadata,
    options.format
  );
  const buffer = annotated.buffer as ArrayBuffer;
  // Use the appropriate MIME type based on the format
  const mimeType = options.format === 'aifc' ? 'audio/x-aifc' : 'audio/aiff';
  return new Blob([buffer], { type: mimeType });
}
