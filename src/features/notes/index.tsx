import { useRef, useState, type ComponentType } from 'react'
import { Screen, Segmented } from '@/ui'
import { useT } from '@/i18n'
import { TasksView } from './TasksView'
import { NotesView } from './NotesView'
import { NoteScreen } from './NoteScreen'
import { NoteColorSheet } from './NoteColorSheet'
import { TaskSheet } from './TaskSheet'

type View = 'tasks' | 'notes'

/** The last segment shown, so it is still there after a visit to another tab. */
let lastView: View = 'tasks'

export function NotesScreen() {
  const t = useT()
  const [view, setView] = useState<View>(lastView)
  const body = useRef<HTMLDivElement>(null)
  return (
    <Screen
      title={t('common.tab.notes')}
      sticky={
        <Segmented<View>
          value={view}
          onChange={(v) => {
            lastView = v
            setView(v)
            // Each list starts from its top, not from where the other one was scrolled to.
            body.current?.closest('.scroll-y')?.scrollTo(0, 0)
          }}
          options={[
            { value: 'tasks', label: t('notes.seg.tasks') },
            { value: 'notes', label: t('notes.seg.notes') },
          ]}
        />
      }
    >
      <div ref={body}>{view === 'tasks' ? <TasksView /> : <NotesView />}</div>
    </Screen>
  )
}

export const routes: Record<string, ComponentType<any>> = { note: NoteScreen }
export const sheets: Record<string, ComponentType<any>> = { task: TaskSheet, 'notes.color': NoteColorSheet }
