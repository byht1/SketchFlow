let counter = 0;

/** Short unique id, e.g. `n-lq3x9k-1a`. Unique within a session; random part avoids clashes across sessions. */
export function createId(prefix: string): string {
  counter += 1;
  const random = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0');
  return `${prefix}-${Date.now().toString(36)}${random}-${counter.toString(36)}`;
}
