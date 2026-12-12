import katex from 'katex'

/** LaTeX maths, rendered by KaTeX. The probe treats it as one "math" element. */
export function Tex(props: { tex: string; display?: boolean }) {
  const html = katex.renderToString(props.tex, { displayMode: props.display ?? false, throwOnError: false })
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}
