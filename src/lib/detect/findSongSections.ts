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

/** Prayers (`Kinh thú tội`, `KINH TIN KÍNH`) can have numbered bodies too; they are not songs. */
const PRAYER = /^kinh(?:\s|$)/iu

const startsSection = (slide: SlideInfo): boolean => SECTION_START.test(clean(slide.body))

/** Mass parts sung by the choir; a blank template deck has one empty slide per part. */
const SLOT_NAME = /^(?:ca\s+)?(?:nhập|dâng|hiệp|rước|kết)\s+lễ$/iu

/**
 * An empty song slot in a blank template deck: the title names the Mass part (`Nhập lễ`,
 * `Dâng lễ`, `Hiệp lễ`, `Kết lễ`) and the body placeholder exists but is empty.
 */
const isEmptySlot = (slide: SlideInfo): boolean =>
  slide.body !== undefined && clean(slide.body) === '' && SLOT_NAME.test(clean(slide.title))

/**
 * A song's title slide: any title (upper or mixed case, with or without `–AUTHOR`) whose body
 * starts with a verse number or ĐK. Decks differ: `TRONG RỪNG SÂU –LM. MI TRẦM`,
 * `Vui lên sion–LM. Thành tâm`, `Trông đợi`.
 */
function songTitle(slide: SlideInfo): { title: string; author: string } | undefined {
  return startsSection(slide) ? header(slide) : undefined
}

/** Title and author of a slide that could open a song: a title with letters that isn't a prayer. */
function header(slide: SlideInfo): { title: string; author: string } | undefined {
  const text = clean(slide.title)
  if (text === '' || PRAYER.test(text) || !/\p{L}/u.test(text)) return undefined
  const match = TITLE_AUTHOR.exec(text)
  if (!match) return { title: text, author: '' }
  const [, title = '', author = ''] = match
  return { title: title.trim(), author: author.trim() }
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
 * A song printed without verse numbers or ĐK (`Loài người ơi`, Thánh Gia deck): a title slide
 * that isn't a prayer, then untitled slides with text, where the same text appears on two of
 * these slides (the chorus is sung again). Readings and prayers never repeat a whole slide.
 * Returns the song's last slide, or undefined.
 */
function unmarkedSongEnd(slides: SlideInfo[], i: number): SlideInfo | undefined {
  const first = slides[i]
  if (!first || startsSection(first) || clean(first.body) === '' || !header(first)) return undefined
  let end = i
  while (clean(slides[end + 1]?.title) === '' && clean(slides[end + 1]?.body) !== '' && slides[end + 1]) end++
  const bodies = slides.slice(i, end + 1).map((s) => clean(s.body))
  return new Set(bodies).size < bodies.length ? slides[end] : undefined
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
    if (first && isEmptySlot(first)) {
      sections.push({ start: first.number, end: first.number, title: clean(first.title), author: '' })
      continue
    }
    const unmarked = first && unmarkedSongEnd(slides, i)
    if (first && unmarked !== undefined) {
      sections.push({ start: first.number, end: unmarked.number, ...header(first)! })
      i = unmarked.number - 1
      continue
    }
    const titled = first && songTitle(first)
    if (!first || !titled) continue
    let last = first
    while (i + 1 < slides.length) {
      const next = slides[i + 1]
      if (!next || clean(next.title) !== '') break
      if (!startsSection(next) && !continues(slides, i + 1)) break
      last = next
      i++
    }
    sections.push({ start: first.number, end: last.number, ...titled })
  }
  return sections
}
