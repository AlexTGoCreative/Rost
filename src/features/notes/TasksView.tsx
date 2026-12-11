import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, SlidersHorizontal } from 'lucide-react'
import { Badge, Check, Empty, Icon, confirmDialog, cx, slotColor, useDayLabel, useToday } from '@/ui'
import { useT } from '@/i18n'
import { addDays } from '@/lib/dates'
import { parseQuick, type QuickContext } from '@/lib/quick'
import type { ISODate, Task } from '@/lib/types'
import { toggleTask } from '@/store/actions'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { haptic } from '@/native/haptics'

const DONE_SHOWN = 20

interface Draft {
  title: string
  due?: ISODate
  time?: string
}

/** What one typed line becomes: a title, and a date and time when it names them. */
function interpret(text: string, ctx: QuickContext): Draft | null {
  const raw = text.trim()
  if (!raw) return null
  const p = parseQuick(raw, ctx)
  if (p && (p.intent === 'task' || p.intent === 'event')) {
    return { title: p.title || raw, due: p.date, time: p.date ? p.time : undefined }
  }
  return { title: raw }
}

/** Priority colours: high is red (slot 8), medium is yellow (slot 4), low has none. */
const priorityColor = (p: Task['priority']) => (p === 1 ? 8 : p === 2 ? 4 : undefined)

type GroupKey = 'overdue' | 'today' | 'week' | 'later' | 'noDate'
const GROUP_ORDER: GroupKey[] = ['overdue', 'today', 'week', 'later', 'noDate']

const byDue = (a: Task, b: Task) =>
  (a.due ?? '').localeCompare(b.due ?? '') ||
  (a.time ?? '99:99').localeCompare(b.time ?? '99:99') ||
  (a.priority ?? 4) - (b.priority ?? 4) ||
  a.createdAt - b.createdAt

