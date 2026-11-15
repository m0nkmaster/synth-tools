import { FFmpeg } from '@ffmpeg/ffmpeg';
import { parseAiff } from './aiff';

let ffmpegInstance: FFmpeg | null = null;
let queue = Promise.resolve();

/** FFmpeg has a shared filesystem and command state; run whole jobs in order. */
export function withFFmpeg<T>(job: (ffmpeg: FFmpeg) => Promise<T>): Promise<T> {
  const result = queue.then(async () => {
    const ffmpeg = ffmpegInstance ??= new FFmpeg();
    if (!ffmpeg.loaded) await ffmpeg.load();
    return job(ffmpeg);
  });
  queue = result.then(() => {}, () => {});
  return result;
}

/** Transcode to mono 16-bit/44.1kHz and return exact slice frame counts. */
export function transcodeAndConcat(
  files: File[],
  options?: { format?: 'aiff' | 'aifc' }
): Promise<{ data: Uint8Array; frames: number[] }> {
  return withFFmpeg(async ffmpeg => {
    const frames: number[] = [];
    const paths = ['output.aif'];
    try {
      for (let i = 0; i < files.length; i++) {
        const input = `input_${i}`;
        const output = `slice_${i}.aif`;
        paths.push(input, output);
        await ffmpeg.writeFile(input, new Uint8Array(await files[i].arrayBuffer()));
        const code = await ffmpeg.exec([
          '-i', input, '-map', '0:a:0', '-f', 'aiff', '-acodec', 'pcm_s16be',
          '-ar', '44100', '-ac', '1', '-y', output,
        ]);
        if (code !== 0) throw new Error(`Unable to convert ${files[i].name}`);
        const data = await ffmpeg.readFile(output);
        if (typeof data === 'string') throw new Error('Expected binary audio');
        frames.push(parseAiff(data).numFrames);
      }
      const inputs = files.flatMap((_, i) => ['-i', `slice_${i}.aif`]);
      const filter = files.map((_, i) => `[${i}:a:0]`).join('') + `concat=n=${files.length}:v=0:a=1[out]`;
      // FFmpeg writes AIFC/sowt natively for little-endian PCM.
      const code = await ffmpeg.exec([
        ...inputs, '-filter_complex', filter, '-map', '[out]', '-f', 'aiff',
        '-acodec', options?.format === 'aifc' ? 'pcm_s16le' : 'pcm_s16be',
        '-ar', '44100', '-ac', '1', '-y', 'output.aif',
      ]);
      if (code !== 0) throw new Error('Unable to concatenate audio');
      const data = await ffmpeg.readFile('output.aif');
      if (typeof data === 'string') throw new Error('Expected binary audio');
      return { data, frames };
    } finally {
      for (const path of paths) await ffmpeg.deleteFile(path).catch(() => {});
    }
  });
}
