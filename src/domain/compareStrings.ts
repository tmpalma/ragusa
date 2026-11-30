/** Plain code-unit order, same as `Array.prototype.sort()` with no comparator. */
export function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
