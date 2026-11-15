import { describe, it, expect } from 'vitest';
import { replaceSlotFile } from './usb';

describe('USB replacement', () => {
  it('keeps the old pack if writing or closing fails', async () => {
    for (const failure of ['write', 'close']) {
      const events: string[] = [];
      const writable = Object.fromEntries(['write', 'close', 'abort'].map(name => [name, async () => {
        events.push(name);
        if (name === failure) throw new Error('Disk full');
      }]));
      const slot = {
        getFileHandle: async () => ({ createWritable: async () => writable }),
        removeEntry: async () => { events.push('delete'); },
      } as unknown as FileSystemDirectoryHandle;
      await expect(replaceSlotFile(slot, new File([], 'new.aif'), 'old.aif')).rejects.toThrow('Disk full');
      expect(events).toContain('abort');
      expect(events).not.toContain('delete');
    }
  });
  it('deletes the old name only after the new file is committed', async () => {
    const events: string[] = [];
    const slot = {
      getFileHandle: async () => ({ createWritable: async () => ({
        write: async () => { events.push('write'); }, close: async () => { events.push('close'); },
      }) }),
      removeEntry: async () => { events.push('delete'); },
    } as unknown as FileSystemDirectoryHandle;
    await replaceSlotFile(slot, new File([], 'new.aif'), 'old.aif');
    expect(events).toEqual(['write', 'close', 'delete']);
    events.length = 0;
    await replaceSlotFile(slot, new File([], 'same.aif'), 'same.aif');
    expect(events).toEqual(['write', 'close']);
  });
});
