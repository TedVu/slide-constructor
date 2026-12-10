import { describe, expect, it } from 'vitest'
import { formatLyrics } from '../../../src/lib/lyrics/format'

describe('formatLyrics', () => {
  it('puts each sentence on its own line, keeping `!` inside the line', () => {
    expect(formatLyrics('Hãy dọn đường Chúa đi! Hãy dọn đường Chúa đi. Đồi cao hãy san bằng!')).toBe(
      'Hãy dọn đường Chúa đi! Hãy dọn đường Chúa đi.\nĐồi cao hãy san bằng!',
    )
  })

  it('adds the missing period before a capitalised word that starts a new sentence', () => {
    expect(formatLyrics('Hố sâu bạt cho phẳng Vì này đây Chúa đến')).toBe('Hố sâu bạt cho phẳng.\nVì này đây Chúa đến.')
  })

  it('keeps capitalised names together instead of breaking them into sentences', () => {
    expect(formatLyrics('xin thương cho Vị Công Chính mau giáng trần')).toBe('Xin thương cho Vị Công Chính mau giáng trần.')
    expect(formatLyrics('Cung chúc Trinh Vương không hề nhiễm tội')).toBe('Cung chúc Trinh Vương không hề nhiễm tội.')
    expect(formatLyrics('khao khát một Vị Thiên Sai, đem ánh hồng')).toBe('Khao khát một Vị Thiên Sai, đem ánh hồng.')
    expect(formatLyrics('ngợi chúc Mẹ Thiên Đình. Cung chúc')).toBe('Ngợi chúc Mẹ Thiên Đình.\nCung chúc.')
    expect(formatLyrics('tội đời Lạy Cha khoan nhân')).toBe('Tội đời.\nLạy Cha khoan nhân.')
  })

  it('does not break before words that are always capitalised', () => {
    expect(formatLyrics('chờ mong Chúa đến xin Mẹ thương')).toBe('Chờ mong Chúa đến xin Mẹ thương.')
  })

  it('capitalises after . ! ?', () => {
    expect(formatLyrics('Mừng vui lên anh em! vì Chúa sắp đến rồi. ngài đến')).toBe(
      'Mừng vui lên anh em! Vì Chúa sắp đến rồi.\nNgài đến.',
    )
  })

  it('ends the section with a period instead of a colon', () => {
    expect(formatLyrics('không còn khổ đau:')).toBe('Không còn khổ đau.')
    expect(formatLyrics('Ca tụng Mẹ suốt đời!')).toBe('Ca tụng Mẹ suốt đời!')
  })

  it('keeps text in parentheses as it is', () => {
    expect(formatLyrics('thân lúa miến (gieo vào lòng đời) gieo vào lòng đời.')).toBe(
      'Thân lúa miến (gieo vào lòng đời) gieo vào lòng đời.',
    )
  })

  it('is idempotent', () => {
    const once = formatLyrics('Xin cho lòng chúng con. Một thế giới không còn khổ đau:')
    expect(formatLyrics(once)).toBe(once)
  })
})
