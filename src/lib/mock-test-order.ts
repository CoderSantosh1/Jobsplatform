/** Order numbered mock tests by number (not creation time); unnumbered tests follow. */
export function sortMockTests<T extends { title: string }>(rows: T[]): T[] {
  const number = (title: string) => {
    const match = title.match(/\b(?:mock\s+test|practice\s+test|test)\s*(?:no\.?\s*|#\s*)?(\d+)\b/i);
    return match ? Number(match[1]) : Infinity;
  };
  return [...rows].sort((a, b) => {
    const left = number(a.title);
    const right = number(b.title);
    return left === right ? 0 : left < right ? -1 : 1;
  });
}
