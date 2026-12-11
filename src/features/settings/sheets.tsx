import { useEffect, useState } from 'react'
import { Button, confirmDialog, Empty, Field, Group, Row, Sheet, TextInput, toast, Toggle } from '@/ui'
import { useT } from '@/i18n'
import { CURRENCIES, currencyInfo } from '@/lib/money'
import { formatDate, toISO } from '@/lib/dates'
import { fetchRates } from '@/lib/rates'
import { listSnapshots, restoreSnapshot, useStore } from '@/store/store'
import type { SheetProps } from '@/nav/nav'
import { setPin } from '@/native/lock'
import { haptic } from '@/native/haptics'
import { PinPad } from '@/features/lock/PinPad'

export function CurrenciesSheet({ onClose }: SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  return (
    <Sheet title={t('settings.currencies')} onClose={onClose}>
      <p className="mb-3 px-1 text-footnote text-ink-3">{t('settings.currenciesHint')}</p>
      <Group>
        {CURRENCIES.map((c) => {
          const on = settings.currencies.includes(c.code)
          const isBase = c.code === settings.baseCurrency
          return (
            <Toggle
              key={c.code}
              label={`${c.code} · ${c.name[settings.lang]}`}
              hint={isBase ? t('settings.baseCurrency') : undefined}
              checked={on}
              onChange={(v) => {
                if (isBase) return
                const next = v ? [...settings.currencies, c.code] : settings.currencies.filter((x) => x !== c.code)
                setSettings({ currencies: [settings.baseCurrency, ...next.filter((x) => x !== settings.baseCurrency)] })
              }}
            />
          )
        })}
      </Group>
    </Sheet>
  )
}

export function RatesSheet({ onClose }: SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const [busy, setBusy] = useState(false)
  const others = settings.currencies.filter((c) => c !== settings.baseCurrency)
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(others.map((c) => [c, fmt(settings.rates[c], settings.lang)])),
  )

  const update = async () => {
    setBusy(true)
    try {
      const fresh = await fetchRates(settings.baseCurrency, CURRENCIES.map((c) => c.code))
      const rates = { ...settings.rates, ...fresh }
      setSettings({ rates, ratesUpdatedAt: Date.now() })
      setText(Object.fromEntries(others.map((c) => [c, fmt(rates[c], settings.lang)])))
      haptic('success')
      toast(t('settings.ratesOk'), { tone: 'success' })
    } catch {
      toast(t('settings.ratesFail'), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={t('settings.rates')} onClose={onClose}>
      <p className="mb-3 px-1 text-footnote text-ink-3">
        {settings.ratesUpdatedAt
          ? t('settings.ratesUpdated', { date: formatDate(toISO(new Date(settings.ratesUpdatedAt)), settings.lang, { year: true }) })
          : t('settings.ratesNever')}
      </p>
      {others.map((code) => (
        <Field key={code} label={t('settings.rateOf', { code, base: settings.baseCurrency })} hint={currencyInfo(code).name[settings.lang]}>
          <TextInput
            inputMode="decimal"
            value={text[code] ?? ''}
            onChange={(v) => {
              setText({ ...text, [code]: v })
              const n = Number(v.replace(/\s/g, '').replace(',', '.'))
              if (Number.isFinite(n) && n > 0) setSettings({ rates: { ...useStore.getState().settings.rates, [code]: n } })
            }}
          />
        </Field>
      ))}
      <Button variant="soft" full className="mt-5" icon="download" disabled={busy} onClick={update}>
        {busy ? t('settings.ratesUpdating') : t('settings.ratesUpdate')}
      </Button>
      <p className="mt-3 px-1 text-footnote text-ink-3">{t('settings.ratesSource')}</p>
    </Sheet>
  )
}

function fmt(rate: number | undefined, lang: 'ro' | 'en'): string {
  if (!rate) return ''
  const s = rate >= 1 ? rate.toFixed(4) : rate.toPrecision(4)
  const trimmed = s.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
  return lang === 'ro' ? trimmed.replace('.', ',') : trimmed
}

/** Sets or changes the passcode: enter it twice. With `enable`, also turns the lock on. */
export function PinSheet({ onClose, enable }: SheetProps & { enable?: boolean }) {
  const t = useT()
  const [first, setFirst] = useState<string | null>(null)
  const [error, setError] = useState('')
  return (
    <Sheet title={t('settings.lock')} onClose={onClose}>
      <div className="py-4">
        <PinPad
          key={first ? 'repeat' : 'new'}
          title={first ? t('settings.pinRepeat') : t('settings.pinNew')}
          error={error}
          onComplete={async (pin) => {
            if (!first) {
              setFirst(pin)
              setError('')
              return true
            }
            if (pin !== first) {
              setFirst(null)
              setError(t('settings.pinMismatch'))
              return false
            }
            await setPin(pin)
            if (enable) useStore.getState().setSettings({ lockEnabled: true })
            haptic('success')
            toast(t('settings.pinSet'), { tone: 'success' })
            onClose()
            return true
          }}
        />
      </div>
    </Sheet>
  )
}

export function SnapshotsSheet({ onClose }: SheetProps) {
  const t = useT()
  const lang = useStore((s) => s.settings.lang)
  const [list, setList] = useState<{ day: string; exportedAt: number; rows: number }[] | null>(null)
  useEffect(() => {
    listSnapshots().then(setList)
  }, [])
  return (
    <Sheet title={t('settings.snapshots')} onClose={onClose}>
      <p className="mb-3 px-1 text-footnote text-ink-3">{t('settings.snapshotsHint')}</p>
      {list && list.length === 0 && <Empty icon="shield" title={t('settings.snapshotNone')} />}
      {list && list.length > 0 && (
        <Group>
          {list.map((s) => {
            const date = formatDate(toISO(new Date(s.exportedAt)), lang, { year: true, weekday: true })
            return (
              <Row
                key={s.day}
                title={date}
                subtitle={t.n('settings.snapshotRows', s.rows)}
                right={<span className="text-subhead font-semibold text-primary">{t('settings.restore')}</span>}
                onClick={async () => {
                  const ok = await confirmDialog({
                    title: t('settings.snapshotRestoreTitle', { date }),
                    text: t('settings.snapshotRestoreText'),
                    confirmLabel: t('settings.restore'),
                    destructive: true,
                  })
                  if (ok && (await restoreSnapshot(s.day))) {
                    haptic('success')
                    toast(t('settings.imported'), { tone: 'success' })
                    onClose()
                  }
                }}
              />
            )
          })}
        </Group>
      )}
    </Sheet>
  )
}
