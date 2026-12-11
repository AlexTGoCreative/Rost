import { useMemo, useState } from 'react'
import { Empty, Group, IconButton, Money, Screen, Section, Segmented, useToday } from '@/ui'
import { useT } from '@/i18n'
import type { Database, Settings, Wish } from '@/lib/types'
import { nav } from '@/nav/nav'
import { goalSaved, savingRatePerDay, toBase, wishOutlook, type WishOutlook } from '@/store/finance'
import { useStore } from '@/store/store'
import { boughtWishes, wantedWishes } from './logic'
import { MoreRow, WishRow } from './parts'

const SHOWN = 3

interface WishView {
  wish: Wish
  outlook: WishOutlook
  goal?: { goal: Database['goals'][number]; progress: number }
}

function viewWish(db: Database, settings: Settings, wish: Wish, rate: number | null): WishView {
  const goal = wish.goalId ? db.goals.find((g) => g.id === wish.goalId) : undefined
  return {
    wish,
    outlook: wishOutlook(db, settings, wish, rate),
    goal:
      goal && !wish.boughtAt
        ? { goal, progress: goal.target > 0 ? Math.min(1, Math.max(0, goalSaved(db, goal.id) / goal.target)) : 0 }
        : undefined,
  }
}

function useWishes() {
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const ref = useToday()
  return useMemo(() => {
    const rate = savingRatePerDay(db, settings, ref)
    const wanted = wantedWishes(db.wishes).map((w) => viewWish(db, settings, w, rate))
    const bought = boughtWishes(db.wishes).map((w) => viewWish(db, settings, w, rate))
    const total = wanted.reduce((sum, v) => sum + toBase(v.wish.price, v.wish.currency, settings), 0)
    return { wanted, bought, total }
  }, [db, settings, ref])
}

const openWish = (id: string) => nav.openSheet('wish', { id })
const addWish = () => nav.openSheet('wish')

/** The wishlist block of the Plans tab. */
export function WishlistSection() {
  const t = useT()
  const { wanted, bought } = useWishes()

  return (
    <Section title={t('plans.wish.title')} action={{ label: t('common.add'), onClick: addWish }}>
      <Group>
        {wanted.length === 0 ? (
          <Empty
            icon="gift"
            title={t('plans.wish.emptyTitle')}
            text={t('plans.wish.emptyText')}
            action={{ label: t('plans.wish.emptyAction'), onClick: addWish }}
            className="!py-7"
          />
        ) : (
          wanted.slice(0, SHOWN).map((v) => <WishRow key={v.wish.id} {...v} onClick={() => openWish(v.wish.id)} />)
        )}
        {(wanted.length > 0 || bought.length > 0) && <MoreRow label={t('plans.wish.seeAll')} onClick={() => nav.push('wishlist')} />}
      </Group>
    </Section>
  )
}

export function WishlistScreen() {
  const t = useT()
  const { wanted, bought, total } = useWishes()
  const [tab, setTab] = useState<'wanted' | 'bought'>('wanted')
  const list = tab === 'wanted' ? wanted : bought

  return (
    <Screen
      pushed
      title={t('plans.wish.title')}
      right={<IconButton icon="plus" tone="primary" size={24} label={t('plans.wish.new')} onClick={addWish} />}
      sticky={
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'wanted', label: t('plans.wish.wanted') },
            { value: 'bought', label: t('plans.wish.bought') },
          ]}
        />
      }
    >
      {tab === 'wanted' && wanted.length > 0 && (
        <div className="mb-4 flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-footnote text-ink-3">{t('plans.wish.totalWanted')}</p>
            <p className="mt-0.5 text-title font-bold tracking-tight text-ink">
              <Money amount={total} decimals="never" />
            </p>
          </div>
          <p className="pb-0.5 text-footnote text-ink-3">{t.n('plans.wish.count', wanted.length)}</p>
        </div>
      )}

      {list.length === 0 ? (
        tab === 'wanted' ? (
          <Empty
            icon="gift"
            title={t('plans.wish.emptyTitle')}
            text={t('plans.wish.emptyText')}
            action={{ label: t('plans.wish.emptyAction'), onClick: addWish }}
            className="pt-16"
          />
        ) : (
          <Empty icon="bag" title={t('plans.wish.emptyBoughtTitle')} text={t('plans.wish.emptyBoughtText')} className="pt-16" />
        )
      ) : (
        <Group>
          {list.map((v) => (
            <WishRow key={v.wish.id} {...v} onClick={() => openWish(v.wish.id)} />
          ))}
        </Group>
      )}
    </Screen>
  )
}
