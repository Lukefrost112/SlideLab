import { createElement } from 'react'
import { PreviewContext } from '../core/preview.ts'
import { StillsContext } from '../core/stills.ts'
import { StepProvider } from '../core/steps.ts'
import type { Slide } from '../core/types.ts'
import { ProblemPanel, SlideBoundary } from './Problem.tsx'

/**
 * Mounts one slide at one step. The probe finds it through data-lab-slide, which only the slide on show may carry:
 * not thumbnails (`preview`), and not a slide on its way out of a transition (`leaving`).
 */
export function SlideHost(props: { slide: Slide; stepIndex: number; epoch: number; preview?: boolean; leaving?: boolean }) {
  const { slide, stepIndex } = props
  const marks = props.preview
    ? {}
    : props.leaving
      ? { 'data-leaving': slide.id }
      : { 'data-lab-slide': '', 'data-epoch': props.epoch, 'data-slide': slide.id, 'data-step': slide.steps[stepIndex]!.id }
  return (
    <PreviewContext.Provider value={props.preview === true}>
      <StepProvider steps={slide.steps} index={stepIndex}>
        <StillsContext.Provider value={slide.stills ?? null}>
          <div className="slide" data-tone={slide.master ? slide.master.tone : undefined} {...marks}>
            {slide.error ? (
              <ProblemPanel file={slide.file} message={slide.error} />
            ) : (
              <SlideBoundary file={slide.file} resetKey={stepIndex}>
                {createElement(slide.component)}
              </SlideBoundary>
            )}
          </div>
        </StillsContext.Provider>
      </StepProvider>
    </PreviewContext.Provider>
  )
}
