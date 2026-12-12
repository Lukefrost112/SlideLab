// The public API. Decks import from 'slidelab' (an alias for this file), wherever the deck folder lives.

export { defineDeck, defineSlide } from './core/define.ts'
export { useStep, useStepValue, useMotion, Reveal } from './core/steps.ts'
export type { MotionRef, MotionOptions, StepInfo, RevealProps } from './core/steps.ts'
export { useClock } from './core/clock.ts'
export { random } from './core/random.ts'
export { trackAsset } from './core/assets.ts'
export type { DeckDef, SlideDef, StepDef, PdfPages } from './core/types.ts'
export { Frame } from './components/Frame.tsx'
export { Tex } from './components/Tex.tsx'
export { Scene } from './three/Scene.tsx'
