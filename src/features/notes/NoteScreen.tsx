import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Check, Icon, IconButton, Screen, confirmDelete, confirmDialog, cx, slotColor, toast, useDayLabel } from '@/ui'
import { useT } from '@/i18n'
import { toISO } from '@/lib/dates'
import type { CheckItem, Note } from '@/lib/types'
import { newId, useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { isEmptyNote, noteAsText } from './noteText'

const SAVE_DELAY = 300

type Draft = Pick<Note, 'title' | 'body' | 'items'>

/** The editor for one note or list. Saves as you type. */
export function NoteScreen({ id }: { id: string }) {
  const note = useStore((s) => s.db.notes.find((n) => n.id === id))
  // Keeps the last version on screen while the page slides away after a delete.
  const last = useRef(note)
  if (note) last.current = note
  const left = useRef(false)

  useEffect(() => {
    if (!note && !left.current) {
      left.current = true
      nav.pop()
    }
  }, [note])

  const shown = note ?? last.current
  if (!shown) return <div className="absolute inset-0 bg-bg" />
  return (
    <Editor
      note={shown}
      onDelete={() => {
        left.current = true
        nav.pop()
        useStore.getState().remove('notes', id)
      }}
    />
  )
}

function Editor({ note, onDelete }: { note: Note; onDelete: () => void }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const id = note.id
  const [draft, setDraft] = useState<Draft>(() => ({ title: note.title, body: note.body, items: note.items }))
  const [startedEmpty] = useState(() => isEmptyNote(note))
  const [focusId, setFocusId] = useState<string | null>(null)
  const latest = useRef(draft)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const page = useRef<HTMLDivElement>(null)
  // The bar names the note only once its own large title has scrolled out of view.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const scroller = page.current?.querySelector('.scroll-y')
    if (!scroller) return
    const onScroll = () => setScrolled(scroller.scrollTop > 56)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [])
  const itemRefs = useRef(new Map<string, HTMLTextAreaElement>())

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = undefined
    if (!dirty.current) return
    dirty.current = false
    const st = useStore.getState()
    if (st.db.notes.some((n) => n.id === id)) st.update('notes', id, latest.current)
  }, [id])

  const change = (patch: Partial<Draft>) => {
    const next = { ...latest.current, ...patch }
    latest.current = next
    setDraft(next)
    dirty.current = true
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(save, SAVE_DELAY)
  }

  useEffect(() => {
    alive.current = true
    const onHide = () => {
      if (document.hidden) save()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      alive.current = false
      save()
      // Deferred, so that a development double-mount does not count as leaving.
      setTimeout(() => {
        if (alive.current) return
        const st = useStore.getState()
        const stored = st.db.notes.find((n) => n.id === id)
        if (!stored) return
        if (isEmptyNote(stored)) st.remove('notes', id)
        else if (stored.items.some((i) => !i.text.trim())) {
          st.update('notes', id, { items: stored.items.filter((i) => i.text.trim()) })
        }
      }, 0)
    }
  }, [id, save])

  // Moves the caret to a list row that was just added, or to the one before a removed row.
  useLayoutEffect(() => {
    if (!focusId) return
    const el = itemRefs.current.get(focusId)
    if (el) {
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
    setFocusId(null)
  }, [focusId])

  const isList = note.kind === 'list'
  const kindLabel = t(isList ? 'notes.newList' : 'notes.newNote')

  // ---------------------------------------------------------------- list rows

  const items = draft.items
  const open = items.filter((i) => !i.done)
  const checked = items.filter((i) => i.done)

  const setItem = (itemId: string, patch: Partial<CheckItem>) =>
    change({ items: latest.current.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })

  const addAfter = (itemId?: string) => {
    const fresh: CheckItem = { id: newId(), text: '', done: false }
    const list = latest.current.items
    const at = itemId ? list.findIndex((i) => i.id === itemId) : -1
    change({ items: at < 0 ? [...list, fresh] : [...list.slice(0, at + 1), fresh, ...list.slice(at + 1)] })
    setFocusId(fresh.id)
  }

  const removeItem = (itemId: string, group: CheckItem[]) => {
    const at = group.findIndex((i) => i.id === itemId)
    const prev = group[at - 1]
    change({ items: latest.current.items.filter((i) => i.id !== itemId) })
    if (prev) setFocusId(prev.id)
  }

  const itemKeys = (item: CheckItem, group: CheckItem[]) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (item.text.trim()) addAfter(item.id)
    } else if (e.key === 'Backspace' && item.text === '') {
      e.preventDefault()
      removeItem(item.id, group)
    }
  }

  const removeChecked = async () => {
    const ok = await confirmDialog({
      title: t('notes.removeCheckedTitle'),
      text: t('common.deleteConfirmText'),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (ok) change({ items: latest.current.items.filter((i) => !i.done) })
  }

  const renderItem = (item: CheckItem, group: CheckItem[]) => (
    <div key={item.id} className="flex items-start gap-3">
      <span className="mt-[11px] flex shrink-0">
        <Check checked={item.done} onChange={(done) => setItem(item.id, { done })} label={item.text.trim() || t('notes.itemPh')} />
      </span>
      <AutoText
        inputRef={(el) => {
          if (el) itemRefs.current.set(item.id, el)
          else itemRefs.current.delete(item.id)
        }}
        value={item.text}
        onChange={(text) => setItem(item.id, { text })}
        onKeyDown={itemKeys(item, group)}
        placeholder={t('notes.itemPh')}
        ariaLabel={t('notes.itemPh')}
        enterKeyHint="next"
        className={cx('min-w-0 flex-1 py-[11px] text-body', item.done ? 'text-ink-3 line-through' : 'text-ink')}
      />
    </div>
  )

  // ---------------------------------------------------------------- bar actions

  const share = async () => {
    save()
    const title = latest.current.title.trim() || kindLabel
    const text = noteAsText({ kind: note.kind, ...latest.current })
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text })
        return
      } catch (e) {
        // Closing the share sheet is not an error.
        if ((e as DOMException)?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      toast(t('notes.copied'), { tone: 'success' })
    } catch {
      toast(t('common.error'), { tone: 'error' })
    }
  }

  const remove = async () => {
    if (!(await confirmDelete(t(isList ? 'notes.deleteListTitle' : 'notes.deleteNoteTitle')))) return
    dirty.current = false
    haptic('success')
    onDelete()
  }

  const narrow = '!w-11'
  const right = (
    <>
      <IconButton
        icon="pinned"
        label={t(note.pinned ? 'notes.unpin' : 'notes.pin')}
        tone={note.pinned ? 'primary' : 'plain'}
        className={cx(narrow, note.pinned && '[&>svg]:fill-current')}
        onClick={() => {
          haptic('select')
          useStore.getState().update('notes', id, { pinned: !note.pinned })
        }}
      />
      <IconButton icon="palette" label={t('common.color')} className={narrow} onClick={() => nav.openSheet('notes.color', { id })} />
      <IconButton icon="share" label={t('common.share')} className={narrow} onClick={share} />
      <IconButton icon="trash" label={t('common.delete')} className={cx(narrow, 'mr-1')} onClick={remove} />
    </>
  )

  return (
    // Four actions leave little room in the bar, so the title takes all the space between
    // the back button and the actions instead of sharing it evenly with the two sides.
    <div
      ref={page}
      className="[&_header_.truncate]:max-w-none [&_header_.truncate]:flex-1 [&_header_.truncate]:px-1 [&_header_.truncate]:text-center [&_header>div:first-child>div:first-child]:flex-none [&_header>div:first-child>div:last-child]:flex-none"
    >
      <Screen pushed title={(scrolled && draft.title.trim()) || kindLabel} right={right} className="!px-5">
        <AutoText
          value={draft.title}
          onChange={(title) => change({ title: title.replace(/\n/g, ' ') })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (!isList) bodyRef.current?.focus()
            else if (open[0]) setFocusId(open[0].id)
            else addAfter()
          }}
          placeholder={t('notes.titlePh')}
          ariaLabel={t('common.title')}
          autoFocus={startedEmpty}
          enterKeyHint="next"
          className="-my-[9px] py-[9px] text-title font-bold tracking-tight text-ink"
        />
        <p className="mt-1.5 flex items-center gap-2 text-footnote text-ink-3">
          {note.color && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: slotColor(note.color) }} />}
          {t('notes.edited', { date: lowerFirst(dayLabel(toISO(new Date(note.updatedAt)))) })}
        </p>

        {!isList && (
          <AutoText
            inputRef={bodyRef}
            value={draft.body}
            onChange={(body) => change({ body })}
            placeholder={t('notes.bodyPh')}
            ariaLabel={kindLabel}
            className="mt-4 min-h-[45vh] text-body leading-relaxed text-ink"
          />
        )}

        {isList && (
          <div className="mt-3">
            {open.map((item) => renderItem(item, open))}
            <button type="button" onClick={() => addAfter(open[open.length - 1]?.id)} className="press flex min-h-[46px] w-full items-center gap-3 text-left text-body text-ink-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center">
                <Icon name="plus" size={20} />
              </span>
              {t('notes.addItem')}
            </button>

            {checked.length > 0 && (
              <div className="mt-4 border-t border-line pt-1">
                <div className="flex min-h-[44px] items-center justify-between gap-2">
                  <span className="text-footnote font-semibold text-ink-3">{t('notes.checkedCount', { n: checked.length })}</span>
                  <span className="flex shrink-0">
                    <button
                      type="button"
                      onClick={() => change({ items: latest.current.items.map((i) => (i.done ? { ...i, done: false } : i)) })}
                      className="press min-h-[44px] px-2 text-footnote font-medium text-primary"
                    >
                      {t('notes.uncheckAll')}
                    </button>
                    <button type="button" onClick={removeChecked} className="press -mr-2 min-h-[44px] px-2 text-footnote font-medium text-primary">
                      {t('notes.removeChecked')}
                    </button>
                  </span>
                </div>
                {checked.map((item) => renderItem(item, checked))}
              </div>
            )}
          </div>
        )}
      </Screen>
    </div>
  )
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** Text with no box around it that grows to fit what is written. */
function AutoText({
  value,
  onChange,
  onKeyDown,
  placeholder,
  ariaLabel,
  autoFocus,
  enterKeyHint,
  className,
  inputRef,
}: {
  value: string
  onChange: (v: string) => void
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  placeholder?: string
  ariaLabel?: string
  autoFocus?: boolean
  enterKeyHint?: 'next' | 'done' | 'enter'
  className?: string
  inputRef?: Ref<HTMLTextAreaElement>
}) {
  const own = useRef<HTMLTextAreaElement | null>(null)

  const fit = useCallback(() => {
    const el = own.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useLayoutEffect(fit, [fit, value])
  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fit])

  return (
    <textarea
      ref={(el) => {
        own.current = el
        if (typeof inputRef === 'function') inputRef(el)
        else if (inputRef) inputRef.current = el
      }}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      enterKeyHint={enterKeyHint}
      autoCapitalize="sentences"
      className={cx('block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:text-ink-3', className)}
    />
  )
}
