import { useMemo } from 'react'
import { Button, Card, Empty, IconButton, Screen, Section, useToday } from '@/ui'
import { useT } from '@/i18n'
import { nav } from '@/nav/nav'
import { useStore } from '@/store/store'
import { groupTrips } from './calc'
import { TripCard } from './parts'

const SHOWN = 3

/** The trips block on the Plans tab: what is happening now and what comes next. */
export function TripsSection() {
  const t = useT()
  const trips = useStore((s) => s.db.trips)
  const ref = useToday()
  const groups = useMemo(() => groupTrips(trips, ref), [trips, ref])
  const current = [...groups.ongoing, ...groups.upcoming]
  const shown = current.slice(0, SHOWN)

  return (
    <Section title={t('trips.title')} action={{ label: t('common.add'), onClick: () => nav.openSheet('trip') }}>
      {shown.length === 0 ? (
        <Card padded={false}>
          <Empty
            className="!py-7"
            icon="plane"
            title={t('trips.emptyTitle')}
            text={t('trips.emptyText')}
            action={{ label: t('trips.addTrip'), onClick: () => nav.openSheet('trip') }}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      )}
      {trips.length > shown.length && (
        <Button variant="ghost" full className="mt-2" onClick={() => nav.push('trips')}>
          {t('trips.seeAll')}
        </Button>
      )}
    </Section>
  )
}

/** Every trip: now, upcoming, past. */
export function TripsScreen() {
  const t = useT()
  const trips = useStore((s) => s.db.trips)
  const ref = useToday()
  const groups = useMemo(() => groupTrips(trips, ref), [trips, ref])

  return (
    <Screen
      pushed
      title={t('trips.title')}
      right={<IconButton icon="plus" label={t('trips.addTrip')} tone="primary" size={24} onClick={() => nav.openSheet('trip')} />}
    >
      {trips.length === 0 ? (
        <Empty
          icon="plane"
          title={t('trips.emptyTitle')}
          text={t('trips.emptyText')}
          action={{ label: t('trips.addTrip'), onClick: () => nav.openSheet('trip') }}
        />
      ) : (
        (['ongoing', 'upcoming', 'past'] as const).map(
          (key) =>
            groups[key].length > 0 && (
              <Section key={key} title={t(`trips.${key}`)}>
                <div className="space-y-3">
                  {groups[key].map((trip) => (
                    <TripCard key={trip.id} trip={trip} />
                  ))}
                </div>
              </Section>
            ),
        )
      )}
    </Screen>
  )
}
