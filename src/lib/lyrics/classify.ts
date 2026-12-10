import type { ClassifiedItem, PdfItem } from './types'

const CHORD = /^[A-G](#|b)?(m|maj|min|dim|aug|sus|add)?\d*(sus\d*)?(\/[A-G](#|b)?)?$/
// Latin script only: notation fonts use modifier letters such as ˆ (U+02C6), which \p{L} counts.
const LETTER = /\p{Script=Latin}/u
const letterCount = (s: string): number => (s.match(/\p{Script=Latin}/gu) ?? []).length

const fontKey = (i: PdfItem): string => `${i.font}|${i.size}`

/** Metronome mark in the lyric font: `♩= 65 - Chân thành` reads `= 65 -`. Not a lyric. */
export const TEMPO = /^\s*=\s*\d/

/** A credit label with no name after it: `Nhạc & Lời`, `Lời:`, `Thơ`. */
const CREDIT_LABEL = /^(?:nhạc|lời|thơ|ý thơ)(?:\s*(?:&|và|-)\s*(?:nhạc|lời|thơ))?\s*:?$/iu

/** A title may be drawn a few times over (fake bold); anything used more often is not a header. */
const MAX_HEADER_FONT_USES = 5

/**
 * Label each item as title, author, lyric or other.
 *
 * - lyric: the most common font + size among items with letters. Chords and notation use
 *   other fonts, so words like "em" stay lyrics even though they look like chords.
 * - title: the largest non-lyric text.
 * - author: the largest remaining text (≥ 2 letters, not a chord) above the first lyric row.
 */
export function classifyItems(items: PdfItem[]): ClassifiedItem[] {
  const counts = new Map<string, number>()
  for (const i of items) {
    if (LETTER.test(i.str)) counts.set(fontKey(i), (counts.get(fontKey(i)) ?? 0) + 1)
  }
  const lyricKey = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]

  // Title and author fonts are used only a few times; notation fonts (bar lines "ll" etc.)
  // and chord fonts repeat all over the page.
  const usage = new Map<string, number>()
  for (const i of items) usage.set(fontKey(i), (usage.get(fontKey(i)) ?? 0) + 1)
  const rareFont = (i: PdfItem): boolean => (usage.get(fontKey(i)) ?? 0) <= MAX_HEADER_FONT_USES

  const nonLyric = items.filter(
    (i) => fontKey(i) !== lyricKey && letterCount(i.str) >= 2 && rareFont(i),
  )
  const title = nonLyric.reduce<PdfItem | undefined>(
    (best, i) => (!best || i.size > best.size ? i : best),
    undefined,
  )

  // Some PDFs draw the title several times (fake bold); every copy is the title.
  const isTitle = (i: PdfItem): boolean =>
    title !== undefined && i.str === title.str && fontKey(i) === fontKey(title)

  const topLyricY = Math.max(
    ...items.filter((i) => fontKey(i) === lyricKey && !TEMPO.test(i.str)).map((i) => i.y),
  )
  const author = nonLyric
    .filter(
      (i) =>
        !isTitle(i) &&
        !CHORD.test(i.str.trim()) &&
        i.y > topLyricY &&
        // Scripture references (`Is. 45: 8...`) and dates (`13.11.2011`) are not authors,
        // and neither is the `Nhạc & Lời` label printed above the name.
        !/\d/.test(i.str) &&
        !CREDIT_LABEL.test(i.str.trim()),
    )
    .reduce<PdfItem | undefined>(
      // The composer is printed top right: the tempo (`Chân thành`) and scripture sit further left.
      (best, i) =>
        !best || i.size > best.size || (i.size === best.size && i.x + i.width > best.x + best.width) ? i : best,
      undefined,
    )

  return items.map((i) => ({
    ...i,
    kind:
      isTitle(i) ? 'title' : i === author ? 'author' : fontKey(i) === lyricKey ? 'lyric' : 'other',
  }))
}
