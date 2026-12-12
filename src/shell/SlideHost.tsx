import { createElement } from 'react'
import { PreviewContext } from '../core/preview.ts'
import { StepProvider } from '../core/steps.ts'
import type { Slide } from '../core/types.ts'
import { ProblemPanel, SlideBoundary } from './Problem.tsx'

/** Mounts one slide at one step. The probe finds it through data-lab-slide; thumbnails omit that. */
export function SlideHost(props: { slide: Slide; stepIndex: number; epoch: number; preview?: boolean }) {
  const { slide, stepIndex } = props
  const marks = props.preview
    ? {}
    : { 'data-lab-slide': '', 'data-epoch': props.epoch, 'data-slide': slide.id, 'data-step': slide.steps[stepIndex]!.id }
  return (
    <PreviewContext.Provider value={props.preview === true}>
      <StepProvider steps={slide.steps} index={stepIndex}>
        <div className="slide" data-tone={slide.master ? slide.master.tone : undefined} {...marks}>
          {slide.error ? (
            <ProblemPanel file={slide.file} message={slide.error} />
          ) : (
            <SlideBoundary file={slide.file} resetKey={stepIndex}>
              {createElement(slide.component)}
            </SlideBoundary>
          )}
        </div>
      </StepProvider>
    </PreviewContext.Provider>
  )
}
