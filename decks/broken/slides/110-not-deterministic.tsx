import { useState } from 'react'
import { defineSlide } from 'slidelab'

function Random() {
  const [x] = useState(() => Math.random() * 600) // forbidden on purpose: the picture changes on every render
  return <p style={{ position: 'absolute', left: 200 + x, top: 400, margin: 0 }}>Somewhere different each time</p>
}

export default defineSlide({ title: 'not-deterministic', component: Random })
