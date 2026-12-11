/**
 * Which section is being read: the index of the last heading whose top has passed `line`
 * (pixels from the top of the viewport), or -1 while the reader is still above the first one.
 * `tops` are the headings' viewport tops, in document order.
 */
export function currentHeading(tops: readonly number[], line: number): number {
  let current = -1;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i] > line) break;
    current = i;
  }
  return current;
}
