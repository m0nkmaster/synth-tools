/** Commit the replacement before removing the previous pack. */
export async function replaceSlotFile(
  slot: FileSystemDirectoryHandle,
  file: File,
  previousName?: string,
): Promise<void> {
  const handle = await slot.getFileHandle(file.name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(file);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
  if (previousName && previousName !== file.name) await slot.removeEntry(previousName);
}
