/** Whether a file holds exactly what an already added one does, whatever either is called. */
export async function findDuplicate(file, added) {
  let bytes;
  for (const item of added) {
    if (item.size !== file.size) continue;
    bytes ??= new Uint8Array(await file.arrayBuffer());
    const other = item.bytes ?? new Uint8Array(await (item.original ?? item.file).arrayBuffer());
    if (bytes.every((byte, i) => byte === other[i])) return item;
  }
  return null;
}
