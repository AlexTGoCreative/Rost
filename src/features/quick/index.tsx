import type { ComponentType } from 'react'
import { QuickSheet } from './QuickSheet'

export const routes: Record<string, ComponentType<any>> = {}
export const sheets: Record<string, ComponentType<any>> = { quick: QuickSheet }
