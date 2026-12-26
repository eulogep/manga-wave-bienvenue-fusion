/** Public name for shared pages: steady for one member, and never derived from their e-mail. */
export function readerAlias(userId: string): string {
  let hash = 0;
  for (const char of userId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return `Lecteur ${1000 + (hash % 9000)}`;
}
