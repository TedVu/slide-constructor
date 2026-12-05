import type { SongSectionRange } from './lib/detect/findSongSections'
import type { Song, SongSection } from './lib/lyrics/types'
import { vi } from './strings.vi'

/** One song to put into the deck, filled from a PDF and/or the editor. */
export type SongSlot =
  | { status: 'empty' }
  | { status: 'loading'; fileName: string }
  | { status: 'ready'; fileName?: string; song: Song; notice?: string }

export const emptySong = (): Song => ({ title: '', author: '', sections: [{ kind: 'verse', text: '' }] })

export const isPptx = (name: string): boolean => /\.pptx$/i.test(name)
export const isPdf = (name: string): boolean => /\.pdf$/i.test(name)

/** `CHÚA NHẬT.pptx` → `CHÚA NHẬT-updated.pptx` */
export function outputName(deckName: string): string {
  return `${deckName.replace(/\.pptx$/i, '')}-updated.pptx`
}

const leadingNumber = (name: string): number | undefined => {
  const m = /^\s*(\d+)/.exec(name)
  return m ? Number(m[1]) : undefined
}

/**
 * Decide which slot each dropped PDF goes into. Files named `1 …`, `2 …` go into slot 1, 2, …;
 * the rest fill the empty slots in order. Returns `[fileIndex, slotIndex]` pairs; files that
 * don't fit anywhere are left out.
 */
export function assignToSlots(fileNames: string[], slotCount: number, filled: boolean[]): Array<[number, number]> {
  const taken: boolean[] = new Array<boolean>(slotCount).fill(false)
  const out: Array<[number, number]> = []
  const rest: number[] = []
  fileNames.forEach((name, f) => {
    const n = leadingNumber(name)
    if (n !== undefined && n >= 1 && n <= slotCount && !taken[n - 1]) {
      taken[n - 1] = true
      out.push([f, n - 1])
    } else rest.push(f)
  })
  for (const f of rest) {
    const free = taken.findIndex((t, i) => !t && !filled[i])
    if (free === -1) break
    taken[free] = true
    out.push([f, free])
  }
  return out.sort((a, b) => a[1] - b[1])
}

/** Problems with the song ranges, in Vietnamese; empty when they're usable. */
export function rangeProblems(ranges: SongSectionRange[], slideCount: number): string[] {
  const problems: string[] = []
  ranges.forEach((r, i) => {
    if (!(r.start >= 1 && r.end <= slideCount && r.start <= r.end)) problems.push(vi.rangeInvalid(i + 1, slideCount))
  })
  ranges.forEach((a, i) =>
    ranges.forEach((b, j) => {
      if (j > i && a.start <= b.end && b.start <= a.end) problems.push(vi.rangeOverlap(i + 1, j + 1))
    }),
  )
  return problems
}

export const songIsComplete = (song: Song): boolean =>
  song.title.trim() !== '' && song.sections.some((s) => s.text.trim() !== '')

/** The Replace button needs a deck, valid ranges, and a complete song in every slot. */
export function canReplace(hasDeck: boolean, ranges: SongSectionRange[], slideCount: number, slots: SongSlot[]): boolean {
  return (
    hasDeck &&
    ranges.length > 0 &&
    slots.length === ranges.length &&
    rangeProblems(ranges, slideCount).length === 0 &&
    slots.every((s) => s.status === 'ready' && songIsComplete(s.song))
  )
}

/** A song read from a PDF; with no lyric text the editor starts empty with a notice. */
export function slotFromPdf(fileName: string, song: Song): SongSlot {
  if (song.sections.length === 0) {
    return { status: 'ready', fileName, song: { ...emptySong(), title: song.title, author: song.author }, notice: vi.pdfNoText }
  }
  return { status: 'ready', fileName, song, notice: vi.checkLyrics }
}

/** Verse numbers shown in the editor: verses counted in order, chorus unnumbered. */
export function sectionLabels(sections: SongSection[]): string[] {
  let verse = 0
  return sections.map((s) => (s.kind === 'chorus' ? vi.chorus : vi.verse(++verse)))
}
