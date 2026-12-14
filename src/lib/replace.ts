import type JSZip from 'jszip'
import type { SongSectionRange } from './detect/findSongSections'
import { orderSections, type SlideSection } from './layout/order'
import { fits, splitToFit, type TextBox } from './layout/split'
import type { Song } from './lyrics/types'
import { measureBody, readSlideWidthEmu } from './pptx/box'
import { cloneSlide } from './pptx/cloneSlide'
import { readDeck, type SlideInfo } from './pptx/readDeck'
import { insertSlides, removeSlides } from './pptx/slideList'
import { keepBodyInsideSlide, setBodyText, setTitle } from './pptx/text'

export interface Replacement {
  /** The old song's slides in the deck. */
  section: SongSectionRange
  /** The new song. */
  song: Song
}

const VERSE_START = /^\s*\d+\s*\./
const CHORUS_START = /^\s*[ĐÐ]K(?=[\s.:]|$)/

interface Templates {
  title: SlideInfo
  verse: SlideInfo
  chorus: SlideInfo
}

/**
 * Pick the slides to copy: the title slide, the first verse slide and the first ĐK slide of the
 * old song. If the old song has no slide of one kind, the other kind is used; if it has only the
 * title slide, that slide is used for everything.
 */
function pickTemplates(slides: SlideInfo[]): Templates {
  const [title, ...rest] = slides
  if (!title) throw new Error('Empty song section')
  const verse = rest.find((s) => VERSE_START.test(s.body ?? ''))
  const chorus = rest.find((s) => CHORUS_START.test(s.body ?? ''))
  return { title, verse: verse ?? chorus ?? title, chorus: chorus ?? verse ?? title }
}

interface NewSlide {
  template: SlideInfo
  /** Title + author for the song's first slide only. */
  title?: { title: string; author: string }
  text: string
  /** Body font size when it differs from the template's (one of the old song's own sizes). */
  sizePt?: number
}

/**
 * Keep a whole section on one slide (user, 2026-12-14), without inventing a style: first at the
 * template's size, then at the smaller sizes the old song already used on its other slides, one
 * sentence per line; then with the lines run together. Undefined when nothing fits.
 */
function fitOnOne(text: string, box: TextBox, songSizes: number[]): { text: string; sizePt: number } | undefined {
  const sizes = [box.sizePt, ...songSizes.filter((s) => s < box.sizePt).sort((a, b) => b - a)]
  const joined = text.replace(/\s*\n\s*/g, ' ')
  for (const candidate of [text, joined]) {
    for (const sizePt of sizes) if (fits(candidate, { ...box, sizePt })) return { text: candidate, sizePt }
  }
  return undefined
}

async function planSlides(zip: JSZip, templates: Templates, song: Song, songSizes: number[]): Promise<NewSlide[]> {
  const sections: SlideSection[] = orderSections(song)
  if (sections.length === 0) throw new Error(`Bài "${song.title}" chưa có lời`)
  const out: NewSlide[] = []
  for (const [i, section] of sections.entries()) {
    const kindTemplate = section.kind === 'verse' ? templates.verse : templates.chorus
    const first = i === 0 ? templates.title : kindTemplate
    const box = await measureBody(zip, first.path)
    const whole = fitOnOne(section.text.trim(), box, songSizes)
    if (whole) {
      const sizePt = whole.sizePt === box.sizePt ? undefined : whole.sizePt
      out.push({
        template: first,
        text: whole.text,
        ...(sizePt !== undefined && { sizePt }),
        ...(i === 0 && { title: { title: song.title, author: song.author } }),
      })
      continue
    }
    // Too long even so: split across slides of the same kind at the template's size.
    const parts = splitToFit(section.text, box)
    const [head = '', ...tail] = parts
    out.push(
      i === 0
        ? { template: first, title: { title: song.title, author: song.author }, text: head }
        : { template: first, text: head },
    )
    if (tail.length === 0) continue
    // The rest continues on slides of the same kind, measured on that template.
    const rest = splitToFit(tail.join('\n'), await measureBody(zip, kindTemplate.path))
    for (const text of rest) out.push({ template: kindTemplate, text })
  }
  return out
}

/** Remove the title shape from a slide copied from the title slide for a non-title slide. */
function stripTitle(xml: string): string {
  return xml.replace(/<p:sp>(?:(?!<\/p:sp>).)*?<p:ph type="(?:title|ctrTitle)"[^>]*\/>.*?<\/p:sp>/s, '')
}

/**
 * Replace every given song section with the new song: copies of the old song's slides with only
 * the text changed, in singing order. All other slides are left untouched.
 */
export async function replaceSongs(deckBytes: Uint8Array | ArrayBuffer, replacements: Replacement[]): Promise<Uint8Array> {
  const { zip, slides } = await readDeck(deckBytes)
  const slideWidth = await readSlideWidthEmu(zip)
  // From the end of the deck backwards, so earlier slide numbers don't move.
  const ordered = [...replacements].sort((a, b) => b.section.start - a.section.start)
  for (const { section, song } of ordered) {
    const old = slides.slice(section.start - 1, section.end)
    if (old.length === 0 || old.length !== section.end - section.start + 1) {
      throw new Error(`Slide ${section.start}–${section.end} không có trong file`)
    }
    const templates = pickTemplates(old)
    const songSizes = [...new Set(await Promise.all(old.filter((s) => s.body).map(async (s) => (await measureBody(zip, s.path)).sizePt)))]
    const plan = await planSlides(zip, templates, song, songSizes)
    const created: string[] = []
    for (const slide of plan) {
      created.push(
        await cloneSlide(zip, slide.template.path, (xml) => {
          let out = setBodyText(xml, slide.text, { align: 'ctr', redLabel: true, ...(slide.sizePt !== undefined && { sizePt: slide.sizePt }) })
          if (slide.title) out = setTitle(out, slide.title.title, slide.title.author)
          else if (slide.template === templates.title) out = stripTitle(out)
          if (slideWidth !== undefined) out = keepBodyInsideSlide(out, slideWidth)
          return out
        }),
      )
    }
    await insertSlides(zip, created, section.start - 1)
    await removeSlides(
      zip,
      old.map((s) => s.path),
    )
  }
  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  })
}
