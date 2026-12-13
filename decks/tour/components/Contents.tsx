import { LIST, numberOf } from './list.ts'

/** A page of topics; each line opens its slide. */
export function Contents(p: { title: string; topics: string[] }) {
  return (
    <div className="tour-contents">
      <h1>{p.title}</h1>
      <div className="tour-columns" data-few={p.topics.length < 4 ? "" : undefined}>
        {p.topics.map((topic) => (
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
  )
}
