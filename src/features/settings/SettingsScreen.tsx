import { useEffect, useRef, useState } from 'react'
import { Button, confirmDialog, Field, Group, IconTile, Row, Screen, Section, Segmented, Select, toast, Toggle } from '@/ui'
import { useT } from '@/i18n'
import { CURRENCIES } from '@/lib/money'
import { formatDate, toISO } from '@/lib/dates'
import { COLLECTIONS, type Lang, type ThemePref } from '@/lib/types'
import { rebaseRates } from '@/store/defaults'
import { useStore } from '@/store/store'
import { nav } from '@/nav/nav'
import { isNative } from '@/native/platform'
import { biometry, hasPin, verifyBiometric } from '@/native/lock'
import { exportBackup, exportCsv, readBackup } from '@/native/backup'
import { notificationsAllowed, requestNotifications } from '@/native/notifications'
import { haptic } from '@/native/haptics'

declare const __APP_VERSION__: string

export function SettingsScreen() {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const setSettings = useStore((s) => s.setSettings)
  const fileRef = useRef<HTMLInputElement>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const date = (ms: number) => formatDate(toISO(new Date(ms)), settings.lang, { year: true })

  const setBase = (code: string) => {
    if (code === settings.baseCurrency) return
    setSettings({
      baseCurrency: code,
      currencies: [code, ...settings.currencies.filter((c) => c !== code)],
      rates: rebaseRates(settings.rates, code),
    })
  }

  const toggleLock = async (on: boolean) => {
    if (!on) {
      // Turning the lock off is itself protected in the installed app.
      if (isNative && !(await verifyBiometric(t('setup.unlockReason')))) return
      return setSettings({ lockEnabled: false })
    }
    if (isNative) {
      if (await verifyBiometric(t('setup.unlockReason'))) setSettings({ lockEnabled: true })
      else if ((await biometry()) === 'none') toast(t('settings.lockUnavailable'), { tone: 'error' })
      return
    }
    if (hasPin()) setSettings({ lockEnabled: true })
    else nav.openSheet('settings.pin', { enable: true })
  }

  const toggleNotifications = async (on: boolean) => {
    if (!on) return setSettings({ notifications: false })
    if (!isNative) return toast(t('settings.notificationsWeb'))
    const ok = (await notificationsAllowed()) || (await requestNotifications())
    if (!ok) return toast(t('settings.notificationsDenied'), { tone: 'error', duration: 5000 })
    setSettings({ notifications: true })
  }

  const doExport = async () => {
    setBusy(true)
    try {
      if (await exportBackup()) {
        haptic('success')
        toast(t('settings.exported'), { tone: 'success' })
      }
    } catch {
      toast(t('common.error'), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const doImport = async (file: File) => {
    try {
      const backup = await readBackup(file)
      const n = COLLECTIONS.reduce((sum, c) => sum + (c === 'categories' ? 0 : (backup.data[c]?.length ?? 0)), 0)
      const ok = await confirmDialog({
        title: t('settings.importConfirmTitle'),
        text: t('settings.importConfirmText', { date: date(backup.exportedAt), n }),
        confirmLabel: t('settings.importConfirm'),
        destructive: true,
      })
      if (!ok) return
      useStore.getState().importBackup(backup)
      haptic('success')
      toast(t('settings.imported'), { tone: 'success' })
    } catch {
      toast(t('settings.importBad'), { tone: 'error' })
    }
  }

  const wipe = async () => {
    const first = await confirmDialog({ title: t('settings.wipeTitle'), text: t('settings.wipeText'), confirmLabel: t('common.continue'), destructive: true })
    if (!first) return
    const second = await confirmDialog({ title: t('settings.wipeAgainTitle'), text: t('settings.wipeAgainText'), confirmLabel: t('settings.wipeConfirm'), destructive: true })
    if (!second) return
    await useStore.getState().wipe()
    nav.popToRoot()
    toast(t('settings.wiped'))
  }

  return (
    <Screen title={t('settings.title')} pushed>
      <Section title={t('settings.general')}>
        <Field label={t('settings.language')}>
          <Segmented<Lang>
            value={settings.lang}
            onChange={(lang) => setSettings({ lang })}
            options={[
              { value: 'ro', label: 'Română' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Field>
        <Field label={t('settings.theme')}>
          <Segmented<ThemePref>
            value={settings.theme}
            onChange={(theme) => setSettings({ theme })}
            options={(['system', 'light', 'dark'] as ThemePref[]).map((v) => ({ value: v, label: t(`settings.theme.${v}`) }))}
          />
        </Field>
        <Group className="mt-4">
          <Toggle label={t('settings.weekMonday')} checked={settings.weekStartsMonday} onChange={(v) => setSettings({ weekStartsMonday: v })} />
          {isNative && <Toggle label={t('settings.haptics')} checked={settings.haptics} onChange={(v) => setSettings({ haptics: v })} />}
        </Group>
      </Section>

      <Section title={t('settings.money')}>
        <Field label={t('settings.baseCurrency')} hint={t('settings.baseCurrencyHint')}>
          <Select value={settings.baseCurrency} onChange={setBase} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} · ${c.name[settings.lang]}` }))} />
        </Field>
        <Group className="mt-4">
          <Row icon={<IconTile icon="coins" color={4} />} title={t('settings.currencies')} right={<span className="text-subhead text-ink-3">{settings.currencies.join(', ')}</span>} chevron onClick={() => nav.openSheet('settings.currencies')} />
          <Row
            icon={<IconTile icon="trend" color={3} />}
            title={t('settings.rates')}
            subtitle={settings.ratesUpdatedAt ? t('settings.ratesUpdated', { date: date(settings.ratesUpdatedAt) }) : t('settings.ratesNever')}
            chevron
            onClick={() => nav.openSheet('settings.rates')}
          />
          <Row icon={<IconTile icon="gauge" color={1} />} title={t('settings.budget')} chevron onClick={() => nav.push('budget')} />
          <Row icon={<IconTile icon="tag" color={5} />} title={t('settings.categories')} chevron onClick={() => nav.push('categories')} />
          <Row icon={<IconTile icon="wallet" color={7} />} title={t('settings.accounts')} chevron onClick={() => nav.push('accounts')} />
        </Group>
      </Section>

      <Section title={t('settings.security')}>
        <Group>
          <Toggle
            icon={<IconTile icon="lock" tone="primary" />}
            label={t('settings.lock')}
            hint={isNative ? t('settings.lockHintNative') : t('settings.lockHintWeb')}
            checked={settings.lockEnabled}
            onChange={toggleLock}
          />
          {settings.lockEnabled && !isNative && <Row title={t('settings.pinChange')} chevron onClick={() => nav.openSheet('settings.pin')} />}
          <Toggle
            icon={<IconTile icon="eyeoff" tone="neutral" />}
            label={t('settings.hideAmounts')}
            hint={t('settings.hideAmountsHint')}
            checked={settings.hideAmounts}
            onChange={(v) => setSettings({ hideAmounts: v })}
          />
        </Group>
        {settings.lockEnabled && (
          <Field label={t('settings.lockAfter')}>
            <Select
              value={settings.lockAfterMinutes}
              onChange={(v) => setSettings({ lockAfterMinutes: v })}
              options={[0, 1, 5, 15].map((v) => ({ value: v, label: t(`settings.lockAfter.${v}`) }))}
            />
          </Field>
        )}
      </Section>

      <Section title={t('settings.notifications')}>
        <Group>
          <Toggle
            icon={<IconTile icon="bell" color={2} />}
            label={t('settings.notifications')}
            hint={isNative ? t('settings.notificationsHint') : t('settings.notificationsWeb')}
            checked={settings.notifications}
            onChange={toggleNotifications}
          />
        </Group>
      </Section>

      <Section title={t('settings.data')}>
        <p className="mb-3 px-1 text-footnote text-ink-3">{t('settings.dataText')}</p>
        <Button size="lg" full icon="download" disabled={busy} onClick={doExport}>
          {t('settings.export')}
        </Button>
        <p className="mt-2 px-1 text-footnote text-ink-3">
          {settings.lastBackupAt ? t('settings.lastBackup', { date: date(settings.lastBackupAt) }) : t('settings.neverBackup')}. {t('settings.exportHint')}
        </p>
        <Group className="mt-4">
          <Row icon={<IconTile icon="upload" tone="neutral" />} title={t('settings.import')} chevron onClick={() => fileRef.current?.click()} />
          <Row icon={<IconTile icon="file" tone="neutral" />} title={t('settings.csv')} subtitle={t('settings.csvHint')} chevron onClick={() => exportCsv().catch(() => toast(t('common.error'), { tone: 'error' }))} />
          <Row icon={<IconTile icon="shield" tone="neutral" />} title={t('settings.snapshots')} chevron onClick={() => nav.openSheet('settings.snapshots')} />
        </Group>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void doImport(file)
          }}
        />
        <Button variant="danger" full icon="trash" className="mt-4" onClick={wipe}>
          {t('settings.wipe')}
        </Button>
      </Section>

      <Section title={t('settings.about')}>
        <Group>
          <Row title={t('settings.version')} right={<span className="text-subhead text-ink-3">{__APP_VERSION__}</span>} />
          <Row
            title={t('settings.storage')}
            subtitle={
              isNative
                ? t('settings.storageNative')
                : `${t('settings.storageWeb')}${persisted === null ? '' : ` · ${t(persisted ? 'settings.storagePersisted' : 'settings.storageBestEffort')}`}`
            }
          />
        </Group>
        <p className="mt-3 px-1 text-footnote text-ink-3">{t('settings.privacy')}</p>
      </Section>
    </Screen>
  )
}
