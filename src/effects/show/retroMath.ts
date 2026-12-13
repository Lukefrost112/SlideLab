/** Where the bright tracking band of a tape is (0 top, 1 bottom) at lab time `t`: it creeps down and starts again, never quite regular. */
export function vhsBand(t: number): number {
  const p = (t * 0.11 + 0.08 * Math.sin(t * 1.7)) % 1
  return (p + 1) % 1
}