export function TasksView() {
  const t = useT()
  const today = useToday()
  const tasks = useStore((s) => s.db.tasks)
  const [showDone, setShowDone] = useState(false)

  const { groups, done, openCount } = useMemo(() => {
    const groups: Record<GroupKey, Task[]> = { overdue: [], today: [], week: [], later: [], noDate: [] }
    const weekEnd = addDays(today, 7)
    const done: Task[] = []
    for (const task of tasks) {
      if (task.done) done.push(task)
      else if (!task.due) groups.noDate.push(task)
      else if (task.due < today) groups.overdue.push(task)
      else if (task.due === today) groups.today.push(task)
      else if (task.due <= weekEnd) groups.week.push(task)
      else groups.later.push(task)
    }
    for (const key of GROUP_ORDER) groups[key].sort(byDue)
    // Undated tasks: the important ones first, then the newest.
    groups.noDate.sort((a, b) => (a.priority ?? 4) - (b.priority ?? 4) || b.createdAt - a.createdAt)
    done.sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt))
    return { groups, done, openCount: tasks.length - done.length }
  }, [tasks, today])

  const clearDone = async () => {
    const ok = await confirmDialog({
      title: t('notes.clearDoneTitle'),
      text: t.n('notes.clearDoneText', done.length),
      confirmLabel: t('common.delete'),
      destructive: true,
    })
    if (!ok) return
    useStore.getState().remove(
      'tasks',
      done.map((d) => d.id),
    )
    haptic('success')
    setShowDone(false)
  }

  return (
    <div>
      <AddTask today={today} />

      {tasks.length === 0 && (
        <Empty
          icon="todo"
          title={t('notes.tasksEmptyTitle')}
          text={t('notes.tasksEmptyText')}
          action={{ label: t('notes.newTask'), onClick: () => nav.openSheet('task') }}
        />
      )}
      {tasks.length > 0 && openCount === 0 && (
        <Empty
          icon="ok"
          title={t('notes.allDoneTitle')}
          text={t('notes.allDoneText')}
          action={{ label: t('notes.newTask'), onClick: () => nav.openSheet('task') }}
          className="!py-8"
        />
      )}

      <AnimatePresence initial={false}>
        {GROUP_ORDER.filter((key) => groups[key].length > 0).map((key) => (
          <motion.section
            key={key}
            className="pt-7"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
            transition={{ duration: 0.22 }}
          >
            <GroupHeader title={t(`notes.group.${key}`)} count={groups[key].length} alert={key === 'overdue'} />
            <TaskList tasks={groups[key]} today={today} hideDate={key === 'today'} />
          </motion.section>
        ))}
      </AnimatePresence>

      {done.length > 0 && (
        <section className="pt-7">
          <div className="mb-2 flex min-h-[28px] items-end justify-between px-1">
            <button
              type="button"
              aria-expanded={showDone}
              onClick={() => setShowDone((v) => !v)}
              className="press -my-3 flex items-center gap-2 py-3 pr-3 text-headline font-semibold text-ink"
            >
              {t('notes.group.done')}
              <span className="tnum font-normal text-ink-3">{done.length}</span>
              <Icon name={showDone ? 'down' : 'right'} size={18} className="text-ink-3" />
            </button>
            {showDone && (
              <button type="button" onClick={clearDone} className="press -my-3 py-3 pl-3 text-subhead font-medium text-primary">
                {t('notes.clearDone')}
              </button>
            )}
          </div>
          {showDone && (
            <>
              <TaskList tasks={done.slice(0, DONE_SHOWN)} today={today} />
              {done.length > DONE_SHOWN && (
                <p className="mt-2 px-1 text-footnote text-ink-3">{t('notes.doneLatest', { n: DONE_SHOWN })}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}

function GroupHeader({ title, count, alert }: { title: string; count: number; alert?: boolean }) {
  return (
    <div className="mb-2 flex min-h-[28px] items-end gap-2 px-1">
      <h2 className="text-headline font-semibold text-ink">{title}</h2>
      <span className={cx('tnum text-headline', alert ? 'font-semibold text-negative' : 'text-ink-3')}>{count}</span>
    </div>
  )
}

function TaskList({ tasks, today, hideDate }: { tasks: Task[]; today: ISODate; hideDate?: boolean }) {
  return (
    <div className="overflow-hidden rounded-card bg-surface shadow-card [&>*+*]:border-t [&>*+*]:border-line">
      <AnimatePresence initial={false}>
        {tasks.map((task) => (
          <motion.div
            key={task.id}
            className="overflow-hidden"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
          >
            <TaskRow task={task} today={today} hideDate={hideDate} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function TaskRow({ task, today, hideDate }: { task: Task; today: ISODate; hideDate?: boolean }) {
  const t = useT()
  const dayLabel = useDayLabel()
  // Shows the tick for a moment before the row leaves its group.
  const [ticked, setTicked] = useState(false)
  const done = task.done || ticked
  const overdue = !done && Boolean(task.due) && task.due! < today
  const color = priorityColor(task.priority)

  const tick = () => {
    if (ticked) return
    if (task.done) return toggleTask(task.id)
    setTicked(true)
    window.setTimeout(() => {
      toggleTask(task.id)
      setTicked(false)
    }, 260)
  }

  const showDate = task.due && !(hideDate && !task.done)
  const hasMeta = Boolean(showDate || task.time || task.repeat || task.remind)

  return (
    <div className="flex min-h-[54px] items-center gap-3 px-4">
      <span
        className={cx('flex shrink-0', color && !done && '[&>button>span]:border-[color:var(--ring)]')}
        style={color ? ({ '--ring': slotColor(color) } as CSSProperties) : undefined}
      >
        <Check checked={done} onChange={tick} label={task.title} />
      </span>
      <button
        type="button"
        onClick={() => nav.openSheet('task', { id: task.id })}
        className="press flex min-h-[54px] min-w-0 flex-1 items-center gap-2 py-2.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={cx('line-clamp-2 text-body transition-colors', done ? 'text-ink-3 line-through' : 'text-ink')}>
            {task.title}
          </span>
          {hasMeta && (
            <span className={cx('mt-0.5 flex items-center gap-1.5 text-footnote', overdue ? 'text-negative' : 'text-ink-3')}>
              {(showDate || task.time) && (
                <span className="tnum truncate">
                  {[showDate ? dayLabel(task.due!) : null, task.time].filter(Boolean).join(' · ')}
                </span>
              )}
              {task.repeat && <Icon name="repeat" size={13} strokeWidth={2.2} label={t('notes.repeats')} className="shrink-0 text-ink-3" />}
              {task.remind && <Icon name="bell" size={13} strokeWidth={2.2} label={t('notes.reminderOn')} className="shrink-0 text-ink-3" />}
            </span>
          )}
        </span>
        {color && !done && (
          <span className="shrink-0" style={{ color: slotColor(color) }}>
            <Icon name="flag" size={16} strokeWidth={2.2} label={`${t('common.priority')}: ${t(`common.priority.${task.priority}`)}`} />
          </span>
        )}
      </button>
    </div>
  )
}

/** One line in, one task out. Dates and times written in the text are picked up. */
function AddTask({ today }: { today: ISODate }) {
  const t = useT()
  const dayLabel = useDayLabel()
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const baseCurrency = useStore((s) => s.settings.baseCurrency)
  const learned = useStore((s) => s.settings.learned)
  const categories = useStore((s) => s.db.categories)
  const goals = useStore((s) => s.db.goals)

  const ctx = useMemo<QuickContext>(
    () => ({ today, baseCurrency, categories, goals: goals.map((g) => ({ id: g.id, name: g.name })), learned }),
    [today, baseCurrency, categories, goals, learned],
  )
  const draft = useMemo(() => interpret(text, ctx), [text, ctx])

  const add = () => {
    if (!draft) return
    useStore.getState().add('tasks', { title: draft.title, done: false, due: draft.due, time: draft.time })
    haptic('success')
    setText('')
    input.current?.focus()
  }

  const more = () => {
    nav.openSheet('task', draft ? { preset: { title: draft.title, due: draft.due, time: draft.time } } : {})
    setText('')
  }

  return (
    <div>
      <div className="flex min-h-[52px] items-center rounded-control bg-surface pl-3.5 shadow-card focus-within:ring-2 focus-within:ring-primary/60">
        <Icon name="plus" size={20} className="shrink-0 text-ink-3" />
        <input
          ref={input}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={t('notes.addTask')}
          aria-label={t('notes.addTask')}
          autoCapitalize="sentences"
          autoComplete="off"
          enterKeyHint="done"
          className="min-h-[52px] min-w-0 flex-1 bg-transparent px-2.5 text-body text-ink outline-none placeholder:text-ink-3"
        />
        {draft ? (
          <button
            type="button"
            aria-label={t('notes.addTaskSend')}
            // Keeps the keyboard up: the field does not lose focus to the button.
            onMouseDown={(e) => e.preventDefault()}
            onClick={add}
            className="press grid h-[52px] w-[52px] shrink-0 place-items-center"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-fill text-on-primary">
              <ArrowUp size={18} strokeWidth={2.6} aria-hidden />
            </span>
          </button>
        ) : (
          <button
            type="button"
            aria-label={t('notes.addTaskMore')}
            onClick={more}
            className="press grid h-[52px] w-[52px] shrink-0 place-items-center text-ink-3"
          >
            <SlidersHorizontal size={19} strokeWidth={1.9} aria-hidden />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {draft?.due && (
          <motion.div
            key="detected"
            className="overflow-hidden"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="flex items-center gap-2 px-1 pt-2">
              <Badge tone="primary" icon="calendar" className="tnum !px-2.5 !py-1">
                {[dayLabel(draft.due, { weekday: true }), draft.time].filter(Boolean).join(' · ')}
              </Badge>
              <span className="min-w-0 flex-1 truncate text-footnote text-ink-3">{draft.title}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
