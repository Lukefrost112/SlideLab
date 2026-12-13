/** The slides the arrow keys walk through from here: the talk without its hidden slides; from a hidden slide, the hidden ones. */
export function runningOrder<T extends { id: string; hidden?: boolean }>(slides: T[], from: string): T[] {
  const hidden = slides.find((s) => s.id === from)?.hidden === true
  return slides.filter((s) => (s.hidden === true) === hidden)
}
