import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AmountInput, Button, Field, FieldRow, Icon, NumberInput, Segmented, Select, toast } from '@/ui'
import { useT } from '@/i18n'
import { CURRENCIES } from '@/lib/money'
import { formatDate, toISO } from '@/lib/dates'
import type { BackupFile, Lang } from '@/lib/types'
import { rebaseRates } from '@/store/defaults'
import { useStore } from '@/store/store'
import { readAutoBackup, readBackup } from '@/native/backup'
import { haptic } from '@/native/haptics'

/** First run: language, where the money is, how to budget. Three short steps. */
export function Onboarding() {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const [step, setStep] = useState(0)
  const [card, setCard] = useState(0)
  const [cash, setCash] = useState(0)
  const [auto, setAuto] = useState<BackupFile | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    readAutoBackup().then(setAuto)
  }, [])

  const restore = (file: BackupFile) => {
    useStore.getState().importBackup(file)
    haptic('success')
    toast(t('setup.restored'), { tone: 'success' })
  }

  const finish = () => {
    const { add } = useStore.getState()
    const cardAcc = add('accounts', { name: t('common.account.card'), type: 'card', currency: settings.baseCurrency, initialBalance: card })
    add('accounts', { name: t('common.account.cash'), type: 'cash', currency: settings.baseCurrency, initialBalance: cash })
    setSettings({ onboarded: true, defaultAccountId: cardAcc.id })
    haptic('success')
  }

  const setBase = (code: string) => {
    const currencies = [code, ...settings.currencies.filter((c) => c !== code)]
    setSettings({ baseCurrency: code, currencies, rates: rebaseRates(settings.rates, code) })
  }

  const pages = [
    <div key="welcome" className="flex h-full flex-col">
      <div className="flex flex-1 flex-col justify-center">
        <span className="grid h-[72px] w-[72px] place-items-center rounded-[22px] bg-primary-fill text-on-primary shadow-float">
          <Icon name="ok" size={38} strokeWidth={1.8} />
        </span>
        <h1 className="mt-8 text-large font-bold tracking-tight text-balance text-ink">{t('setup.welcomeTitle')}</h1>
        <p className="mt-3 text-body text-ink-2">{t('setup.welcomeText')}</p>
        <Field label={t('setup.language')} className="!mt-8">
          <Segmented<Lang>
            value={settings.lang}
            onChange={(lang) => setSettings({ lang })}
            options={[
              { value: 'ro', label: 'Română' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Field>
      </div>
      <div className="space-y-2">
        {auto && (
          <div className="rounded-card bg-surface p-4 shadow-card">
            <p className="text-subhead text-ink-2">{t('setup.restoreFound', { date: formatDate(toISO(new Date(auto.exportedAt)), settings.lang, { year: true }) })}</p>
            <Button variant="soft" size="sm" className="mt-3" icon="download" onClick={() => restore(auto)}>
              {t('setup.restoreUse')}
            </Button>
          </div>
        )}
        <Button size="lg" full onClick={() => setStep(1)}>
          {t('setup.start')}
        </Button>
        <Button variant="ghost" full onClick={() => fileRef.current?.click()}>
          {t('setup.restore')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              restore(await readBackup(file))
            } catch {
              toast(t('setup.restoreBad'), { tone: 'error' })
            }
          }}
        />
      </div>
    </div>,

    <div key="money" className="flex h-full flex-col">
      <div className="flex-1">
        <h1 className="text-title font-bold text-ink">{t('setup.moneyTitle')}</h1>
        <p className="mt-2 text-subhead text-ink-2">{t('setup.moneyText')}</p>
        <Field label={t('setup.baseCurrency')} className="!mt-6">
          <Select
            value={settings.baseCurrency}
            onChange={setBase}
            options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} · ${c.name[settings.lang]}` }))}
          />
        </Field>
        <Field label={t('setup.card')}>
          <AmountInput value={card} onChange={setCard} currency={settings.baseCurrency} />
        </Field>
        <Field label={t('setup.cash')}>
          <AmountInput value={cash} onChange={setCash} currency={settings.baseCurrency} />
        </Field>
      </div>
      <Button size="lg" full onClick={() => setStep(2)}>
        {t('common.continue')}
      </Button>
    </div>,

    <div key="budget" className="flex h-full flex-col">
      <div className="flex-1">
        <h1 className="text-title font-bold text-ink">{t('setup.budgetTitle')}</h1>
        <p className="mt-2 text-subhead text-ink-2">{t('setup.budgetText')}</p>
        <FieldRow>
          <Field label={t('setup.payday')} className="!mt-6">
            <NumberInput value={settings.monthStartDay} min={1} max={28} onChange={(v) => setSettings({ monthStartDay: Math.min(28, Math.max(1, v ?? 1)) })} />
          </Field>
          <span />
        </FieldRow>
        <p className="mt-1.5 px-1 text-footnote text-ink-3">{t('setup.paydayHint')}</p>
        <Field label={t('setup.monthlyBudget')} hint={t('setup.monthlyBudgetHint')} optional>
          <AmountInput value={settings.monthlyBudget} onChange={(v) => setSettings({ monthlyBudget: v })} currency={settings.baseCurrency} />
        </Field>
      </div>
      <Button size="lg" full onClick={finish}>
        {t('setup.finish')}
      </Button>
    </div>,
  ]

  return (
    <div className="pt-safe absolute inset-0 flex flex-col bg-bg">
      <div className="flex h-11 items-center justify-between px-2">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className="press flex h-11 items-center gap-0.5 pr-3 pl-1 text-body text-primary">
            <Icon name="left" size={24} strokeWidth={2.2} />
            {t('common.back')}
          </button>
        ) : (
          <span />
        )}
        <span className="pr-3 text-footnote text-ink-3">{t('setup.step', { n: step + 1, total: pages.length })}</span>
      </div>
      <div className="relative min-h-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22 }}
            className="scroll-y absolute inset-0 px-6 pt-4 pb-[max(env(safe-area-inset-bottom,0px),20px)]"
          >
            {pages[step]}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
