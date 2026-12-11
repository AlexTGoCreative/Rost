import { useMemo, useState } from 'react'
import { Button, Empty, Icon, cx, slotColor, useDayLabel } from '@/ui'
import { useT } from '@/i18n'
import { toISO } from '@/lib/dates'
import { fold } from '@/lib/quick'
import type { Note } from '@/lib/types'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { isEmptyNote, noteHeading, orderedItems } from './noteText'

function createNote(kind: Note['kind']) {
  const note = useStore.getState().add('notes', { kind, title: '', body: '', items: [] })
  nav.push('note', { id: note.id })
}

export function NotesView() {
  const t = useT()
  const notes = useStore((s) => s.db.notes)
  const [query, setQuery] = useState('')

  const sorted = useMemo(
    () =>
      notes
        // A note that was just created and is still blank is not shown until it has something in it.
        .filter((n) => !isEmptyNote(n))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt),
    [notes],
  )

  const shown = useMemo(() => {
    const q = fold(query.trim())
    if (!q) return sorted
    return sorted.filter((n) => fold([n.title, n.body, ...n.items.map((i) => i.text)].join('\n')).includes(q))
  }, [sorted, query])

  if (sorted.length === 0) {
    return (
      <div className="flex flex-col items-center">
        <Empty icon="note" title={t('notes.notesEmptyTitle')} text={t('notes.notesEmptyText')} className="!pb-5" />
        <div className="flex gap-2">
          <Button variant="soft" icon="file" onClick={() => createNote('note')}>
            {t('notes.newNote')}
          </Button>
          <Button variant="soft" icon="list" onClick={() => createNote('list')}>
            {t('notes.newList')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="relative">
        <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('notes.searchNotes')}
          aria-label={t('notes.searchNotes')}
          autoComplete="off"
          autoCapitalize="none"
          enterKeyHint="search"
          className="min-h-[46px] w-full appearance-none rounded-control bg-surface pr-11 pl-10 text-body text-ink shadow-card outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-primary/60 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label={t('common.clear')}
            onClick={() => setQuery('')}
            className="press absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-3"
          >
            <Icon name="x" size={16} />
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button variant="soft" icon="file" onClick={() => createNote('note')}>
          {t('notes.newNote')}
        </Button>
        <Button variant="soft" icon="list" onClick={() => createNote('list')}>
          {t('notes.newList')}
        </Button>
      </div>

      {shown.length === 0 ? (
        <Empty icon="search" title={t('notes.noResultsTitle')} text={t('notes.noResultsText')} />
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3">
          {shown.map((n) => (
            <NoteCard key={n.id} note={n} />
          ))}
        </div>
      )}
    </div>
  )
}

function NoteCard({ note }: { note: Note }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const { title, preview } = noteHeading(note)
  const items = note.kind === 'list' ? orderedItems(note.items) : []
  const doneCount = items.filter((i) => i.done).length

  return (
    <button
      type="button"
      onClick={() => nav.push('note', { id: note.id })}
      className="press relative flex min-h-[132px] min-w-0 flex-col overflow-hidden rounded-card bg-surface px-4 pt-3.5 pb-3 text-left shadow-card"
    >
      {note.color && (
        <span aria-hidden className="absolute top-4 bottom-4 left-0 w-[3px] rounded-r-full" style={{ background: slotColor(note.color) }} />
      )}
      <span className="flex w-full items-start gap-1.5">
        <span className={cx('line-clamp-2 min-w-0 flex-1 text-subhead font-semibold break-words', title ? 'text-ink' : 'text-ink-3')}>
          {title || t('notes.untitled')}
        </span>
        {note.pinned && <Icon name="pinned" size={14} strokeWidth={2.2} label={t('notes.pinnedMark')} className="mt-[3px] shrink-0 text-ink-3" />}
      </span>

      {note.kind === 'note' && preview && (
        <span className="mt-1.5 line-clamp-5 w-full text-footnote break-words whitespace-pre-line text-ink-2">{preview}</span>
      )}

      {note.kind === 'list' && items.length > 0 && (
        <span className="mt-2 flex w-full flex-col gap-1.5">
          {items.slice(0, 4).map((i) => (
            <span key={i.id} className="flex items-center gap-2">
              <span
                aria-hidden
                className={cx(
                  'grid h-[14px] w-[14px] shrink-0 place-items-center rounded-full',
                  i.done ? 'bg-ink-3 text-surface' : 'border-[1.5px] border-line-strong',
                )}
              >
                {i.done && <Icon name="check" size={9} strokeWidth={4} />}
              </span>
              <span className={cx('min-w-0 flex-1 truncate text-footnote', i.done ? 'text-ink-3 line-through' : 'text-ink-2')}>{i.text}</span>
            </span>
          ))}
        </span>
      )}

      <span className="mt-auto flex w-full items-center justify-between gap-2 pt-3 text-caption text-ink-3">
        <span className="truncate">{dayLabel(toISO(new Date(note.updatedAt)))}</span>
        {note.kind === 'list' && items.length > 0 && (
          <span className="tnum shrink-0 font-medium">
            {doneCount} / {items.length}
          </span>
        )}
      </span>
    </button>
  )
}
