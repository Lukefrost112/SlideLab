import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { labPlugin } from './lab/vite-plugin.ts'

// SLIDELAB_ONLY is set by `lab build <deck>` so the output holds only those decks.
const only = process.env.SLIDELAB_ONLY?.split(',').filter(Boolean)

export default defineConfig({
  plugins: [labPlugin({ only }), react()],
})
