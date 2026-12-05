import { groupRows, groupSystems, type Row, type System } from './rows'
import type { ClassifiedItem, Song, SongSection } from './types'

type Item = ClassifiedItem

const VERSE_MARKER = /^(\d+)\.(\s+|$)/
const CHORUS_MARKER = /^ĐK\s*[.:]?\s*/
const ELLIPSIS = /\s*(\.{3}|…)\s*$/
const PUNCTUATION_ONLY = /^[,.!?:;]+$/

/**
 * Rebuild a song's lyrics from classified PDF items.
 *
 * Sheet music prints verses stacked: in each line of music (system), row k holds verse k.
 * Text printed on only one row (e.g. a shared ending) is sung in every verse. The chorus starts
 * at the `ĐK` marker, possibly mid-row. A chorus printed on several rows is sung as passes
 * (row 1 everywhere, then row 2: 1st/2nd endings). An italic row under a non-italic chorus is a
 * harmony line and is dropped.
 */
export function buildSong(items: ClassifiedItem[]): Song {
  const lyrics = items.filter((i) => i.kind === 'lyric')
  const fontSize = lyrics[0]?.size ?? 12
  const systems = groupSystems(groupRows(lyrics), fontSize)
  const verseCount = countVerses(lyrics, systems)

  const verses: Item[][] = Array.from({ length: verseCount }, () => [])
  const chorusSystems: Array<System<Item>> = []
  let inChorus = false
  let chorusFirst: boolean | undefined

  for (const system of systems) {
    if (inChorus && hasVerseMarker(system)) inChorus = false

    if (inChorus) {
      chorusSystems.push(system)
      continue
    }

    const marker = findChorusMarker(system)
    if (!marker) {
      chorusFirst ??= false
      addVerseSystem(system, verses)
      continue
    }

    const before = clip(system, (i) => i.x < marker.x)
    const after = clip(system, (i) => i.x >= marker.x)
    if (before.length > 0) {
      chorusFirst ??= false
      addVerseSystem(before, verses)
    }
    chorusFirst ??= true
    chorusSystems.push(after)
    inChorus = true
  }

  const verseSections: SongSection[] = verses
    .map((tokens, k) => ({ kind: 'verse' as const, number: k + 1, text: joinTokens(tokens) }))
    .filter((s) => s.text !== '')
  const chorusText = joinTokens(chorusTokens(chorusSystems))
  const chorus: SongSection[] = chorusText ? [{ kind: 'chorus', text: chorusText }] : []

  return {
    title: uniqueText(items, 'title'),
    author: cleanAuthor(uniqueText(items, 'author')),
    sections: chorusFirst ? [...chorus, ...verseSections] : [...verseSections, ...chorus],
  }
}

/** Drop trailing punctuation (`Mi Trầm.` → `Mi Trầm`); inner periods such as `Lm.` stay. */
export function cleanAuthor(author: string): string {
  return author.trim().replace(/[\s.,;:]+$/u, '')
}

function uniqueText(items: Item[], kind: Item['kind']): string {
  return [...new Set(items.filter((i) => i.kind === kind).map((i) => i.str.trim()))].join(' ')
}

function countVerses(lyrics: Item[], systems: Array<System<Item>>): number {
  const numbers = lyrics.map((i) => VERSE_MARKER.exec(i.str.trim())?.[1]).filter(Boolean)
  if (numbers.length > 0) return Math.max(...numbers.map(Number))
  return Math.max(1, ...systems.map((s) => s.length))
}

function hasVerseMarker(system: System<Item>): boolean {
  return system.some((row) => VERSE_MARKER.test(row.items[0]?.str.trim() ?? ''))
}

function findChorusMarker(system: System<Item>): Item | undefined {
  for (const row of system) {
    const found = row.items.find((i) => CHORUS_MARKER.test(i.str.trim()))
    if (found) return found
  }
  return undefined
}

/** Keep only the items matching `keep`; drop rows that end up empty. */
function clip(system: System<Item>, keep: (i: Item) => boolean): System<Item> {
  return system
    .map((row) => ({ y: row.y, items: row.items.filter(keep) }))
    .filter((row) => row.items.length > 0)
}

function overlaps(a: Item, b: Item): boolean {
  const pad = a.size * 0.3
  return b.x <= a.x + a.width + pad && b.x + b.width >= a.x - pad
}

/** Row k → verse k. Items with no counterpart on any other row are shared by every verse. */
function addVerseSystem(system: System<Item>, verses: Item[][]): void {
  if (system.length === 1) {
    for (const verse of verses) verse.push(...(system[0]?.items ?? []))
    return
  }
  const shared: Item[] = []
  const own: Item[][] = system.map(() => [])
  system.forEach((row, r) => {
    for (const item of row.items) {
      const alone = system.every((other, o) => o === r || !other.items.some((x) => overlaps(item, x)))
      if (alone) shared.push(item)
      else own[r]?.push(item)
    }
  })
  verses.forEach((verse, k) => {
    const mine = own[Math.min(k, own.length - 1)] ?? []
    verse.push(...[...mine, ...shared].sort((a, b) => a.x - b.x))
  })
}

function chorusTokens(systems: Array<System<Item>>): Item[] {
  const cleaned = systems.map(dropHarmony)
  const passes = Math.max(1, ...cleaned.map((s) => s.length))
  if (passes === 1) return cleaned.flatMap((s) => s.flatMap((row) => row.items))

  // Single-row systems before the first multi-row system lead into pass 1 (pickup);
  // those after the last one belong to the final pass (2nd ending).
  const firstMulti = cleaned.findIndex((s) => s.length > 1)
  const lastMulti = cleaned.length - 1 - [...cleaned].reverse().findIndex((s) => s.length > 1)
  const tokens: Item[] = []
  for (let p = 0; p < passes; p++) {
    cleaned.forEach((system, i) => {
      if (system.length > 1) tokens.push(...(system[p]?.items ?? []))
      else if (i < firstMulti && p === 0) tokens.push(...(system[0]?.items ?? []))
      else if (i > lastMulti && p === passes - 1) tokens.push(...(system[0]?.items ?? []))
    })
  }
  return tokens
}

/** Drop italic rows under a non-italic first row: a second voice, not a second pass. */
function dropHarmony(system: System<Item>): System<Item> {
  const mainItalic = isItalic(system[0])
  return system.filter((row, i) => i === 0 || mainItalic || !isItalic(row))
}

function isItalic(row: Row<Item> | undefined): boolean {
  return !!row && row.items.length > 0 && row.items.every((i) => i.italic)
}

/** Clean markers, ellipses and underscores; join words; attach punctuation to the word before. */
function joinTokens(items: Item[]): string {
  const words: string[] = []
  for (const item of items) {
    const word = item.str
      .trim()
      .replace(CHORUS_MARKER, '')
      .replace(VERSE_MARKER, '')
      .replace(ELLIPSIS, '')
      .replace(/_+/g, '')
      .trim()
    if (word === '' || /^\d+\.$/.test(word)) continue
    if (PUNCTUATION_ONLY.test(word) && words.length > 0) words[words.length - 1] += word
    else words.push(word)
  }
  return words.join(' ').replace(/\s+/g, ' ').trim()
}
