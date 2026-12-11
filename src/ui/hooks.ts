import { useEffect, useState } from 'react'
import { daysBetween, formatDate, today } from '@/lib/dates'
import type { ISODate } from '@/lib/types'
import { useT } from '@/i18n'

/** Today's date, kept current if the app stays open past midnight. */
export function useToday(): ISODate {
  const [d, setD] = useState(today)
  useEffect(() => {
    const tick = () => setD((prev) => (prev === today() ? prev : today()))
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return d
}

/** "Today", "Tomorrow", "Yesterday", or a short date. */
export function useDayLabel() {
  const t = useT()
  return (date: ISODate, opts: { weekday?: boolean } = {}): string => {
    const diff = daysBetween(today(), date)
    if (diff === 0) return t('common.today')
    if (diff === 1) return t('common.tomorrow')
    if (diff === -1) return t('common.yesterday')
    return formatDate(date, t.lang, { weekday: opts.weekday })
  }
}

/** "in 5 days", "3 days ago", "Today". For deadlines. */
export function useRelativeDays() {
  const t = useT()
  return (date: ISODate): string => {
    const diff = daysBetween(today(), date)
    if (diff === 0) return t('common.today')
    if (diff === 1) return t('common.tomorrow')
    if (diff === -1) return t('common.yesterday')
    return diff > 0 ? t.n('common.inDays', diff) : t.n('common.daysAgo', -diff)
  }
}
