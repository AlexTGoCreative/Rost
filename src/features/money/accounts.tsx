import { useMemo, useState } from 'react'
import {
  AmountInput,
  Badge,
  Button,
  Card,
  confirmDelete,
  cx,
  Empty,
  Field,
  Group,
  IconButton,
  IconTile,
  Money,
  Row,
  Screen,
  Section,
  Segmented,
  Select,
  Sheet,
  TextInput,
  toast,
  Toggle,
  useCurrencyOptions,
} from '@/ui'
import { useT } from '@/i18n'
import type { Account, AccountType, Currency } from '@/lib/types'
import { useStore } from '@/store/store'
import { accountBalance, totalBalance } from '@/store/finance'
import { removeAccount } from '@/store/actions'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { ACCOUNT_ICON, Block } from './shared'

// ---------------------------------------------------------------- screen

export function AccountsScreen() {
  const t = useT()
  const db = useStore((s) => s.db)
  const settings = useStore((s) => s.settings)

  const rows = useMemo(
    () => db.accounts.map((account) => ({ account, balance: accountBalance(db, account, settings) })),
    [db, settings],
  )
  const total = useMemo(() => totalBalance(db, settings), [db, settings])
  const open = rows.filter((r) => !r.account.archived)
  const archived = rows.filter((r) => r.account.archived)

  const row = ({ account, balance }: { account: Account; balance: number }) => (
    <Row
      key={account.id}
      icon={<IconTile icon={ACCOUNT_ICON[account.type]} tone={account.archived ? 'neutral' : 'primary'} />}
      title={
        <span className="flex items-center gap-2">
          <span className="min-w-0 truncate">{account.name}</span>
          {settings.defaultAccountId === account.id && !account.archived && (
            <Badge tone="primary" className="shrink-0">
              {t('money.defaultBadge')}
            </Badge>
          )}
        </span>
      }
      subtitle={`${t(`common.account.${account.type}`)} · ${account.currency}`}
      right={<Money amount={balance} currency={account.currency} className={cx(balance < 0 && 'text-negative')} />}
      chevron
      onClick={() => nav.openSheet('account', { id: account.id })}
    />
  )

  return (
    <Screen
      pushed
      title={t('money.accounts')}
      right={<IconButton icon="plus" tone="primary" size={24} label={t('money.addAccount')} onClick={() => nav.openSheet('account')} />}
    >
      {db.accounts.length === 0 ? (
        <Card padded={false}>
          <Empty
            icon="wallet"
            title={t('money.noAccounts')}
            text={t('money.noAccountsText')}
            action={{ label: t('money.addAccount'), onClick: () => nav.openSheet('account') }}
          />
        </Card>
      ) : (
        <>
          <Card>
            <p className="text-footnote text-ink-3">{t('money.totalAll')}</p>
            <Money
              amount={total}
              className={cx('mt-0.5 block text-large font-bold tracking-tight', total < 0 ? 'text-negative' : 'text-ink')}
            />
          </Card>

          {open.length > 0 && (
            <Section>
              <Group>{open.map(row)}</Group>
            </Section>
          )}

          {archived.length > 0 && (
            <Section title={t('money.archivedGroup')}>
              <Group>{archived.map(row)}</Group>
            </Section>
          )}

          <Button variant="soft" full icon="plus" className="mt-5" onClick={() => nav.openSheet('account')}>
            {t('money.addAccount')}
          </Button>
        </>
      )}
    </Screen>
  )
}

// ---------------------------------------------------------------- sheet

export function AccountSheet({ id, onClose }: { id?: string } & SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const [existing] = useState(() => (id ? useStore.getState().db.accounts.find((a) => a.id === id) : undefined))
  const [first] = useState(() => useStore.getState().db.accounts.every((a) => a.archived))

  const [name, setName] = useState(existing?.name ?? '')
  const [type, setType] = useState<AccountType>(existing?.type ?? 'card')
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? settings.baseCurrency)
  const [initialBalance, setInitialBalance] = useState(existing?.initialBalance ?? 0)
  const [isDefault, setIsDefault] = useState(existing ? settings.defaultAccountId === existing.id : first)
  const [error, setError] = useState<string>()
  const currencyOptions = useCurrencyOptions(currency)

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError(t('common.required'))
      haptic('error')
      return
    }
    const { add, update, setSettings } = useStore.getState()
    const row = { name: trimmed, type, currency, initialBalance }
    const saved = existing ? existing.id : add('accounts', row).id
    if (existing) update('accounts', existing.id, row)
    if (isDefault) setSettings({ defaultAccountId: saved })
    else if (settings.defaultAccountId === saved) setSettings({ defaultAccountId: undefined })
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing || !(await confirmDelete())) return
    const result = removeAccount(existing.id)
    const { settings: s, setSettings } = useStore.getState()
    if (s.defaultAccountId === existing.id) setSettings({ defaultAccountId: undefined })
    if (result === 'archived') toast(t('common.archived'))
    onClose()
  }

  const restore = () => {
    if (!existing) return
    useStore.getState().update('accounts', existing.id, { archived: false })
    haptic('success')
    onClose()
  }

  return (
    <Sheet
      title={existing ? t('money.editAccount') : t('money.newAccount')}
      onClose={onClose}
      action={{ label: t('common.save'), onClick: save }}
    >
      <Field label={t('common.name')} error={error}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            if (error && v.trim()) setError(undefined)
          }}
          placeholder={t('money.accountNamePlaceholder')}
          autoFocus={!existing}
          autoCapitalize="words"
          maxLength={40}
        />
      </Field>

      <Block label={t('money.accountType')}>
        <Segmented<AccountType>
          value={type}
          onChange={setType}
          options={[
            { value: 'card', label: t('common.account.card') },
            { value: 'cash', label: t('common.account.cash') },
            { value: 'savings', label: t('common.account.savings') },
          ]}
        />
      </Block>

      <Field label={t('common.currency')}>
        <Select value={currency} onChange={setCurrency} options={currencyOptions} />
      </Field>

      <Field label={t('money.initialBalance')} hint={t('money.initialBalanceHint')}>
        <AmountInput value={initialBalance} onChange={setInitialBalance} currency={currency} />
      </Field>

      {!existing?.archived && (
        <Group className="mt-5">
          <Toggle checked={isDefault} onChange={setIsDefault} label={t('money.defaultAccount')} hint={t('money.defaultAccountHint')} />
        </Group>
      )}

      {existing?.archived && (
        <Button variant="soft" full className="mt-6" onClick={restore}>
          {t('money.restore')}
        </Button>
      )}
      {existing && !existing.archived && (
        <Button variant="danger" full icon="trash" className="mt-4" onClick={remove}>
          {t('common.delete')}
        </Button>
      )}
    </Sheet>
  )
}
