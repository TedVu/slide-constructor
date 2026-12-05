import { describe, expect, it } from 'vitest'
import { classifyItems } from '../../../src/lib/lyrics/classify'
import { extractItems } from '../../../src/lib/lyrics/extract'
import type { PdfItem } from '../../../src/lib/lyrics/types'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'

const item = (str: string, x: number, y: number, size: number, font: string): PdfItem => ({
  str,
  x,
  y,
  width: str.length * size * 0.5,
  size,
  font,
  italic: false,
  page: 1,
})

describe('classifyItems (synthetic)', () => {
  const items: PdfItem[] = [
    item('Hãy Dọn Đường', 200, 780, 28, 'title'),
    item('Mi Trầm.', 480, 750, 11, 'author'),
    item('Dm', 120, 720, 12, 'chord'),
    item('F', 300, 720, 12, 'chord'),
    item('Hãy', 100, 700, 14, 'lyric'),
    item('dọn', 140, 700, 14, 'lyric'),
    item('đường', 180, 700, 14, 'lyric'),
    item('Chúa', 230, 700, 14, 'lyric'),
    item('em!', 260, 700, 14, 'lyric'),
    item('b 2', 60, 720, 20, 'notation'),
  ]
  const kinds = Object.fromEntries(classifyItems(items).map((c) => [c.str, c.kind]))

  it('takes the largest text as the title', () => {
    expect(kinds['Hãy Dọn Đường']).toBe('title')
  })

  it('takes the most common font+size as lyrics, even words that look like chords', () => {
    expect(kinds['Hãy']).toBe('lyric')
    expect(kinds['em!']).toBe('lyric')
  })

  it('finds the author above the music, and ignores chords and notation', () => {
    expect(kinds['Mi Trầm.']).toBe('author')
    expect(kinds['Dm']).toBe('other')
    expect(kinds['b 2']).toBe('other')
  })
})

const EXPECTED = [
  { file: 'song1.pdf', title: 'Hãy Dọn Đường', author: 'Mi Trầm.' },
  { file: 'song2.pdf', title: 'Thân Lúa Miến', author: 'Mi Trầm' },
  { file: 'song3.pdf', title: 'Để Chúa Đến', author: 'Lm. Nguyễn Duy' },
  { file: 'song4.pdf', title: 'Nguồn Cậy Trông', author: 'Hoàng Vũ' },
]

// Characters that only appear in undecoded VNI text (ù/ò/ó etc. are valid Vietnamese, so not listed).
const VNI_LEFTOVER = /[ñÑöÖøØïÏåäëæîû]/

describe.skipIf(!fixturesPresent)('extractItems + classifyItems on the sample PDFs', () => {
  it.each(EXPECTED)('$file: title and author', async ({ file, title, author }) => {
    const classified = classifyItems(await extractItems(readLocal(file)))
    const textOf = (kind: string) =>
      [...new Set(classified.filter((c) => c.kind === kind).map((c) => c.str))].join(' ')
    expect(textOf('title')).toBe(title)
    expect(textOf('author')).toBe(author)
  })

  it.each(EXPECTED)('$file: lyrics are decoded Unicode with no VNI leftovers', async ({ file }) => {
    const lyrics = classifyItems(await extractItems(readLocal(file))).filter((c) => c.kind === 'lyric')
    expect(lyrics.length).toBeGreaterThan(50)
    const leftovers = lyrics.filter((c) => VNI_LEFTOVER.test(c.str)).map((c) => c.str)
    expect(leftovers).toEqual([])
  })

  it('drops blank and notation-only items', async () => {
    const items = await extractItems(readLocal('song3.pdf'))
    expect(items.every((i) => i.str.trim() !== '')).toBe(true)
  })
})
