import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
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
  it('finds a song with no verse numbers or ĐK when a slide repeats (Loài người ơi, Thánh Gia deck)', () => {
    const found = findSongSections(
      slides([
        [undefined, ''], // separator
        ['Loài người ơi', 'Loài người ơi! tới Be-lem'],
        [undefined, 'Be-lem năm ấy ánh sao'],
        ['', 'Loài người ơi! tới Be-lem'],
        [undefined, 'Ta theo sao sáng'],
        [undefined, ''], // separator
        ['PHỤNG VỤ LỜI CHÚA', 'BÀI ĐỌC 1'], // nothing repeats: not a song
        [undefined, 'ĐÁP CA'],
        [undefined, 'Lời Chúa'],
        ['Mùa đông – Lm hoài đức', 'Mùa đông'], // repeats, but the block is cut by the next title
        ['Mùa đông', 'Mùa đông'],
      ]),
    )
    expect(found).toEqual([{ start: 2, end: 5, title: 'Loài người ơi', author: '' }])
  })

  it('finds empty song slots named after the Mass part (blank template deck)', () => {
    const found = findSongSections(
      slides([
        ['Nhập lễ', ''],
        [undefined, ''], // separator
        ['Dâng lễ', ''],
        ['rước lễ', 'CT: Đây Chiên Thiên Chúa'], // communion rite, not an empty slot
        ['HIỆP LỄ', ''],
        ['Kết lễ', ''],
        ['TRUNG TÂM THÁNH MẪU LAVANG', ''], // empty body but not a slot name
        ['Kết lễ', undefined], // no body placeholder to write into
      ]),
    )
    expect(found).toEqual([
      { start: 1, end: 1, title: 'Nhập lễ', author: '' },
      { start: 3, end: 3, title: 'Dâng lễ', author: '' },
      { start: 5, end: 5, title: 'HIỆP LỄ', author: '' },
      { start: 6, end: 6, title: 'Kết lễ', author: '' },
    ])
  })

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

  it('ignores prayers, readings and the responsorial psalm', () => {
    const found = findSongSections(
      slides([
        ['Kinh thú tội', '1. Tôi thú nhận'],
        ['KINH TIN KÍNH', 'CT: Tôi tin kính'],
        ['PHỤNG VỤ LỜI CHÚA', 'BÀI ĐỌC 1'],
        [undefined, 'ĐÁP CA Lạy Chúa'],
        ['XIN LỄ – CẦU NGUYỆN', 'Phêrô Cẩn'],
      ]),
    )
    expect(found).toEqual([])
  })

  it('accepts mixed-case titles, titles without an author, and empty-string titles inside a song', () => {
    const found = findSongSections(
      slides([
        ['Vui lên sion–LM. Thành tâm', 'ĐK: Mừng vui lên Si-on'],
        [undefined, '1.Ngươi đang đi'],
        [undefined, 'ĐK: Mừng vui lên'],
        [undefined, undefined],
        ['Lễ dâng mùa vọng', '1. Trong tâm tình'],
        [undefined, 'ĐK: Bánh với rượu'],
        ['', '2. Con van nài'],
        [undefined, undefined],
        ['Trông đợi', '1. Trời cao nghe chăng'],
        [undefined, '2. Lạy Cha khoan nhân'],
      ]),
    )
    expect(found).toEqual([
      { start: 1, end: 3, title: 'Vui lên sion', author: 'LM. Thành tâm' },
      { start: 5, end: 7, title: 'Lễ dâng mùa vọng', author: '' },
      { start: 9, end: 10, title: 'Trông đợi', author: '' },
    ])
  })
})

const week3Path = join(import.meta.dirname, '..', '..', '..', 'CHÚA NHẬT TUẦN 3 - MÙA VỌNG B.pptx')

describe.skipIf(!existsSync(week3Path))('findSongSections (week 3 deck: mixed-case titles)', () => {
  it('finds 14–18, 37–42, 58–66, 68–70', async () => {
    const { slides } = await readDeck(new Uint8Array(readFileSync(week3Path)))
    expect(findSongSections(slides).map((s) => [s.start, s.end, s.title])).toEqual([
      [14, 18, 'Vui lên sion'],
      [37, 42, 'Lễ dâng mùa vọng'],
      [58, 66, 'Xin ngài hãy đến'],
      [68, 70, 'Trông đợi'],
    ])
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
