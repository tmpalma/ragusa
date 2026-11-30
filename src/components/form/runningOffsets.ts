/** Start index of each group when groups of the given sizes are laid out back to back. */
export function runningOffsets(counts: readonly number[]): number[] {
  const offsets: number[] = [];
  let total = 0;
  for (const count of counts) {
    offsets.push(total);
    total += count;
  }
  return offsets;
}
