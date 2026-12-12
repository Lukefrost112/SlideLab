import { useEffect } from 'react'
import { defineSlide } from 'slidelab'

function Shouts() {
  useEffect(() => console.error('deliberate error from the slide'), [])
  return <p style={{ position: 'absolute', left: 200, top: 400, margin: 0 }}>This slide logs an error</p>
}

export default defineSlide({ title: 'console-error', component: Shouts })
