import { describe, expect, it } from 'vitest'
import { findSongSections } from '../../../src/lib/detect/findSongSections'
import { readDeck, type SlideInfo } from '../../../src/lib/pptx/readDeck'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'

const slides = (specs: Array<[title?: string, body?: string]>): SlideInfo[] =>
  specs.map(([title, body], i) => ({
    number: i + 1,
    path: `ppt/slides/slide${i + 1}.xml`,
    id: 256 + i,
    rId: `rId${i + 1}`,
    layout: undefined,
    title,
    body,
  }))

describe('findSongSections (synthetic)', () => {
  it('finds a song from its title slide through its last verse/ĐK slide', () => {
    const found = findSongSections(
      slides([
        ['KINH ĐỨC MẸ', 'Lạy Mẹ Maria'],
        ['TRONG RỪNG SÂU –LM. MI TRẦM', '1. Trong rừng sâu'],
        [undefined, 'ĐK: Này Chúa đến'],
        [undefined, '2. Hãy về đây'],
        [undefined, 'ĐK. Này Chúa đến'],
        [undefined, undefined], // separator
        [undefined, 'ĐK: not part of a song'],
      ]),
    )
    expect(found).toEqual([{ start: 2, end: 5, title: 'TRONG RỪNG SÂU', author: 'LM. MI TRẦM' }])
  })

  it('accepts a song that starts with ĐK, a hyphen, no space before the dash, and Ð (U+00D0)', () => {
    const found = findSongSections(
      slides([
        ['MAU MAU DỌN ĐƯỜNG–ANH TUẤN', 'ÐK: Kìa có tiếng'],
        [undefined, ' 1. Này đêm'],
        ['LỄ DÂNG - LM. NGUYỄN DUY', '1. Niềm mong đợi'],
      ]),
    )
    expect(found.map((s) => [s.start, s.end, s.title])).toEqual([
      [1, 2, 'MAU MAU DỌN ĐƯỜNG'],
      [3, 3, 'LỄ DÂNG'],
    ])
  })

  it('includes continuation slides of a split section (as written by this app)', () => {
    const found = findSongSections(
      slides([
        ['BÀI –TÁC GIẢ', '1. Lời rất dài.'],
        [undefined, 'phần tiếp theo của lời một.'],
        [undefined, 'ĐK: Điệp khúc.'],
        [undefined, 'phần tiếp của điệp khúc.'],
        [undefined, undefined],
        [undefined, 'Lời kinh không phải bài hát'],
      ]),
    )
    expect(found.map((s) => [s.start, s.end])).toEqual([[1, 4]])
  })

  it('does not swallow an untitled prayer slide that follows a song', () => {
    const found = findSongSections(
      slides([
        ['BÀI –TÁC GIẢ', '1. Lời.'],
        [undefined, 'Sửa lại mọi sự trong ngoài chúng con.'],
        ['KINH', 'Lạy Chúa'],
      ]),
    )
    expect(found.map((s) => [s.start, s.end])).toEqual([[1, 1]])
  })

  it('ignores prayers, readings, responsorial psalm and lowercase titles', () => {
    const found = findSongSections(
      slides([
        ['Kinh thú tội', '1. Tôi thú nhận'],
        ['PHỤNG VỤ LỜI CHÚA', 'BÀI ĐỌC 1'],
        [undefined, 'ĐÁP CA Lạy Chúa'],
        ['Bài Hát – Tác Giả', '1. lời'],
        ['XIN LỄ – CẦU NGUYỆN', 'Phêrô Cẩn'],
      ]),
    )
    expect(found).toEqual([])
  })
})

describe.skipIf(!fixturesPresent)('findSongSections (sample deck)', () => {
  it('finds exactly 14–19, 38–41, 57–63, 65–69', async () => {
    const { slides } = await readDeck(readLocal('deck.pptx'))
    expect(findSongSections(slides).map((s) => [s.start, s.end])).toEqual([
      [14, 19],
      [38, 41],
      [57, 63],
      [65, 69],
    ])
  })
})
