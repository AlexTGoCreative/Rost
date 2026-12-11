import { useMemo, useState, type ReactNode } from 'react'
import {
  AmountInput,
  Card,
  cx,
  Field,
  Group,
  IconTile,
  Money,
  NumberInput,
  Screen,
  Section,
  Sheet,
  useCategoryName,
  useToday,
} from '@/ui'
import { useT } from '@/i18n'
import { formatPeriod } from '@/lib/dates'
import { useStore } from '@/store/store'
import { periodTotals, safeToSpend } from '@/store/finance'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { Block, BudgetRow, fillNode } from './shared'

function Line({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block text-body text-ink-2">{label}</span>
        {hint && <span className="block text-footnote text-ink-3">{hint}</span>}
      </span>
      <span className="shrink-0 text-body font-medium text-ink">{children}</span>
    </div>
  )
}

export function BudgetScreen() {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const today = useToday()
  const catName = useCategoryName()
  // Kept apart from the setting so the field can be emptied while typing.
  const [day, setDay] = useState<number | undefined>(settings.monthStartDay)

  const safe = useMemo(() => safeToSpend(db, settings, today), [db, settings, today])
  const totals = useMemo(() => periodTotals(db, settings, safe.period), [db, settings, safe.period])
  const categories = useMemo(
    () =>
      db.categories
        .filter((c) => c.kind === 'expense' && !c.archived)
        .sort((a, b) => Number(!!b.budget) - Number(!!a.budget) || a.order - b.order),
    [db.categories],
  )
  const budgetsTotal = categories.reduce((sum, c) => sum + (c.budget ?? 0), 0)

  return (
    <Screen pushed title={t('money.budget')}>
      <Field label={t('money.monthlyBudget')} hint={t('money.monthlyBudgetHint')}>
        <AmountInput
          value={settings.monthlyBudget}
          onChange={(v) => setSettings({ monthlyBudget: v })}
          currency={settings.baseCurrency}
        />
      </Field>
      <Field label={t('money.monthStartDay')} hint={t('money.monthStartHint')}>
        <NumberInput
          value={day}
          min={1}
          max={28}
          onChange={(v) => {
            setDay(v)
            if (v && v >= 1 && v <= 28) setSettings({ monthStartDay: v })
          }}
        />
      </Field>

      <Section title={t('money.breakdown')}>
        <Card>
          <p className="mb-1 text-footnote font-semibold text-ink-3">{formatPeriod(safe.period, t.lang)}</p>
          {safe.known ? (
            <>
              <Line label={t('money.line.budget')} hint={t(`money.basis.${safe.basis}`)}>
                <Money amount={safe.budget} />
              </Line>
              <Line label={t('money.line.spent')}>
                <Money amount={-safe.spent} />
              </Line>
              <Line label={t('money.line.bills')}>
                <Money amount={-safe.billsLeft} />
              </Line>
              <Line label={t('money.line.goals')}>
                <Money amount={-safe.goalsLeft} />
              </Line>
              <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line pt-3.5">
                <span className="text-body font-semibold text-ink">{t('money.line.left')}</span>
                <Money amount={safe.left} className={cx('text-title font-bold tracking-tight', safe.left < 0 ? 'text-negative' : 'text-ink')} />
              </div>
              <div className="mt-3.5 flex items-center justify-between gap-4 rounded-control bg-surface-2 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block text-subhead font-medium text-ink">{t('money.line.perDay')}</span>
                  <span className="block text-footnote text-ink-3">{t.n('common.daysLeft', safe.daysLeft)}</span>
                </span>
                <Money amount={safe.perDay} decimals="never" className="text-headline font-semibold text-ink" />
              </div>
            </>
          ) : (
            <p className="text-subhead text-ink-2">{t('money.unknownBudget')}</p>
          )}
        </Card>
      </Section>

      <Section title={t('money.byCategory')}>
        <Group>
          {categories.map((c) => (
            <BudgetRow
              key={c.id}
              category={c}
              name={catName(c.id)}
              spent={totals.byCategory.get(c.id) ?? 0}
              budget={c.budget ?? 0}
              onClick={() => nav.openSheet('money.categoryBudget', { id: c.id })}
            />
          ))}
        </Group>
        {budgetsTotal > 0 && (
          <p className="mt-2.5 px-1 text-footnote text-ink-3">{fillNode(t('money.budgetsTotal'), <Money amount={budgetsTotal} decimals="never" />)}</p>
        )}
      </Section>
    </Screen>
  )
}

/** Sets the monthly budget of one category. Zero clears it. */
export function CategoryBudgetSheet({ id, onClose }: { id: string } & SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const category = useStore((s) => s.db.categories.find((c) => c.id === id))
  const catName = useCategoryName()
  const [budget, setBudget] = useState(category?.budget ?? 0)

  const save = () => {
    useStore.getState().update('categories', id, { budget: budget > 0 ? budget : undefined })
    haptic('success')
    onClose()
  }

  return (
    <Sheet title={t('money.categoryBudget')} onClose={onClose} action={{ label: t('common.save'), onClick: save }}>
      <div className="flex items-center justify-center gap-2.5 pt-1">
        {category && <IconTile icon={category.icon} color={category.color} size="sm" />}
        <span className="text-body font-medium text-ink">{catName(id)}</span>
      </div>
      <Block hint={t('money.categoryBudgetHint')} center className="!mt-1 pb-3">
        <AmountInput hero autoFocus value={budget} onChange={setBudget} currency={settings.baseCurrency} />
      </Block>
    </Sheet>
  )
}
