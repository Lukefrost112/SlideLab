import { defineSlide } from 'slidelab'
import { LIST, numberOf, TOPICS } from '../components/list.ts'

export default defineSlide({
  title: 'Pick a number',
  master: false,
  notes: 'Click a line to open that slide. Press o for pictures of all slides.',
  component: () => (
    <div className="tour-contents">
      <h1>Pick a number</h1>
      <div className="tour-columns">
        {TOPICS.map((topic) => (
          <section key={topic}>
            <h2>{topic}</h2>
            {LIST.filter((x) => x.topic === topic).map((x) => (
              <a key={x.id} href={`#/tour/${x.id}`} onClick={(e) => e.stopPropagation()}>
                <b className="sl-num">{numberOf(x.id)}</b> {x.name}
              </a>
            ))}
          </section>
        ))}
      </div>
    </div>
  ),
})
