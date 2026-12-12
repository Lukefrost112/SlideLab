import { Component } from 'react'
import type { ReactNode } from 'react'
import { describeError, problemLine } from '../core/problems.ts'

/**
 * What a slide that cannot be shown draws: its file and what is wrong, in plain text. `data-lab-error` carries the same
 * as one line, which is how `__lab.goto` knows (and tells inspect and export) that the slide did not render.
 */
export function ProblemPanel(props: { file: string; message: string }) {
  return (
    <div className="problem" role="alert" data-lab-error={problemLine(props.file, props.message)}>
      <h1>This slide cannot be shown</h1>
      <p className="problem-file">{props.file}</p>
      <pre className="problem-message">{props.message}</pre>
    </div>
  )
}

/** Catches what a slide throws while rendering, so that the rest of the deck keeps working. Starts over when `resetKey` changes (another step). */
export class SlideBoundary extends Component<{ file: string; resetKey: unknown; children: ReactNode }, { error: unknown; failed: boolean }> {
  state = { error: null as unknown, failed: false }

  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true }
  }

  componentDidUpdate(prev: { resetKey: unknown }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ error: null, failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <ProblemPanel file={this.props.file} message={describeError(this.state.error)} />
  }
}
