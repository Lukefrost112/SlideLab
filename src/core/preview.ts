import { createContext, useContext } from 'react'

/** True inside overview thumbnails, where heavy things (WebGL) should draw a placeholder. */
export const PreviewContext = createContext(false)

export function usePreview(): boolean {
  return useContext(PreviewContext)
}

/**
 * How much the shell scales the 1920x1080 stage on screen (1 in stills). The stage is scaled with a CSS transform, which layout
 * does not see: anything that measures its own size in layout pixels is right, anything that reads getBoundingClientRect is not.
 * A WebGL canvas uses this to give its drawing buffer the resolution the screen can actually show.
 */
export const StageScaleContext = createContext(1)

export function useStageScale(): number {
  return useContext(StageScaleContext)
}
