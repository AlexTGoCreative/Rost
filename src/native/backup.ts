import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { today } from '@/lib/dates'
import type { BackupFile } from '@/lib/types'
import { isBackupFile, useStore } from '@/store/store'
import { getT } from '@/i18n'
import { isNative } from './platform'

const AUTO_FILE = 'rost-backup-latest.json'

/** Hands a text file to the share sheet (installed app) or downloads it (browser). */
async function deliver(name: string, text: string, mime: string): Promise<void> {
  if (isNative) {
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [res.uri] })
    return
  }
  const blob = new Blob([text], { type: mime })
  const file = new File([blob], name, { type: mime })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') throw e
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Exports everything as one JSON file. Returns false if the user cancelled. */
export async function exportBackup(): Promise<boolean> {
  const { exportBackup: build, setSettings } = useStore.getState()
  const file = build()
  try {
    await deliver(`rost-backup-${today()}.json`, JSON.stringify(file), 'application/json')
  } catch (e) {
    const name = (e as { name?: string; message?: string })?.name ?? ''
    const msg = (e as { message?: string })?.message ?? ''
    if (name === 'AbortError' || /cancel/i.test(msg)) return false
    throw e
  }
  setSettings({ lastBackupAt: Date.now() })
  return true
}

export async function readBackup(file: File): Promise<BackupFile> {
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('not-json')
  }
  if (!isBackupFile(parsed)) throw new Error('not-backup')
  return parsed
}

/** Transactions as a spreadsheet-friendly CSV (semicolon separated, UTF-8 with BOM). */
export async function exportCsv(): Promise<boolean> {
  const { db, settings } = useStore.getState()
  const t = getT(settings.lang)
  const cat = new Map(db.categories.map((c) => [c.id, c.name ?? t(`common.cat.${c.key}`)]))
  const acc = new Map(db.accounts.map((a) => [a.id, a.name]))
  // Plain numbers, so a spreadsheet reads them as numbers: 1250,50 or 1250.50.
  const plain = (minor: number) => (minor / 100).toFixed(2).replace('.', settings.lang === 'ro' ? ',' : '.')
  const esc = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = [t('common.date'), t('settings.csvType'), t('common.amount'), t('common.currency'), t('common.category'), t('common.account'), t('common.note')]
  const rows = [...db.transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((x) =>
      [
        x.date,
        t(`common.${x.type}`),
        plain(x.type === 'expense' ? -x.amount : x.amount),
        x.currency,
        x.type === 'transfer' ? (acc.get(x.toAccountId ?? '') ?? '') : (cat.get(x.categoryId ?? '') ?? ''),
        acc.get(x.accountId) ?? '',
        x.note ?? '',
      ]
        .map(esc)
        .join(';'),
    )
  try {
    await deliver(`rost-${today()}.csv`, '﻿' + [head.join(';'), ...rows].join('\r\n'), 'text/csv')
  } catch (e) {
    const name = (e as { name?: string })?.name ?? ''
    const msg = (e as { message?: string })?.message ?? ''
    if (name === 'AbortError' || /cancel/i.test(msg)) return false
    throw e
  }
  return true
}

/**
 * Installed app only: keeps a copy of the data in the app's Documents folder,
 * refreshed whenever the app goes to the background. The file shows up in the
 * Files app under "On My iPhone" and is included in iPhone backups.
 */
export async function writeAutoBackup(): Promise<void> {
  if (!isNative) return
  const { db, exportBackup: build } = useStore.getState()
  const hasData = db.transactions.length + db.notes.length + db.tasks.length + db.goals.length + db.events.length > 0
  if (!hasData) return
  try {
    await Filesystem.writeFile({
      path: AUTO_FILE,
      data: JSON.stringify(build()),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    })
  } catch {
    // Best effort.
  }
}

/** Installed app only: reads the automatic copy, if there is one. */
export async function readAutoBackup(): Promise<BackupFile | null> {
  if (!isNative) return null
  try {
    const res = await Filesystem.readFile({ path: AUTO_FILE, directory: Directory.Documents, encoding: Encoding.UTF8 })
    const parsed = JSON.parse(typeof res.data === 'string' ? res.data : await res.data.text())
    return isBackupFile(parsed) ? parsed : null
  } catch {
    return null
  }
}
