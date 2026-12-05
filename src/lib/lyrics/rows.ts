import type { PdfItem } from './types'

export interface Row<T extends PdfItem = PdfItem> {
  y: number
  /** Items sorted left to right. */
  items: T[]
}

/** A line of music: the lyric rows printed under one staff (one row per stacked verse). */
export type System<T extends PdfItem = PdfItem> = Array<Row<T>>

/** Group items into rows by baseline (top to bottom); `tolerance` absorbs baseline jitter. */
export function groupRows<T extends PdfItem>(items: T[], tolerance = 3): Array<Row<T>> {
  const sorted = [...items].sort((a, b) => b.y - a.y)
  const rows: Array<Row<T>> = []
  for (const item of sorted) {
    const row = rows.at(-1)
    if (row && Math.abs(row.y - item.y) <= tolerance) row.items.push(item)
    else rows.push({ y: item.y, items: [item] })
  }
  for (const row of rows) row.items.sort((a, b) => a.x - b.x)
  return rows
}

/**
 * Group rows into systems. Stacked verse rows sit about one line apart; the gap to the next
 * line of music is much larger (staff + chords), so `gapFactor × font size` separates them.
 */
export function groupSystems<T extends PdfItem>(
  rows: Array<Row<T>>,
  fontSize: number,
  gapFactor = 2.2,
): Array<System<T>> {
  const systems: Array<System<T>> = []
  let prev: Row<T> | undefined
  for (const row of rows) {
    const current = systems.at(-1)
    if (current && prev && prev.y - row.y <= gapFactor * fontSize) current.push(row)
    else systems.push([row])
    prev = row
  }
  return systems
}
