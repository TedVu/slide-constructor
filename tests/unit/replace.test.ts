import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findSongSections } from '../../src/lib/detect/findSongSections'
import { orderSections } from '../../src/lib/layout/order'
import { extractSong } from '../../src/lib/lyrics'
import type { Song } from '../../src/lib/lyrics/types'
import { checkIntegrity } from '../../src/lib/pptx/integrity'
import { readText } from '../../src/lib/pptx/package'
import { readDeck } from '../../src/lib/pptx/readDeck'
import { replaceSongs } from '../../src/lib/replace'
import { fixturesPresent, localPath, readLocal } from '../helpers/fixtures'
import { buildMinimalDeck } from '../helpers/minimalDeck'
import { lyricSkeleton } from '../helpers/styleSkeleton'

const WEEK3_DECK = 'CHÚA NHẬT TUẦN 3 - MÙA VỌNG B.pptx'

const newSong: Song = {
  title: 'Bài mới',
  author: 'Tác giả',
  sections: [
    { kind: 'verse', number: 1, text: 'Lời một.' },
    { kind: 'verse', number: 2, text: 'Lời hai.' },
    { kind: 'chorus', text: 'Điệp khúc.' },
  ],
}

describe('replaceSongs (synthetic deck)', () => {
  it('replaces the song slides in singing order and keeps the rest', async () => {
    const bytes = await buildMinimalDeck([
      { title: ['KINH'], body: 'Lạy Chúa' },
      { title: ['BÀI CŨ ', '–AI ĐÓ'], body: 'ĐK: cũ', size: 3600 },
      { body: '1. cũ', size: 4000 },
      { body: 'ĐK: cũ', size: 3600 },
      {},
    ])
    const before = await readDeck(bytes)
    const [section] = findSongSections(before.slides)
    expect(section).toMatchObject({ start: 2, end: 4 })

    const out = await readDeck(await replaceSongs(bytes, [{ section: section!, song: newSong }]))
    expect(out.slides.map((s) => s.body)).toEqual([
      'Lạy Chúa',
      '1. Lời một.',
      'ĐK: Điệp khúc.',
      '2. Lời hai.',
      'ĐK: Điệp khúc.',
      undefined,
    ])
    expect(out.slides[1]?.title).toBe('BÀI MỚI –TÁC GIẢ')
    expect(out.slides.slice(2).every((s) => s.title === undefined)).toBe(true)
    expect(out.slides[0]?.path).toBe(before.slides[0]?.path)
    expect(out.slides.at(-1)?.path).toBe(before.slides.at(-1)?.path)
    expect(await checkIntegrity(out.zip)).toEqual([])
  })

  it('uses the title slide for every slide when the old song had only a title slide', async () => {
    const bytes = await buildMinimalDeck([{ title: ['BÀI CŨ ', '–AI'], body: '1. cũ' }, {}])
    const section = findSongSections((await readDeck(bytes)).slides)[0]!
    const out = await readDeck(await replaceSongs(bytes, [{ section, song: newSong }]))
    expect(out.slides.map((s) => [s.title, s.body])).toEqual([
      ['BÀI MỚI –TÁC GIẢ', '1. Lời một.'],
      [undefined, 'ĐK: Điệp khúc.'],
      [undefined, '2. Lời hai.'],
      [undefined, 'ĐK: Điệp khúc.'],
      [undefined, undefined],
    ])
  })
})

const golden = (n: number): Song => JSON.parse(readFileSync(localPath(`golden/song${n}.json`), 'utf8')) as Song

