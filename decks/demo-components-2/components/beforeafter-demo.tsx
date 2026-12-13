import { BeforeAfter, Frame } from 'slidelab'
import { Caption, hottest, PackGrid, T_MIN, T_STEP } from './PackGrid.tsx'
import { Sample } from './Sample.tsx'

export function BeforeAfterDemo() {
  return (
    <Frame title="Same pack, same load">
      <BeforeAfter
        labels={['Air only', 'With cold plate']}
        split={{ start: 0.5, left: 0.92, right: 0.08 }}
        title="Temperature of each cell in a pack from above, without and with a cold plate"
        captions={[<Caption key="a" value={hottest(16, 2)} text="hottest, air only" />, <Caption key="b" value={hottest(4, 1)} text="hottest, cold plate" />]}
        before={<PackGrid peak={16} spread={2} />}
        after={<PackGrid peak={4} spread={1} />}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 'var(--text-label)', color: 'var(--color-muted)' }}>
        <span className="sl-num">{T_MIN} °C</span>
        <span style={{ display: 'flex' }}>{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ width: 56, height: 22, background: `var(--seq-${i + 1})` }} />)}</span>
        <span className="sl-num">{Math.round(T_MIN + 7 * T_STEP)} °C</span>
        <span style={{ marginLeft: 'auto' }}><Sample>invented temperatures</Sample></span>
      </div>
    </Frame>
  )
}
