import { describe, expect, it } from 'vitest'
import { orderSections } from '../../../src/lib/layout/order'
import { countLines, fits, splitToFit, type TextBox } from '../../../src/lib/layout/split'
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

const BOX: TextBox = { widthPt: 682, heightPt: 376, sizePt: 40 } // 28 chars × 7 lines

describe('splitToFit', () => {
  it('counts word-wrapped lines', () => {
    expect(countLines('a'.repeat(28), BOX)).toBe(1)
    expect(countLines(`${'a'.repeat(20)} ${'b'.repeat(10)}`, BOX)).toBe(2)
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

describe.skipIf(!fixturesPresent)('fit estimate calibrated on the sample deck', () => {
  it('every existing song slide fits, and 1.2× the longest of each size does not', async () => {
    const { zip, slides } = await readDeck(readLocal('deck.pptx'))
    const songSlides = [14, 15, 16, 17, 18, 19, 38, 39, 40, 41, 57, 58, 59, 60, 61, 62, 63, 65, 66, 67, 68, 69]
    const longest = new Map<number, { text: string; box: TextBox }>()
    for (const n of songSlides) {
      const text = slides[n - 1]!.body!
      const box = await measureBody(zip, slides[n - 1]!.path)
      expect(fits(text, box), `slide ${n}`).toBe(true)
      if (text.length > (longest.get(box.sizePt)?.text.length ?? 0)) longest.set(box.sizePt, { text, box })
    }
    for (const [size, { text, box }] of longest) {
      expect(fits(`${text} ${text.slice(0, text.length / 5)}`, box), `${size}pt`).toBe(false)
    }
  })
})
