/** Minimal mono PCM AIFF with real sample data and a 44.1kHz extended rate. */
export function makeAiff(frames = 4): Uint8Array {
  const data = new Uint8Array(54 + frames * 2);
  const view = new DataView(data.buffer);
  data.set(new TextEncoder().encode('FORM'), 0);
  view.setUint32(4, data.length - 8);
  data.set(new TextEncoder().encode('AIFFCOMM'), 8);
  view.setUint32(16, 18);
  view.setUint16(20, 1);
  view.setUint32(22, frames);
  view.setUint16(26, 16);
  view.setUint16(28, 0x400e);
  view.setUint32(30, 0xac440000);
  data.set(new TextEncoder().encode('SSND'), 38);
  view.setUint32(42, 8 + frames * 2);
  return data;
}
