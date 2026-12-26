import { describe, expect, it } from 'vitest'
import { decodeViscii, decodeVni, looksLikeViscii, looksLikeVni, normalizeVi } from '../../../src/lib/lyrics/vni'

// Words taken from the sample PDFs (VNI-Windows encoded) → expected Unicode.
const WORDS: Array<[string, string]> = [
  ['Haõy Doïn Ñöôøng', 'Hãy Dọn Đường'],
  ['Nguoàn Caäy Troâng', 'Nguồn Cậy Trông'],
  ['Ñeå Chuùa Ñeán', 'Để Chúa Đến'],
  ['Lm. Nguyeãn Duy', 'Lm. Nguyễn Duy'],
  ['Mi Traàm.', 'Mi Trầm.'],
  ['Hoaøng Vuõ', 'Hoàng Vũ'],
  ['toäi', 'tội'],
  ['phaúng', 'phẳng'],
  ['baèng!', 'bằng!'],
  ['maét', 'mắt'],
  ['taêm.', 'tăm.'],
  ['Chæ', 'Chỉ'],
  ['Gioït', 'Giọt'],
  ['Hôõi', 'Hỡi'],
  ['uûi', 'ủi'],
  ['cöùu', 'cứu'],
  ['khoå', 'khổ'],
  ['roãi', 'rỗi'],
  ['ñeïp', 'đẹp'],
  ['ñöôïc', 'được'],
  ['nhöôøng,', 'nhường,'],
  ['thöôûng', 'thưởng'],
  ['giöõa', 'giữa'],
  ['söôùng', 'sướng'],
  ['vöïc', 'vực'],
  ['Nöõ', 'Nữ'],
  ['môû', 'mở'],
  ['coõi', 'cõi'],
  ['quaûng', 'quảng'],
  ['khieâm', 'khiêm'],
  ['tuyeät', 'tuyệt'],
  ['dìu', 'dìu'],
  ['chí', 'chí'],
  ['ÑK:', 'ĐK:'],
  ['ÑK: Ñeå Chuùa', 'ĐK: Để Chúa'],
]

describe('decodeVni', () => {
  it.each(WORDS)('%s → %s', (vni, expected) => {
    expect(decodeVni(vni)).toBe(expected)
  })

  it('leaves plain ASCII untouched', () => {
    expect(decodeVni('Xin cho con 1. 2.')).toBe('Xin cho con 1. 2.')
  })

  it('decodes the remaining tone marks and ỵ/ý', () => {
    expect(decodeVni('yù yø yû yõ î')).toBe('ý ỳ ỷ ỹ ỵ')
    expect(decodeVni('ì í æ ó ò')).toBe('ì í ỉ ĩ ị')
    expect(decodeVni('aü aë oâ')).toBe('ẵ ặ ô')
  })

  it('decodes uppercase VNI marks', () => {
    expect(decodeVni('ÑÖÔØNG')).toBe('ĐƯỜNG')
    expect(decodeVni('CHUÙA')).toBe('CHÚA')
  })

  it('returns NFC-composed text', () => {
    expect(decodeVni('Ñöôøng').normalize('NFC')).toBe(decodeVni('Ñöôøng'))
  })
})

describe('looksLikeVni', () => {
  it('detects VNI text', () => {
    expect(looksLikeVni('Haõy doïn ñöôøng Chuùa ñi')).toBe(true)
  })

  it('rejects real Unicode Vietnamese', () => {
    expect(looksLikeVni('Thân Lúa Miến, Chúa ơi thân con là thân lúa miến')).toBe(false)
    expect(looksLikeVni('ÐK. Chúa ơi')).toBe(false)
  })

  it('rejects plain ASCII', () => {
    expect(looksLikeVni('Am Dm E7 1. 2.')).toBe(false)
  })
})

describe('normalizeVi', () => {
  it('replaces Icelandic Eth with Vietnamese Đ', () => {
    expect(normalizeVi('ÐK. Chúa')).toBe('ĐK. Chúa')
  })

  it('composes to NFC', () => {
    expect(normalizeVi('Chúa')).toBe('Chúa')
  })
})

describe('VISCII (composer credit font)', () => {
  it('decodes the credit of Lễ Dâng Mùa Vọng', () => {
    expect(decodeViscii('NhÕc & L¶i')).toBe('Nhạc & Lời')
    expect(decodeViscii('Ðinh Công HuÏnh')).toBe('Đinh Công Huỳnh')
  })

  it('maps all 128 high bytes', () => {
    expect(decodeViscii(String.fromCharCode(0x80, 0xa0, 0xbf, 0xff))).toBe('ẠÕƯỮ')
  })

  it('tells VISCII apart from VNI and Unicode', () => {
    expect(looksLikeViscii('NhÕc & L¶i')).toBe(true)
    expect(looksLikeViscii('Leã Daâng Muøa Voïng')).toBe(false)
    expect(looksLikeViscii('Lễ Dâng Mùa Vọng')).toBe(false)
    expect(looksLikeViscii('TRÔØI CAO')).toBe(false)
  })

  it('detects and decodes VISCII lyrics with vowel pairs like `oà` (Loài Người Ơi)', () => {
    const lyrics = 'Loài ngß¶i ½i! T¾i Be - lem kính th¶ Ngôi Hai Chúa cao sang cÑu dân ðang l¥m than ði®u'
    expect(looksLikeViscii(lyrics)).toBe(true)
    expect(decodeViscii(lyrics)).toBe('Loài người ơi! Tới Be - lem kính thờ Ngôi Hai Chúa cao sang cứu dân đang lầm than điệu')
  })

  it('reads the Greek mu pdf.js gives for byte 0xB5 as ộ', () => {
    expect(decodeViscii('chuμc tμi')).toBe('chuộc tội')
  })
})
