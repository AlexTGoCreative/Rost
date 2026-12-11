import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Chips, Empty, Icon, IconButton, Screen, TextInput } from '@/ui'
import { useT } from '@/i18n'
import type { ID, TxType } from '@/lib/types'
import { useStore } from '@/store/store'
import { normalize } from '@/store/actions'
import { nav } from '@/nav/nav'
import { sortTx } from './calc'
import { TxDays, useLookup } from './shared'

const PAGE = 60

type TypeFilter = 'all' | TxType

interface Filters {
  categoryId?: ID
  accountId?: ID
  tripId?: ID
  vehicleId?: ID
}

export interface TransactionsParams extends Filters {
  type?: TxType
}

export function TransactionsScreen(params: TransactionsParams) {
  const t = useT()
  const transactions = useStore((s) => s.db.transactions)
  const trips = useStore((s) => s.db.trips)
  const vehicles = useStore((s) => s.db.vehicles)
  const look = useLookup()

  const [query, setQuery] = useState('')
  const [type, setType] = useState<TypeFilter>(params.type ?? 'all')
  const [filters, setFilters] = useState<Filters>({
    categoryId: params.categoryId,
    accountId: params.accountId,
    tripId: params.tripId,
    vehicleId: params.vehicleId,
  })
  const [limit, setLimit] = useState(PAGE)

  // The sticky block is taller than the default the Screen reserves, so measure it.
  const stickyRef = useRef<HTMLDivElement>(null)
  const [stickyH, setStickyH] = useState<number>()
  useLayoutEffect(() => {
    const el = stickyRef.current
    if (!el) return
    const measure = () => setStickyH(el.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const sorted = useMemo(() => sortTx(transactions), [transactions])

  const q = normalize(query)
  const filtered = sorted.filter((tx) => {
    if (type !== 'all' && tx.type !== type) return false
    if (filters.categoryId && tx.categoryId !== filters.categoryId) return false
    if (filters.accountId && tx.accountId !== filters.accountId && tx.toAccountId !== filters.accountId) return false
    if (filters.tripId && tx.tripId !== filters.tripId) return false
    if (filters.vehicleId && tx.vehicleId !== filters.vehicleId) return false
    if (!q) return true
    const hay = normalize(
      [
        tx.note,
        tx.type === 'transfer' ? t('common.transfer') : look.catName(tx.categoryId),
        look.acc(tx.accountId)?.name,
        look.acc(tx.toAccountId)?.name,
        String(tx.amount / 100),
      ]
        .filter(Boolean)
        .join(' '),
    )
    return hay.includes(q)
  })
  const visible = filtered.slice(0, limit)

  const active: { key: keyof Filters; icon: string; name: string }[] = []
  if (filters.categoryId) active.push({ key: 'categoryId', icon: look.cat(filters.categoryId)?.icon ?? 'tag', name: look.catName(filters.categoryId) })
  if (filters.accountId) active.push({ key: 'accountId', icon: 'wallet', name: look.acc(filters.accountId)?.name ?? t('common.account') })
  if (filters.tripId) active.push({ key: 'tripId', icon: 'plane', name: trips.find((x) => x.id === filters.tripId)?.name ?? t('money.trip') })
  if (filters.vehicleId) active.push({ key: 'vehicleId', icon: 'car', name: vehicles.find((x) => x.id === filters.vehicleId)?.name ?? t('money.vehicle') })

  const filtering = !!query || type !== 'all' || active.length > 0
  const clearAll = () => {
    setQuery('')
    setType('all')
    setFilters({})
    setLimit(PAGE)
  }

  return (
    <div className="absolute inset-0" style={stickyH ? { ['--sticky-h' as string]: `${stickyH + 8}px` } : undefined}>
      <Screen
        pushed
        title={t('money.transactions')}
        right={
          <IconButton
            icon="plus"
            tone="primary"
            size={24}
            label={t('money.addTx')}
            onClick={() => nav.openSheet('tx', { preset: { type: type === 'all' ? 'expense' : type, ...filters } })}
          />
        }
        sticky={
          <div ref={stickyRef}>
            <div className="relative">
              <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
              <TextInput
                value={query}
                onChange={(v) => {
                  setQuery(v)
                  setLimit(PAGE)
                }}
                placeholder={t('money.searchPlaceholder')}
                inputMode="search"
                autoCapitalize="none"
                className="!pr-11 !pl-10"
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
            <Chips<TypeFilter>
              className="mt-2"
              value={type}
              onChange={(v) => {
                setType(v)
                setLimit(PAGE)
              }}
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'expense', label: t('money.expenses') },
                { value: 'income', label: t('money.incomes') },
                { value: 'transfer', label: t('money.transfers') },
              ]}
            />
          </div>
        }
      >
        {active.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {active.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-label={t('money.removeFilter', { name: f.name })}
                onClick={() => setFilters({ ...filters, [f.key]: undefined })}
                className="press relative inline-flex min-h-[38px] max-w-full after:absolute after:inset-x-0 after:-inset-y-[3px] items-center gap-1.5 rounded-full bg-primary-soft pr-2.5 pl-3 text-subhead font-medium text-primary"
              >
                <Icon name={f.icon} size={16} className="shrink-0" />
                <span className="truncate">{f.name}</span>
                <Icon name="x" size={16} className="shrink-0 opacity-70" />
              </button>
            ))}
          </div>
        )}

        {transactions.length === 0 ? (
          <Card padded={false}>
            <Empty
              icon="receipt"
              title={t('money.noTx')}
              text={t('money.noTxText')}
              action={{ label: t('money.addExpense'), onClick: () => nav.openSheet('tx', { preset: { type: 'expense' } }) }}
            />
          </Card>
        ) : filtered.length === 0 ? (
          <Empty
            icon="search"
            title={t('money.noResults')}
            text={t('money.noResultsText')}
            action={filtering ? { label: t('money.clearFilters'), icon: 'x', onClick: clearAll } : undefined}
          />
        ) : (
          <>
            <TxDays txs={visible} totals />
            {filtered.length > limit && (
              <Button variant="secondary" full className="mt-5" onClick={() => setLimit(limit + PAGE)}>
                {t('money.showMore')}
              </Button>
            )}
          </>
        )}
      </Screen>
    </div>
  )
}
