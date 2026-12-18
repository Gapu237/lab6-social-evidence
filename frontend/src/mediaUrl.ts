export function resolveMediaUrl(value: string, origin: string): string {
  try { return new URL(value, origin).toString(); }
  catch { return ''; }
}
