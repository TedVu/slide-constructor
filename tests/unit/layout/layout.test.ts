import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { orderSections } from '../../../src/lib/layout/order'
import { countLines, fits, maxLines, splitToFit, type TextBox } from '../../../src/lib/layout/split'
import type { Song } from '../../../src/lib/lyrics/types'
import { measureBody } from '../../../src/lib/pptx/box'
import { readDeck } from '../../../src/lib/pptx/readDeck'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'

const song = (...sections: Song['sections']): Song => ({ title: 'T', author: 'A', sections })
const labels = (s: Song): string[] => orderSections(s).map((x) => x.text)

describe('orderSections', () => {
  it('repeats the chorus after every verse', () => {
    expect(
      labels(
        song(
          { kind: 'verse', number: 1, text: 'một' },
          { kind: 'verse', number: 2, text: 'hai' },
          { kind: 'chorus', text: 'điệp' },
        ),
      ),
    ).toEqual(['1. một', 'ĐK: điệp', '2. hai', 'ĐK: điệp'])
  })

  it('starts and ends with the chorus when the song starts with it', () => {
    expect(
      labels(
        song(
          { kind: 'chorus', text: 'điệp' },
          { kind: 'verse', number: 1, text: 'một' },
          { kind: 'verse', number: 2, text: 'hai' },
        ),
      ),
    ).toEqual(['ĐK: điệp', '1. một', 'ĐK: điệp', '2. hai', 'ĐK: điệp'])
  })

  it('never doubles a label already in the text (ĐK: ĐK:, 1. 1.)', () => {
    expect(
      labels(
        song(
          { kind: 'chorus', text: 'ĐK: ĐK: Kìa có tiếng kêu' },
          { kind: 'verse', number: 1, text: '1. Này đêm' },
          { kind: 'verse', number: 2, text: 'ĐK. 2. Nào mau' },
        ),
      ),
    ).toEqual(['ĐK: Kìa có tiếng kêu', '1. Này đêm', 'ĐK: Kìa có tiếng kêu', '2. Nào mau', 'ĐK: Kìa có tiếng kêu'])
  })

  it('handles songs without a chorus or without verses, and skips empty sections', () => {
    expect(labels(song({ kind: 'verse', text: 'một' }, { kind: 'verse', text: '  ' }, { kind: 'verse', text: 'ba' }))).toEqual([
      '1. một',
      '2. ba',
    ])
    expect(labels(song({ kind: 'chorus', text: 'điệp' }))).toEqual(['ĐK: điệp'])
    expect(orderSections(song()).length).toBe(0)
  })
})

/** The deck's verse placeholder: 682pt wide, 386pt tall (8 lines of 40pt), bold Verdana -1.7pt. */
const BOX: TextBox = { widthPt: 682, heightPt: 386, sizePt: 40, spacingPt: -1.7 }

