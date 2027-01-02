/** A literal, case-insensitive exact match; user text must not become a regex operator. */
export function exactTitlePattern(value: unknown): RegExp | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  return new RegExp("^" + value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i");
}
