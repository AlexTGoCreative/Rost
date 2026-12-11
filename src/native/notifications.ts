import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { addDays, atTime, today } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { agenda } from '@/store/agenda'
import { useStore } from '@/store/store'
import { getT } from '@/i18n'
import { isNative } from './platform'

/** iOS keeps at most 64 pending local notifications per app. */
const MAX = 60
const HORIZON_DAYS = 120

export async function notificationsAllowed(): Promise<boolean> {
  if (!isNative) return false
  try {
    return (await LocalNotifications.checkPermissions()).display === 'granted'
  } catch {
    return false
  }
}

export async function requestNotifications(): Promise<boolean> {
  if (!isNative) return false
  try {
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  } catch {
    return false
  }
}

interface Planned {
  at: Date
  title: string
  body: string
}

/** Works out every reminder from the data: tasks, events, bills, car deadlines, goals, trips. */
export function plannedNotifications(now = new Date()): Planned[] {
  const { db, settings } = useStore.getState()
  const t = getT(settings.lang)
  const from = today()
  const items = agenda(db, from, addDays(from, HORIZON_DAYS))
  const out: Planned[] = []
  const push = (at: Date, title: string, body: string) => {
    if (at.getTime() > now.getTime() + 30_000) out.push({ at, title, body })
  }
  const money = (a?: number, c?: string) => (a ? formatMoney(a, c ?? settings.baseCurrency, settings.lang) : '')
  const dayBefore = (date: string, days: number, time = '09:00') => atTime(addDays(date, -days), time)

  for (const it of items) {
    switch (it.kind) {
      case 'task': {
        const task = db.tasks.find((x) => x.id === it.ref.id)
        if (!task || task.done || !task.remind) break
        push(atTime(it.date, it.time), it.title, t('notify.task'))
        break
      }
      case 'event': {
        const ev = db.events.find((x) => x.id === it.ref.id)
        if (!ev || ev.remindMinutes === undefined) break
        const at = atTime(ev.date, ev.time)
        at.setMinutes(at.getMinutes() - ev.remindMinutes)
        push(at, it.title, ev.time ? t('notify.eventAt', { time: ev.time }) : t('notify.event'))
        break
      }
      case 'bill': {
        const rec = db.recurring.find((x) => x.id === it.ref.id)
        if (!rec || rec.remindDays === undefined) break
        const body =
          rec.remindDays === 0
            ? t('notify.billToday', { amount: money(it.amount, it.currency) })
            : t.n('notify.billIn', rec.remindDays, { amount: money(it.amount, it.currency) })
        push(dayBefore(it.date, rec.remindDays), it.title, body)
        break
      }
      case 'car': {
        const title = it.title || t(`car.due.${it.carKind}`)
        // The pattern Romanian car apps use: 15 days, 2 days, and on the day.
        push(dayBefore(it.date, 15), title, t.n('notify.carIn', 15))
        push(dayBefore(it.date, 2), title, t.n('notify.carIn', 2))
        push(dayBefore(it.date, 0), title, t('notify.carToday'))
        break
      }
      case 'goal':
        push(dayBefore(it.date, 7), it.title, t('notify.goal', { amount: money(it.amount, it.currency) }))
        break
      case 'trip':
        if (it.date > from) push(dayBefore(it.date, 1, '18:00'), it.title, t('notify.trip'))
        break
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX)
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Replaces all pending notifications with the current plan. Debounced. */
export function syncNotifications() {
  if (!isNative) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(async () => {
    try {
      const pending = await LocalNotifications.getPending()
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
      if (!useStore.getState().settings.notifications) return
      if (!(await notificationsAllowed())) return
      const notifications: LocalNotificationSchema[] = plannedNotifications().map((p, i) => ({
        id: i + 1,
        title: p.title,
        body: p.body,
        schedule: { at: p.at, allowWhileIdle: true },
      }))
      if (notifications.length) await LocalNotifications.schedule({ notifications })
    } catch {
      // Notifications are a convenience; never break the app over them.
    }
  }, 1500)
}
