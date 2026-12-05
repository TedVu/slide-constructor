import type { Song } from '../lyrics/types'

export interface SlideSection {
  kind: 'verse' | 'chorus'
  /** Text including its label: `1. …` or `ĐK: …`. */
  text: string
}

export const CHORUS_LABEL = 'ĐK:'

/** Labels already typed into the text (`ĐK:`, `ĐK.`, `ĐK: ĐK:`, `1.`) — the app adds its own. */
const LEADING_LABELS = /^(?:\s*(?:[ĐÐ]K\s*[.:]?|\d+\s*\.)\s*)+/

const stripLabel = (text: string): string => text.trim().replace(LEADING_LABELS, '').trim()

/**
 * The order the song is sung: each verse followed by the chorus (`1, ĐK, 2, ĐK, …`), or, when
 * the song starts with the chorus, `ĐK, 1, ĐK, 2, …, ĐK`. Verses are numbered 1, 2, … in order.
 */
export function orderSections(song: Song): SlideSection[] {
  const verses = song.sections
    .filter((s) => s.kind === 'verse' && stripLabel(s.text) !== '')
    .map((s) => ({ ...s, text: stripLabel(s.text) }))
  const chorusSection = song.sections.find((s) => s.kind === 'chorus' && stripLabel(s.text) !== '')
  const chorusText = chorusSection && stripLabel(chorusSection.text)
  const chorus: SlideSection | undefined = chorusText
    ? { kind: 'chorus', text: `${CHORUS_LABEL} ${chorusText}` }
    : undefined
  const chorusFirst = chorus !== undefined && song.sections.find((s) => stripLabel(s.text) !== '')?.kind === 'chorus'

  const out: SlideSection[] = []
  if (chorusFirst) out.push(chorus)
  verses.forEach((v, i) => {
    out.push({ kind: 'verse', text: `${i + 1}. ${v.text.trim()}` })
    if (chorus) out.push(chorus)
  })
  if (verses.length === 0 && chorus && !chorusFirst) out.push(chorus)
  return out
}
