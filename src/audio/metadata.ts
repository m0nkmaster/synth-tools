export async function probeDuration(blob: Blob): Promise<number> {
  if (typeof AudioContext === 'undefined') return 0;
  const ctx = new AudioContext();

  try {
    const buffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
    return audioBuffer.duration || 0;
  } catch (err) {
    console.warn('Unable to decode audio duration', err);
    return 0;
  } finally {
    if (typeof ctx.close === 'function') {
      ctx.close().catch(() => {});
    }
  }
}