describe.skipIf(!fixturesPresent)('replaceSongs (sample deck + golden songs)', async () => {
  const input = readLocal('deck.pptx')
  const before = await readDeck(input)
  const sections = findSongSections(before.slides)
  const songs = [1, 2, 3, 4].map(golden)
  const output = await replaceSongs(
    input,
    sections.map((section, i) => ({ section, song: songs[i]! })),
  )
  const after = await readDeck(output)
  const afterSections = findSongSections(after.slides)

  it('produces a consistent package', async () => {
    expect(await checkIntegrity(after.zip)).toEqual([])
  })

  it('finds the 4 new songs where the old ones were, with the new titles', () => {
    expect(afterSections.map((s) => s.title)).toEqual(songs.map((s) => s.title.toLocaleUpperCase('vi')))
    expect(afterSections[0]?.start).toBe(14)
  })

  it('writes every section in singing order, splitting only where needed', () => {
    afterSections.forEach((section, i) => {
      const bodies = after.slides.slice(section.start - 1, section.end).map((s) => s.body ?? '')
      const expected = orderSections(songs[i]!).map((s) => s.text)
      expect(bodies.join(' ').replace(/\s+/g, ' ')).toBe(expected.join(' ').replace(/\s+/g, ' '))
    })
  })

  it('keeps every other slide byte-identical and in order', async () => {
    const outside = (slides: typeof before.slides, ranges: typeof sections) =>
      slides.filter((s) => !ranges.some((r) => s.number >= r.start && s.number <= r.end))
    const old = outside(before.slides, sections)
    const kept = outside(after.slides, afterSections)
    expect(kept.map((s) => s.path)).toEqual(old.map((s) => s.path))
    for (const s of old) {
      expect(await readText(after.zip, s.path)).toBe(await readText(before.zip, s.path))
    }
  })

  it('copies the style of the old slides, apart from centring, the red label and line breaks', async () => {
    for (const [i, section] of afterSections.entries()) {
      const oldSlides = before.slides.slice(sections[i]!.start - 1, sections[i]!.end)
      const oldSkeletons = new Set(await Promise.all(oldSlides.map(async (s) => lyricSkeleton(await readText(before.zip, s.path)))))
      for (const s of after.slides.slice(section.start - 1, section.end)) {
        const xml = await readText(after.zip, s.path)
        expect(xml).toContain('algn="ctr"')
        // Continuation slides of a long section have no label.
        if (/^\s*(?:\d+\.|ĐK)/.test(s.body ?? '')) expect(xml, `slide ${s.number}`).toMatch(/<a:srgbClr val="FF0000"\/><\/a:solidFill><\/a:rPr><a:t>(?:\d+\.|ĐK:)<\/a:t>/)
        expect(oldSkeletons.has(lyricSkeleton(xml)), `slide ${s.number}`).toBe(true)
      }
    }
  })
})

const week3 = (name: string): string => join(import.meta.dirname, '..', '..', name)
const WEEK3_PDFS = ['1 vuilen.pdf', '2 ledangmuavong-dch.pdf', '3 troicaohoi.pdf', '4 cungchuctrinhvuong.pdf']
const week3Present = [WEEK3_DECK, ...WEEK3_PDFS].every((f) => existsSync(week3(f)))

describe.skipIf(!week3Present)('replaceSongs (week 3 deck)', async () => {
  const input = new Uint8Array(readFileSync(week3(WEEK3_DECK)))
  const before = await readDeck(input)
  const sections = findSongSections(before.slides)
  const songs = await Promise.all(WEEK3_PDFS.map(async (f) => extractSong(new Uint8Array(readFileSync(week3(f))))))
  const output = await replaceSongs(input, sections.map((section, i) => ({ section, song: songs[i]! })))
  const after = await readDeck(output)
  const afterSections = findSongSections(after.slides)

  it('puts every verse and every ĐK on one slide of its own (user request, 2026-12-14)', () => {
    expect(afterSections.map((s) => s.end - s.start + 1)).toEqual(songs.map((s) => orderSections(s).length))
  })

  it('only uses body sizes the old song already used', async () => {
    // The title is left out: an added author run is 20pt by design (user, 2026-12-16).
    const bodyXml = (xml: string): string =>
      xml.replace(/<p:sp>(?:(?!<\/p:sp>).)*?<p:ph type="(?:title|ctrTitle)"[^>]*\/>.*?<\/p:sp>/s, '')
    for (const [i, section] of afterSections.entries()) {
      const oldSizes = new Set<string>()
      for (const s of before.slides.slice(sections[i]!.start - 1, sections[i]!.end)) {
        for (const m of bodyXml(await readText(before.zip, s.path)).matchAll(/<a:rPr[^>]* sz="(\d+)"/g)) oldSizes.add(m[1]!)
      }
      for (const s of after.slides.slice(section.start - 1, section.end)) {
        for (const m of bodyXml(await readText(after.zip, s.path)).matchAll(/<a:rPr[^>]* sz="(\d+)"/g)) {
          expect(oldSizes.has(m[1]!), `slide ${s.number} sz=${m[1]}`).toBe(true)
        }
      }
    }
  })
})

describe.skipIf(!week3Present)('replaceSongs (week 3 deck): boxes inside the slide', () => {
  it('keeps every new lyric box inside the slide width (text ran off the right of slide 15)', async () => {
    const input = new Uint8Array(readFileSync(week3(WEEK3_DECK)))
    const sections = findSongSections((await readDeck(input)).slides)
    const songs = await Promise.all(WEEK3_PDFS.map(async (f) => extractSong(new Uint8Array(readFileSync(week3(f))))))
    const after = await readDeck(await replaceSongs(input, sections.map((section, i) => ({ section, song: songs[i]! }))))
    for (const section of findSongSections(after.slides)) {
      for (const s of after.slides.slice(section.start - 1, section.end)) {
        for (const m of (await readText(after.zip, s.path)).matchAll(/<a:off x="(-?\d+)" y="-?\d+"\/><a:ext cx="(\d+)"/g)) {
          expect(Number(m[1]) + Number(m[2]), `slide ${s.number}`).toBeLessThanOrEqual(9144000)
        }
      }
    }
  })
})
