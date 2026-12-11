import { Group, IconTile, Row, Sheet, useDayLabel } from '@/ui'
import { useT } from '@/i18n'
import { formatLongDate, today } from '@/lib/dates'
import type { ISODate } from '@/lib/types'
import { nav, type SheetProps } from '@/nav/nav'
import { KIND } from './rows'

/** Asks what to add on a day: an event or a task. */
export function AddSheet({ date = today(), onClose }: { date?: ISODate } & SheetProps) {
  const t = useT()
  const dayLabel = useDayLabel()
  const relative = dayLabel(date)
  const long = formatLongDate(date, t.lang)
  // "Today, Friday 11 December" for the days that have a name; the plain date for the rest.
  // Romanian writes weekdays in lower case inside a sentence.
  const tail = t.lang === 'ro' ? long.charAt(0).toLowerCase() + long.slice(1) : long
  const when = /\d/.test(relative) ? long : `${relative}, ${tail}`

  const choose = (open: () => void) => {
    onClose()
    open()
  }

  return (
    <Sheet title={t('agenda.addTitle')} onClose={onClose}>
      <p className="px-1 pb-3 text-footnote text-ink-3">{when}</p>
      <Group>
        <Row
          icon={<IconTile icon={KIND.event.icon} color={KIND.event.color} />}
          title={t('agenda.event')}
          chevron
          onClick={() => choose(() => nav.openSheet('event', { preset: { date } }))}
        />
        <Row
          icon={<IconTile icon={KIND.task.icon} color={KIND.task.color} />}
          title={t('agenda.task')}
          chevron
          onClick={() => choose(() => nav.openSheet('task', { preset: { due: date } }))}
        />
      </Group>
    </Sheet>
  )
}
