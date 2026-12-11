import { Button, ColorPicker, Sheet } from '@/ui'
import { useT } from '@/i18n'
import type { ColorSlot } from '@/lib/types'
import { useStore } from '@/store/store'
import type { SheetProps } from '@/nav/nav'

/** Picks the colour mark of a note, or takes it away. */
export function NoteColorSheet({ id, onClose }: { id: string } & SheetProps) {
  const t = useT()
  const color = useStore((s) => s.db.notes.find((n) => n.id === id)?.color)

  const set = (next: ColorSlot | undefined) => {
    useStore.getState().update('notes', id, { color: next })
    onClose()
  }

  return (
    <Sheet title={t('common.color')} onClose={onClose}>
      {/* Slot 0 does not exist, so nothing is marked when the note has no colour. */}
      <ColorPicker value={(color ?? 0) as ColorSlot} onChange={set} />
      <Button variant="secondary" full className="mt-3" disabled={!color} onClick={() => set(undefined)}>
        {t('notes.noColor')}
      </Button>
    </Sheet>
  )
}
