// The public API. Decks import from 'slidelab' (an alias for this file), wherever the deck folder lives.

export { defineDeck, defineSlide } from './core/define.ts'
export { useStep, useStepValue, useMotion, Reveal } from './core/steps.ts'
export type { MotionRef, MotionOptions, StepInfo, RevealProps } from './core/steps.ts'
export { useClock } from './core/clock.ts'
export { random } from './core/random.ts'
export { trackAsset } from './core/assets.ts'
export type { DeckDef, SlideDef, StepDef, PdfPages } from './core/types.ts'
export * from './components/index.ts'
export * from './effects/index.ts'
export * from './three/index.ts'
export * from './live/index.ts'
export * from './cycles/index.ts'
