import { describe, expect, it } from 'vitest'
import type { SongSectionRange } from '../../src/lib/detect/findSongSections'
import {
  assignToSlots,
  canReplace,
  isPdf,
  isPptx,
  outputName,
  rangeProblems,
  sectionLabels,
  slotFromPdf,
  type SongSlot,
} from '../../src/state'
import { vi } from '../../src/strings.vi'

const range = (start: number, end: number): SongSectionRange => ({ start, end, title: 'X', author: 'Y' })
const ready = (title = 'Bài', text = 'Lời'): SongSlot => ({
  status: 'ready',
  song: { title, author: '', sections: [{ kind: 'verse', text }] },
})

describe('file names', () => {
  it('recognises .pptx and .pdf in any case', () => {
    expect(isPptx('Lễ.PPTX')).toBe(true)
    expect(isPptx('le.ppt')).toBe(false)
    expect(isPdf('1 Bài.pdf')).toBe(true)
    expect(isPdf('bai.docx')).toBe(false)
  })

  it('names the output <original>-updated.pptx', () => {
    expect(outputName('CHÚA NHẬT TUẦN 2.pptx')).toBe('CHÚA NHẬT TUẦN 2-updated.pptx')
  })
})

describe('assignToSlots', () => {
  it('puts numbered files into their slot, whatever the drop order', () => {
    expect(assignToSlots(['3 Để Chúa Đến.pdf', '1 Hãy Dọn Đường.pdf', '2 thân lúa.pdf'], 4, [false, false, false, false])).toEqual([
      [1, 0],
      [2, 1],
      [0, 2],
    ])
  })

  it('fills the remaining empty slots with unnumbered files, skipping filled ones', () => {
    expect(assignToSlots(['abc.pdf', '2 x.pdf', 'def.pdf'], 3, [true, false, false])).toEqual([
      [1, 1],
      [0, 2],
    ])
  })

  it('ignores numbers outside the slot range', () => {
    expect(assignToSlots(['9 x.pdf'], 2, [false, false])).toEqual([[0, 0]])
  })
})

describe('rangeProblems', () => {
  it('accepts the sample ranges', () => {
    expect(rangeProblems([range(14, 19), range(38, 41), range(57, 63), range(65, 69)], 74)).toEqual([])
  })

  it('reports out-of-range, reversed and overlapping ranges in Vietnamese', () => {
    expect(rangeProblems([range(0, 3)], 10)).toEqual([vi.rangeInvalid(1, 10)])
    expect(rangeProblems([range(5, 4)], 10)).toEqual([vi.rangeInvalid(1, 10)])
    expect(rangeProblems([range(1, 5), range(5, 6)], 10)).toEqual([vi.rangeOverlap(1, 2)])
  })
})

describe('canReplace', () => {
  const ranges = [range(1, 2), range(4, 5)]
  it('needs a deck and a complete song in every slot', () => {
    expect(canReplace(true, ranges, 6, [ready(), ready()])).toBe(true)
    expect(canReplace(false, ranges, 6, [ready(), ready()])).toBe(false)
    expect(canReplace(true, ranges, 6, [ready(), { status: 'empty' }])).toBe(false)
    expect(canReplace(true, ranges, 6, [ready(), { status: 'loading', fileName: 'a.pdf' }])).toBe(false)
    expect(canReplace(true, ranges, 6, [ready(), ready('')])).toBe(false)
    expect(canReplace(true, ranges, 6, [ready(), ready('Bài', '  ')])).toBe(false)
    expect(canReplace(true, [], 6, [])).toBe(false)
    expect(canReplace(true, [range(1, 9)], 6, [ready()])).toBe(false)
  })
})

describe('slotFromPdf', () => {
  it('shows the no-text message and an empty editor for a PDF without lyrics', () => {
    const slot = slotFromPdf('scan.pdf', { title: '', author: '', sections: [] })
    expect(slot).toMatchObject({ status: 'ready', notice: vi.pdfNoText })
    expect(slot.status === 'ready' && slot.song.sections).toEqual([{ kind: 'verse', text: '' }])
  })

  it('asks to check the lyrics otherwise', () => {
    const song = { title: 'Bài', author: '', sections: [{ kind: 'verse' as const, text: 'Lời' }] }
    expect(slotFromPdf('a.pdf', song)).toEqual({ status: 'ready', fileName: 'a.pdf', song, notice: vi.checkLyrics })
  })
})

describe('sectionLabels', () => {
  it('numbers verses in order and labels the chorus', () => {
    expect(
      sectionLabels([
        { kind: 'chorus', text: '' },
        { kind: 'verse', text: '' },
        { kind: 'verse', text: '' },
      ]),
    ).toEqual([vi.chorus, vi.verse(1), vi.verse(2)])
  })
})
