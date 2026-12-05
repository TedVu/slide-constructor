import type { SlideInfo } from '../pptx/readDeck'

export interface SongSectionRange {
  /** First slide (1-based, inclusive): the song title slide. */
  start: number
  /** Last slide (1-based, inclusive). */
  end: number
  /** Old song title and author, as printed on the title slide. */
  title: string
  author: string
}

/** `TÊN BÀI –TÁC GIẢ`: an en dash or hyphen separates title and author. */
const TITLE_AUTHOR = /^(.+?)\s*[–-]\s*(.+)$/
/** Body starts with a verse number (`1.`) or the chorus marker (`ĐK`, `ĐK.`, `ĐK:`). */
const SECTION_START = /^(?:\d+\s*\.|ĐK(?=[\s.:]|$))/

const clean = (s: string | undefined): string => (s ?? '').replace(/Ð/g, 'Đ').replace(/\s+/g, ' ').trim()

const isUpper = (s: string): boolean => s === s.toLocaleUpperCase('vi') && /\p{Lu}/u.test(s)

const startsSection = (slide: SlideInfo): boolean => SECTION_START.test(clean(slide.body))

function songTitle(slide: SlideInfo): { title: string; author: string } | undefined {
  const match = TITLE_AUTHOR.exec(clean(slide.title))
  if (!match || !startsSection(slide)) return undefined
  const [, title = '', author = ''] = match
  return isUpper(title) && isUpper(author) ? { title: title.trim(), author: author.trim() } : undefined
}

/**
 * A slide this app wrote to continue a section that didn't fit: no title, and body text that
 * doesn't start a new section. Only accepted right after a section slide, and only when the
 * slide after it still belongs to the song or ends it with an empty separator.
 */
function continues(slides: SlideInfo[], i: number): boolean {
  const slide = slides[i]
  if (!slide || clean(slide.title) !== '' || clean(slide.body) === '' || startsSection(slide)) return false
  const after = slides[i + 1]
  return after === undefined || (clean(after.title) === '' && (startsSection(after) || clean(after.body) === '' || continues(slides, i + 1)))
}

/**
 * Find the song sections: a title slide `TÊN BÀI –TÁC GIẢ` whose body starts with a verse or
 * ĐK, followed by every slide whose body starts with a verse number or ĐK (and that is not the
 * title slide of another song), plus continuation slides of a section that was split.
 */
export function findSongSections(slides: SlideInfo[]): SongSectionRange[] {
  const sections: SongSectionRange[] = []
  for (let i = 0; i < slides.length; i++) {
    const first = slides[i]
    const header = first && songTitle(first)
    if (!first || !header) continue
    let last = first
    while (i + 1 < slides.length) {
      const next = slides[i + 1]
      if (!next || clean(next.title) !== '') break
      if (!startsSection(next) && !continues(slides, i + 1)) break
      last = next
      i++
    }
    sections.push({ start: first.number, end: last.number, ...header })
  }
  return sections
}
