import { useState } from 'react'
import {
  AmountInput,
  Button,
  Card,
  ColorPicker,
  confirmDelete,
  Empty,
  Field,
  Group,
  IconButton,
  IconPicker,
  IconTile,
  Money,
  Row,
  Screen,
  Section,
  Segmented,
  Sheet,
  TextInput,
  toast,
  useCategoryName,
} from '@/ui'
import { useT } from '@/i18n'
import type { Category, CategoryKind, ColorSlot } from '@/lib/types'
import { useStore } from '@/store/store'
import { removeCategory } from '@/store/actions'
import { nav, type SheetProps } from '@/nav/nav'
import { haptic } from '@/native/haptics'
import { Block, HIT } from './shared'

// ---------------------------------------------------------------- screen

export function CategoriesScreen() {
  const t = useT()
  const categories = useStore((s) => s.db.categories)
  const catName = useCategoryName()
  const [kind, setKind] = useState<CategoryKind>('expense')

  const list = categories.filter((c) => c.kind === kind).sort((a, b) => a.order - b.order)
  const open = list.filter((c) => !c.archived)
  const archived = list.filter((c) => c.archived)
  const add = () => nav.openSheet('category', { kind })

  return (
    <Screen
      pushed
      title={t('money.categories')}
      right={<IconButton icon="plus" tone="primary" size={24} label={t('money.addCategory')} onClick={add} />}
      sticky={
        <Segmented<CategoryKind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'expense', label: t('money.expenses') },
            { value: 'income', label: t('money.incomes') },
          ]}
        />
      }
    >
      {open.length === 0 ? (
        <Card padded={false}>
          <Empty
            icon="tag"
            title={t('money.noCategories')}
            text={t('money.noCategoriesText')}
            action={{ label: t('money.addCategory'), onClick: add }}
          />
        </Card>
      ) : (
        <Group>
          {open.map((c) => (
            <Row
              key={c.id}
              icon={<IconTile icon={c.icon} color={c.color} />}
              title={catName(c.id)}
              right={c.budget ? <Money amount={c.budget} decimals="never" /> : undefined}
              rightSub={c.budget ? t('money.aMonth') : undefined}
              chevron
              onClick={() => nav.openSheet('category', { id: c.id })}
            />
          ))}
        </Group>
      )}

      {open.length > 0 && (
        <Button variant="soft" full icon="plus" className="mt-5" onClick={add}>
          {t('money.addCategory')}
        </Button>
      )}

      {archived.length > 0 && (
        <Section title={t('money.archivedGroup')}>
          <Group>
            {archived.map((c) => (
              <div key={c.id} className="flex min-h-[56px] items-center gap-3 py-2.5 pr-3 pl-4">
                <IconTile icon={c.icon} tone="neutral" />
                <span className="min-w-0 flex-1 truncate text-body text-ink-2">{catName(c.id)}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  className={HIT}
                  onClick={() => {
                    useStore.getState().update('categories', c.id, { archived: false })
                    haptic('success')
                  }}
                >
                  {t('money.restore')}
                </Button>
              </div>
            ))}
          </Group>
        </Section>
      )}
    </Screen>
  )
}

// ---------------------------------------------------------------- sheet

export function CategorySheet({ id, kind: kindProp, onClose }: { id?: string; kind?: CategoryKind } & SheetProps) {
  const t = useT()
  const settings = useStore((s) => s.settings)
  const [existing] = useState<Category | undefined>(() => (id ? useStore.getState().db.categories.find((c) => c.id === id) : undefined))
  const kind: CategoryKind = existing?.kind ?? kindProp ?? 'expense'
  // A built-in category shows its translated name until the user changes it.
  const builtInName = existing?.key ? t(`common.cat.${existing.key}`) : undefined

  const [name, setName] = useState(existing?.name ?? builtInName ?? '')
  const [icon, setIcon] = useState(existing?.icon ?? 'tag')
  const [color, setColor] = useState<ColorSlot>(
    () => existing?.color ?? (((useStore.getState().db.categories.length % 8) + 1) as ColorSlot),
  )
  const [budget, setBudget] = useState(existing?.budget ?? 0)
  const [error, setError] = useState<string>()

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError(t('common.required'))
      haptic('error')
      return
    }
    const { db, add, update } = useStore.getState()
    const patch = {
      name: builtInName !== undefined && trimmed === builtInName ? undefined : trimmed,
      icon,
      color,
      budget: kind === 'expense' && budget > 0 ? budget : undefined,
    }
    if (existing) {
      update('categories', existing.id, patch)
    } else {
      const order = db.categories.reduce((max, c) => Math.max(max, c.order), -1) + 1
      add('categories', { ...patch, kind, order })
    }
    haptic('success')
    onClose()
  }

  const remove = async () => {
    if (!existing || !(await confirmDelete())) return
    if (removeCategory(existing.id) === 'archived') toast(t('common.archived'))
    onClose()
  }

  const restore = () => {
    if (!existing) return
    useStore.getState().update('categories', existing.id, { archived: false })
    haptic('success')
    onClose()
  }

  return (
    <Sheet
      title={existing ? t('money.editCategory') : t('money.newCategory')}
      onClose={onClose}
      action={{ label: t('common.save'), onClick: save }}
    >
      <div className="flex flex-col items-center pt-1 pb-2">
        <IconTile icon={icon} color={color} size="lg" className="!h-16 !w-16 !rounded-[20px]" />
        <p className="mt-2 text-footnote text-ink-3">{t(kind === 'expense' ? 'common.expense' : 'common.income')}</p>
      </div>

      <Field label={t('common.name')} error={error}>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            if (error && v.trim()) setError(undefined)
          }}
          placeholder={t('money.categoryNamePlaceholder')}
          autoFocus={!existing}
          maxLength={30}
        />
      </Field>

      <Block label={t('common.icon')}>
        <IconPicker value={icon} onChange={setIcon} color={color} />
      </Block>

      <Block label={t('common.color')}>
        <ColorPicker value={color} onChange={setColor} />
      </Block>

      {kind === 'expense' && (
        <Field label={t('money.categoryBudget')} hint={t('money.categoryBudgetOptional')} optional>
          <AmountInput value={budget} onChange={setBudget} currency={settings.baseCurrency} />
        </Field>
      )}

      {existing?.archived && (
        <Button variant="soft" full className="mt-6" onClick={restore}>
          {t('money.restore')}
        </Button>
      )}
      {existing && !existing.archived && (
        <Button variant="danger" full icon="trash" className="mt-6" onClick={remove}>
          {t('common.delete')}
        </Button>
      )}
    </Sheet>
  )
}
