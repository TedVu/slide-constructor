import { groupRows, groupSystems, type Row, type System } from './rows'
import { TEMPO } from './classify'
import { isAlwaysCapital } from './format'
import type { ClassifiedItem, Song, SongSection } from './types'

/** `echo`: a word of an echo line, written in parentheses. */
type Item = ClassifiedItem & { echo?: boolean }

const lowerFirst = (word: string): string => word.replace(/\p{L}/u, (c) => c.toLocaleLowerCase('vi'))

const VERSE_MARKER = /^(\d+)\.(\s+|$)/
/** `ĐK`, `ĐK.`, `ĐK:` and the lowercase `Đk:` some editors print. */
const CHORUS_MARKER = /^[ĐÐ][Kk](?=[\s.:]|$)\s*[.:]?\s*/u
const ELLIPSIS = /\s*(\.{3}|…)\s*$/
const PUNCTUATION_ONLY = /^[,.!?:;]+$/
/** A coda line starts with dots: `....Trời. (Guitare.....)` repeats the end of the song. */
const CODA = /^\s*(\.{2,}|…)/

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
  const lyrics = items.filter((i) => i.kind === 'lyric' && !TEMPO.test(i.str))
  const fontSize = lyrics[0]?.size ?? 12
  const rows = groupRows(lyrics).filter((row) => !CODA.test(row.items[0]?.str ?? ''))
  const systems = groupSystems(rows, fontSize)
  const numbered = lyrics.some((i) => VERSE_MARKER.test(i.str.trim()))
  const verseCount = countVerses(lyrics, systems)

  const verses: Item[][] = Array.from({ length: verseCount }, () => [])
  const chorusSystems: Array<System<Item>> = []
  let inChorus = false
  let chorusFirst: boolean | undefined
  // Numbered verses, no ĐK, and two or more lines of music before verse 1: those lines are the
  // chorus (Loài Người Ơi). A single line there is an intro sung in every verse.
  const leadLines = systems.findIndex(hasVerseMarker)
  const unmarkedChorus =
    numbered && !systems.some((s) => findChorusMarker(s)) && leadLines >= 2 && systems.slice(0, leadLines).every((s) => s.length === 1)
  let seenVerse = false

  /**
   * Add a chorus part. A song that opens with ĐK and has no verse numbers prints its verses
   * stacked after the chorus (`Vui Lên`): where several rows start, the chorus ends and the
   * verses begin. Returns false once the verses have begun.
   */
  const addChorus = (system: System<Item>): boolean => {
    const stackX = chorusFirst && !numbered ? stackStart(system) : undefined
    if (stackX === undefined) {
      chorusSystems.push(system)
      return true
    }
    const [top, ...lower] = system
    const head = clip(top ? [top] : [], (i) => i.x < stackX)
    if (head.length > 0) chorusSystems.push(head)
    addVerseSystem(clip(top ? [top] : [], (i) => i.x >= stackX).concat(lower), verses)
    return false
  }

  for (const system of systems) {
    if (inChorus && hasVerseMarker(system)) {
      inChorus = false
      // The chorus's endings can share the row with verse 1 (`Ngày và ... con ngóng chờ. 1. Xa
      // xôi`, Nguyện Mùa Vọng): what comes before the first verse number is still the chorus.
      const verseX = verseMarkerX(system)
      const tail = clip(system, (i) => i.x < verseX)
      if (tail.length > 0) {
        chorusSystems.push(tail)
        addVerseSystem(clip(system, (i) => i.x >= verseX), verses)
        continue
      }
    }

    if (inChorus) {
      inChorus = addChorus(system)
      continue
    }

    const marker = findChorusMarker(system)
    if (!marker && unmarkedChorus && !seenVerse && system.length === 1 && !hasVerseMarker(system)) {
      // Numbered verses but no ĐK: lines printed once before verse 1 are the chorus (Loài Người Ơi).
      chorusFirst ??= true
      chorusSystems.push(system)
      continue
    }
    if (hasVerseMarker(system)) seenVerse = true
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
    inChorus = addChorus(after)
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

/** Left edge of the leftmost verse number (`1.`) in a system. */
function verseMarkerX(system: System<Item>): number {
  const xs = system.flatMap((row) => row.items.filter((i) => VERSE_MARKER.test(i.str.trim())).map((i) => i.x))
  return Math.min(...xs)
}

function findChorusMarker(system: System<Item>): Item | undefined {
  for (const row of system) {
    const found = row.items.find((i) => CHORUS_MARKER.test(i.str.trim()))
    if (found) return found
  }
  return undefined
}

/** Where stacked rows start in a system (the left of its lower non-italic rows), if it has any. */
function stackStart(system: System<Item>): number | undefined {
  const lower = system.slice(1).filter((row) => !isItalic(row))
  if (lower.length === 0) return undefined
  return Math.min(...lower.map((row) => row.items[0]?.x ?? Infinity))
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
  const cleaned = systems.map(mergeEcho)
  const passes = Math.max(1, ...cleaned.map((s) => s.length))
  if (passes === 1) return cleaned.flatMap((s) => s.flatMap((row) => row.items))

  // Single-row systems before the first multi-row system lead into pass 1 (pickup);
  // those after the last one belong to the final pass (2nd ending), except words up to a
  // trailing "...": that is the end of the 1st ending leading back into the next pass
  // (`Ngày và ... con ngóng chờ.` → pass 1 ends `Ngày và`, the last pass ends `con ngóng chờ.`).
  const firstMulti = cleaned.findIndex((s) => s.length > 1)
  const lastMulti = cleaned.length - 1 - [...cleaned].reverse().findIndex((s) => s.length > 1)
  const tail = cleaned.slice(lastMulti + 1).flatMap((s) => s[0]?.items ?? [])
  const lead = tail.findLastIndex((i) => ELLIPSIS.test(i.str.trim())) + 1
  const tokens: Item[] = []
  for (let p = 0; p < passes; p++) {
    cleaned.forEach((system, i) => {
      if (system.length > 1) tokens.push(...(system[p]?.items ?? []))
      else if (i < firstMulti && p === 0) tokens.push(...(system[0]?.items ?? []))
    })
    if (p === 0) tokens.push(...tail.slice(0, lead))
    if (p === passes - 1) tokens.push(...tail.slice(lead))
  }
  return tokens
}

/**
 * Italic rows under a non-italic first row are an echo sung by another voice, not a second
 * pass. Their words go into the first row at their place (by x), marked so they are written
 * in parentheses: `thân lúa miến (gieo vào lòng đời) gieo vào lòng đời`.
 */
function mergeEcho(system: System<Item>): System<Item> {
  const [main, ...rest] = system
  if (!main || isItalic(main)) return system
  const echo = rest.filter(isItalic)
  if (echo.length === 0) return system
  const echoItems: Item[] = echo.flatMap((row) => row.items.map((i) => ({ ...i, echo: true })))
  const merged: Row<Item> = { y: main.y, items: [...main.items, ...echoItems].sort((a, b) => a.x - b.x) }
  return [merged, ...rest.filter((row) => !isItalic(row))]
}

function isItalic(row: Row<Item> | undefined): boolean {
  return !!row && row.items.length > 0 && row.items.every((i) => i.italic)
}

/**
 * A syllable hyphen printed at the start of the next syllable sorts after it (`Be lem -` at
 * x 90/121/123, Loài Người Ơi): put it back between the two syllables.
 */
function hyphensInPlace(items: Item[]): Item[] {
  const out = [...items]
  for (let k = 1; k < out.length; k++) {
    const [prev, cur] = [out[k - 1]!, out[k]!]
    if (cur.str.trim() === '-' && prev.str.trim() !== '-' && Math.abs(cur.x - prev.x) < cur.size * 0.3) {
      out[k - 1] = cur
      out[k] = prev
    }
  }
  return out
}

/** Clean markers, ellipses and underscores; join words; attach punctuation to the word before. */
function joinTokens(items: Item[]): string {
  const words: string[] = []
  let inEcho = false
  const closeEcho = (): void => {
    if (inEcho && words.length > 0) words[words.length - 1] += ')'
    inEcho = false
  }
  for (const item of hyphensInPlace(items)) {
    if (!item.echo) closeEcho()
    const word = item.str
      .trim()
      .replace(CHORUS_MARKER, '')
      .replace(VERSE_MARKER, '')
      .replace(ELLIPSIS, '')
      .replace(/_+/g, '')
      .trim()
    if (word === '' || /^\d+\.$/.test(word)) continue
    if (PUNCTUATION_ONLY.test(word) && words.length > 0) words[words.length - 1] += word
    else if (item.echo && !inEcho) {
      inEcho = true
      words.push(`(${isAlwaysCapital(word) ? word : lowerFirst(word)}`)
    } else words.push(word)
  }
  closeEcho()
  return joinSyllables(
    words
      .join(' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+([!?,;:])/g, '$1') // `lên !` → `lên!`
      .trim(),
  )
}

/**
 * Sheet music splits a foreign name into hyphenated syllables: `Fa - ti - ma`, `Ma ri - - a`.
 * Join them (`Fa-ti-ma`, `Ma-ri-a`), including a capitalised first syllable printed without its
 * hyphen.
 */
function joinSyllables(text: string): string {
  return text
    .replace(/(\p{L})\s*(?:-\s*)+(?=\p{L})/gu, '$1-')
    .replace(/(^|\s)(\p{Lu}\p{Ll}*) (\p{Ll}+(?:-\p{L}+)+)/gu, '$1$2-$3')
}
