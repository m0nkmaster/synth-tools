import { withFFmpeg } from './ffmpeg';

export function convertToWav(file: Blob): Promise<Blob> {
  return withFFmpeg(async ffmpeg => {
    const input = 'input.audio';
    const output = 'output.wav';
    try {
      await ffmpeg.writeFile(input, new Uint8Array(await file.arrayBuffer()));
      const code = await ffmpeg.exec(['-i', input, '-map', '0:a:0', '-ar', '44100', '-ac', '1', '-y', output]);
      if (code !== 0) throw new Error('Unable to convert audio to WAV');
      const data = await ffmpeg.readFile(output);
      if (typeof data === 'string') throw new Error('Expected binary audio');
      return new Blob([new Uint8Array(data)], { type: 'audio/wav' });
    } finally {
      await ffmpeg.deleteFile(input).catch(() => {});
      await ffmpeg.deleteFile(output).catch(() => {});
    }
  });
}
