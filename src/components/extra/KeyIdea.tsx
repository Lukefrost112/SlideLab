import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { parseKey, pickSize, plainText } from './keyidea.ts'

export interface KeyIdeaProps {
  /** One sentence. Put the words that matter between stars: `Heat must be *carried away* faster than it is *made*.` At most 190 characters. */
  text: string
  /** Step at which the key words are set apart (accent colour and an underline). Before it the sentence is plain. Default: from the start. */
  keyAt?: string
  /** `left` (default) or `center`. */
  align?: 'left' | 'center'
  width?: number
  height?: number
}

/** One sentence at the biggest size that fits, with the words that matter set apart. */
export function KeyIdea(props: KeyIdeaProps) {
  const segs = parseKey(props.text)
  if (!segs.some((s) => s.key)) throw new Error('<KeyIdea> needs at least one key phrase between stars; for a plain sentence use Title')
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: KeyIdeaProps & { width: number; height: number }) {
  const segs = parseKey(props.text)
  const size = pickSize(plainText(props.text).length, props.width, props.height)
  const p = clamp01(useReached(props.keyAt, 0, 1, { duration: 0.7 }))
  return (
    <div className="sl-ki" style={{ width: props.width, height: props.height, textAlign: props.align ?? 'left' }}>
      <p className="sl-ki-text" style={{ fontSize: size }}>
        {segs.map((s, i) => s.key ? (
          <span key={i} className="sl-ki-key" style={{ color: `color-mix(in srgb, var(--color-accent) ${Math.round(p * 100)}%, var(--color-fg))`, backgroundSize: `100% ${0.07 * p}em` }}>{s.text}</span>
        ) : s.text)}
      </p>
    </div>
  )
}
