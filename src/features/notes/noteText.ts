import type { CheckItem, Note } from '@/lib/types'

/** Nothing typed anywhere: no title, no text, no list item with text. */
export function isEmptyNote(n: Pick<Note, 'title' | 'body' | 'items'>): boolean {
  return !n.title.trim() && !n.body.trim() && !n.items.some((i) => i.text.trim())
}

/** List items that have text, the unticked ones first. */
export function orderedItems(items: CheckItem[]): CheckItem[] {
  const filled = items.filter((i) => i.text.trim())
  return [...filled.filter((i) => !i.done), ...filled.filter((i) => i.done)]
}

/** The title to show for a note, and the text that follows it on a card. */
export function noteHeading(n: Note): { title: string; preview: string } {
  const title = n.title.trim()
  if (n.kind === 'list') return { title, preview: '' }
  const lines = n.body.split('\n')
  if (title) return { title, preview: n.body.trim() }
  const first = lines.findIndex((l) => l.trim())
  if (first < 0) return { title: '', preview: '' }
  return { title: lines[first].trim(), preview: lines.slice(first + 1).join('\n').trim() }
}

/** Plain text for sharing or copying. */
export function noteAsText(n: Pick<Note, 'kind' | 'title' | 'body' | 'items'>): string {
  const body =
    n.kind === 'list'
      ? orderedItems(n.items)
          .map((i) => `${i.done ? '✓' : '-'} ${i.text.trim()}`)
          .join('\n')
      : n.body.trim()
  return [n.title.trim(), body].filter(Boolean).join('\n\n')
}
