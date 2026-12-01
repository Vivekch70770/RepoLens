/** Formatting helpers. */
export function formatName(name: string): string {
  if (!name || name.length === 0) {
    return "";
  }
  return name.trim().toUpperCase();
}
