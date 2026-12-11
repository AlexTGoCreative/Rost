import { useMemo } from 'react'
import { Empty, Group, IconButton, Screen, Section, useToday } from '@/ui'
import { useT } from '@/i18n'
import { nav } from '@/nav/nav'
import { totalSetAside } from '@/store/finance'
import { useStore } from '@/store/store'
import { goalsOverview } from './logic'
import { GoalRow, GoalsSummary, MoreRow } from './parts'

const SHOWN = 4

function useGoals() {
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)
  const ref = useToday()
  return useMemo(() => ({ ...goalsOverview(db, settings, ref), setAside: totalSetAside(db, settings) }), [db, settings, ref])
}

const openGoal = (id: string) => nav.push('goal', { id })
const addGoal = () => nav.openSheet('goal')

/** The goals block of the Plans tab. */
export function GoalsSection() {
  const t = useT()
  const { open, closed, due, planned, setAside } = useGoals()
  const more = open.length > SHOWN || closed.length > 0

  return (
    <Section title={t('plans.goals.title')} action={{ label: t('common.add'), onClick: addGoal }}>
      {open.length === 0 ? (
        <Group>
          <Empty
            icon="target"
            title={t('plans.goals.emptyTitle')}
            text={t('plans.goals.emptyText')}
            action={{ label: t('plans.goals.emptyAction'), onClick: addGoal }}
            className="!py-7"
          />
          {more && <MoreRow label={t('plans.goals.seeAll')} onClick={() => nav.push('goals')} />}
        </Group>
      ) : (
        <Group>
          <GoalsSummary setAside={setAside} due={due} planned={planned} />
          {open.slice(0, SHOWN).map((v) => (
            <GoalRow key={v.goal.id} view={v} onClick={() => openGoal(v.goal.id)} />
          ))}
          {more && <MoreRow label={t('plans.goals.seeAll')} onClick={() => nav.push('goals')} />}
        </Group>
      )}
    </Section>
  )
}

/** Every goal: the open ones, then the closed ones. */
export function GoalsScreen() {
  const t = useT()
  const { open, closed, due, planned, setAside } = useGoals()

  return (
    <Screen pushed title={t('plans.goals.title')} right={<IconButton icon="plus" tone="primary" size={24} label={t('plans.goal.new')} onClick={addGoal} />}>
      {open.length === 0 && closed.length === 0 ? (
        <Empty
          icon="target"
          title={t('plans.goals.emptyTitle')}
          text={t('plans.goals.emptyText')}
          action={{ label: t('plans.goals.emptyAction'), onClick: addGoal }}
          className="pt-20"
        />
      ) : (
        <>
          {open.length > 0 && (
            <Section title={t('plans.goals.open')}>
              <Group>
                <GoalsSummary setAside={setAside} due={due} planned={planned} />
                {open.map((v) => (
                  <GoalRow key={v.goal.id} view={v} onClick={() => openGoal(v.goal.id)} />
                ))}
              </Group>
            </Section>
          )}
          {closed.length > 0 && (
            <Section title={t('plans.goals.closed')}>
              <Group>
                {closed.map((v) => (
                  <GoalRow key={v.goal.id} view={v} onClick={() => openGoal(v.goal.id)} />
                ))}
              </Group>
            </Section>
          )}
        </>
      )}
    </Screen>
  )
}