describe('splitToFit', () => {
  it('counts word-wrapped lines with real character widths (as PowerPoint wrapped them)', () => {
    // Lines PowerPoint fitted on one line in the final deck.
    const box36 = { ...BOX, sizePt: 36 }
    expect(countLines('Chỉ biết sống hiến dâng phục vụ và', box36)).toBe(1)
    expect(countLines('Chỉ biết sống hiến dâng phục vụ và hướng', box36)).toBe(2)
    expect(countLines('không lọc lừa, sống chân thành.', BOX)).toBe(1)
    expect(countLines('Chỉ biết sống hiến dâng phục vụ và', BOX)).toBe(2)
    expect(countLines('một\nhai', BOX)).toBe(2)
  })

  it('measures a whole verse of the final deck as PowerPoint did (8 lines)', () => {
    const verse =
      '2. Hãy dọn đường Chúa đi! Hãy dọn đường Chúa đi.\n' +
      'Người hỡi sống khiêm nhường, mến thương là phần thưởng. Vì này đây Chúa đến! Chúa đến!\n' +
      'Ngày tháng tới hãy yêu đời, không lọc lừa, sống chân thành.\n' +
      'Vì này đây Chúa đến, đến gần.'
    expect(countLines(verse, BOX)).toBe(8)
    expect(fits(verse, BOX)).toBe(true)
  })

  it('keeps lines whole when splitting, and balances the slides', () => {
    const line = 'Xin cho lòng chúng con luôn mở rộng chờ mong Chúa đến.' // 2 lines each
    const text = Array.from({ length: 5 }, () => line).join('\n') // 10 lines: needs 2 slides
    const parts = splitToFit(text, BOX)
    expect(parts).toHaveLength(2)
    expect(parts.join('\n')).toBe(text)
    expect(parts.map((p) => p.split('\n').length)).toEqual([3, 2])
  })

  it('keeps text that fits on one slide', () => {
    expect(splitToFit('1. Ngắn thôi.', BOX)).toEqual(['1. Ngắn thôi.'])
  })

  it('splits long text at sentence ends, never dropping words', () => {
    const sentence = 'Này Chúa đến như hừng đông soi chiếu màn đêm.'
    const text = Array.from({ length: 8 }, () => sentence).join(' ')
    const parts = splitToFit(text, BOX)
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) {
      expect(fits(p, BOX)).toBe(true)
      expect(p.endsWith('.')).toBe(true)
    }
    expect(parts.join(' ')).toBe(text)
  })

  it('falls back to commas, then words, for a very long sentence', () => {
    const text = Array.from({ length: 60 }, (_, i) => `từ${i},`).join(' ')
    const parts = splitToFit(text, BOX)
    expect(parts.join(' ')).toBe(text)
    for (const p of parts) expect(fits(p, BOX)).toBe(true)
    const noPunct = Array.from({ length: 120 }, (_, i) => `chữ${i}`).join(' ')
    expect(splitToFit(noPunct, BOX).join(' ')).toBe(noPunct)
  })
})

/** Line counts PowerPoint itself gave for the sample deck's song slides (2026-12-06). */
const POWERPOINT_LINES: Record<number, number> = {
  14: 5, 15: 7, 16: 6, 17: 7, 18: 6, 19: 7, 38: 5, 39: 4, 40: 6, 41: 4, 57: 6, 58: 3, 59: 7, 60: 3,
  61: 7, 62: 3, 63: 7, 65: 3, 66: 4, 67: 3, 68: 3, 69: 3,
}

describe.skipIf(!fixturesPresent)('fit estimate checked against PowerPoint on the sample deck', () => {
  it('counts the lines PowerPoint shows, or one more (never fewer)', async () => {
    const { zip, slides } = await readDeck(readLocal('deck.pptx'))
    let exact = 0
    for (const [n, expected] of Object.entries(POWERPOINT_LINES)) {
      const slide = slides[Number(n) - 1]!
      const lines = countLines(slide.body!, await measureBody(zip, slide.path))
      expect(lines, `slide ${n}`).toBeGreaterThanOrEqual(expected)
      expect(lines, `slide ${n}`).toBeLessThanOrEqual(expected + 1)
      if (lines === expected) exact++
    }
    expect(exact).toBeGreaterThanOrEqual(19)
  })
})

const week3Path = join(import.meta.dirname, '..', '..', '..', 'CHÚA NHẬT TUẦN 3 - MÙA VỌNG B.pptx')

describe.skipIf(!existsSync(week3Path))('body capacity on the week 3 deck (boxes reach past the slide)', () => {
  // Measured in PowerPoint (2026-12-11): slide 15's body box is 38–424pt on a 405pt slide and
  // centres its text, so 8 lines of 40pt (384pt) run off the bottom; 7 lines (336pt) fit.
  it('limits a 40pt box at 38pt to 7 lines and a 36pt box at 40pt to 8', async () => {
    const { zip, slides } = await readDeck(new Uint8Array(readFileSync(week3Path)))
    expect(maxLines(await measureBody(zip, slides[14]!.path))).toBe(7)
    expect(maxLines(await measureBody(zip, slides[67]!.path))).toBe(8)
  })
})
