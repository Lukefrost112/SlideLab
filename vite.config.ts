import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { labPlugin } from './lab/vite-plugin.ts'

// SLIDELAB_ONLY is set by `lab build <deck>` so the output holds only those decks.
const only = process.env.SLIDELAB_ONLY?.split(',').filter(Boolean)

export default defineConfig(({ mode }) => ({
  // The comment tools of the review copy name the component under the pointer.
  ...(mode === 'review' ? { build: { rolldownOptions: { output: { keepNames: true } } } } : {}),
  plugins: [labPlugin({ only, withPrivate: process.env.SLIDELAB_PRIVATE === '1' }), react()],
}))
