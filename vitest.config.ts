import { defineConfig } from 'vitest/config'

export default defineConfig({
  // ?mode=still makes the shared clock manual, as it is for inspect and export.
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'jsdom', environmentOptions: { jsdom: { url: 'http://localhost/?mode=still' } } },
})
