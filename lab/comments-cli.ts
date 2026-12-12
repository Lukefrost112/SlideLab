import { flag } from './args.ts'
import type { Args } from './args.ts'
import { addReply, findComment, findDeckEntry, listComments } from './comments.ts'
import { formatComment, formatList, whatChanged } from './comments-format.ts'
import type { Seen } from './comments-format.ts'
import { LabError } from './errors.ts'
import { deckRoots, scanDecks } from './roots.ts'
import type { DeckEntry } from './roots.ts'

// npx lab comments [--deck d] [--all] [--json]
// npx lab comments done|reply|reopen|wontfix <id> "text" [--as name]
// npx lab comments watch [--deck d]
// These read and write the comment files directly, so they work with no dev server running.

const USAGE = `Usage:
  npx lab comments [--deck d] [--all] [--json]   open comments (--all: also done ones)
  npx lab comments done <id> "what you did"      mark one done; the person sees it at once
  npx lab comments reply <id> "your question"    answer or ask; the comment stays as it is
  npx lab comments reopen <id> "why"             open a done comment again
  npx lab comments wontfix <id> "why not"        decline one, with the reason
  npx lab comments watch [--deck d]              print new comments (and replies) as they arrive; Ctrl-C to stop`

function who(args: Args): string {
  return flag(args, 'as') ?? process.env.LAB_AGENT ?? process.env.USER ?? 'agent'
}

function decksFor(args: Args): DeckEntry[] {
  const all = scanDecks(deckRoots())
  const only = flag(args, 'deck')
  return only ? [findDeckEntry(only, all)] : all
}

function gather(args: Args): { deck: DeckEntry; comments: ReturnType<typeof listComments>['comments'] }[] {
  const wantAll = args.flags.has('all')
  return decksFor(args).map((deck) => ({ deck, comments: listComments(deck).comments.filter((c) => wantAll || c.status === 'open') }))
}

export async function commentsCmd(args: Args): Promise<number> {
  const sub = args.positional[1]
  if (sub === 'help') {
    console.log(USAGE)
    return 0
  }
  if (sub === 'done' || sub === 'reply' || sub === 'reopen' || sub === 'wontfix') {
    const id = args.positional[2]
    const text = args.positional.slice(3).join(' ').trim()
    if (!id || (!text && sub !== 'reopen')) throw new LabError(`${USAGE}\n\nThe note is needed: it is what the person reads.`)
    const found = findComment(scanDecks(deckRoots()), id, flag(args, 'deck'))
    const c = await addReply(found.deck, found.comment.id, { author: who(args), text, kind: sub })
    console.log(`${c.id} is now ${c.status}${sub === 'reply' ? ' (reply added)' : ''}`)
    return 0
  }
  if (sub === 'watch') return watch(args)
  if (sub !== undefined) throw new LabError(`Unknown comments command "${sub}".\n${USAGE}`)

  const groups = gather(args)
  const broken = decksFor(args).flatMap((d) => listComments(d).broken.map((b) => `${b.file}: ${b.error}`))
  if (args.flags.has('json')) {
    console.log(JSON.stringify(groups.flatMap((g) => g.comments), null, 2))
    return 0
  }
  console.log(formatList(groups, { all: args.flags.has('all'), broken }))
  return 0
}

async function watch(args: Args): Promise<number> {
  const me = who(args)
  let seen: Map<string, Seen> | null = null
  const decks = decksFor(args)
  console.log(`Watching comments in ${decks.map((d) => d.id).join(', ')} (Ctrl-C to stop). Open ones now:`)
  for (;;) {
    const first = seen === null
    const before = seen
    for (const deck of decks) {
      const { comments } = listComments(deck)
      const r = whatChanged(before, comments, me)
      if (first) {
        const open = comments.filter((c) => c.status === 'open')
        open.forEach((c, i) => console.log(`\n${formatComment(c, deck, i + 1)}`))
        if (open.length === 0) console.log('  none')
      } else {
        for (const c of r.fresh) console.log(`\nNEW\n${formatComment(c, deck, 1)}`)
        for (const n of r.notes) console.log(`\n${n}`)
      }
      seen = new Map([...(seen ?? []), ...r.seen])
    }
    if (args.flags.has('once')) return 0
    await new Promise((res) => setTimeout(res, 1500))
  }
}
