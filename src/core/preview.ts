import { createContext, useContext } from 'react'

/** True inside overview thumbnails, where heavy things (WebGL) should draw a placeholder. */
export const PreviewContext = createContext(false)

export function usePreview(): boolean {
  return useContext(PreviewContext)
}
