/**
 * VNI-Windows → Unicode.
 *
 * Older Vietnamese sheet music uses "VNI" fonts. The PDF text holds a base letter followed by
 * Latin-1 characters that the font draws as diacritics, e.g. `Ñöôøng` = `Đường`.
 */

const ACUTE = '́'
const GRAVE = '̀'
const HOOK = '̉'
const TILDE = '̃'
const DOT = '̣'
const CIRCUMFLEX = '̂'
const BREVE = '̆'
const HORN = '̛'

/** Characters that stand for a whole letter on their own. */
const LETTERS: Record<string, string> = {
  ñ: 'đ',
  Ñ: 'Đ',
  ô: 'o' + HORN,
  Ô: 'O' + HORN,
  ö: 'u' + HORN,
  Ö: 'U' + HORN,
  æ: 'i' + HOOK,
  Æ: 'I' + HOOK,
  ó: 'i' + TILDE,
  Ó: 'I' + TILDE,
  ò: 'i' + DOT,
  Ò: 'I' + DOT,
  î: 'y' + DOT,
  Î: 'Y' + DOT,
}

/** Characters that add diacritics to the vowel before them. */
const MARKS: Record<string, string> = {
  ù: ACUTE,
  ø: GRAVE,
  û: HOOK,
  õ: TILDE,
  ï: DOT,
  â: CIRCUMFLEX,
  ê: BREVE,
  á: CIRCUMFLEX + ACUTE,
  à: CIRCUMFLEX + GRAVE,
  å: CIRCUMFLEX + HOOK,
  ã: CIRCUMFLEX + TILDE,
  ä: CIRCUMFLEX + DOT,
  é: BREVE + ACUTE,
  è: BREVE + GRAVE,
  ú: BREVE + HOOK,
  ü: BREVE + TILDE,
  ë: BREVE + DOT,
}

const VOWEL = /[aeouyAEOUY]/

/** Convert VNI-Windows encoded text to NFC Unicode. Plain ASCII passes through unchanged. */
export function decodeVni(text: string): string {
  let out = ''
  let prevIsVowel = false
  for (const ch of text) {
    const mark = MARKS[ch] ?? MARKS[ch.toLowerCase()]
    if (prevIsVowel && mark !== undefined) {
      out += mark
      continue // a vowel takes at most one VNI mark character
    }
    const letter = LETTERS[ch]
    if (letter !== undefined) {
      out += letter
      prevIsVowel = ch.toLowerCase() === 'ô' || ch.toLowerCase() === 'ö' // ơ/ư can take a tone mark
      continue
    }
    out += ch
    prevIsVowel = VOWEL.test(ch)
  }
  return out.normalize('NFC')
}

const UNICODE_VI = /[Ạ-ỹơưăđĐƠƯĂ]/
const VNI_ONLY = /[ñÑöÖøØïÏåäëÅÄËæÆîÎ]|[aeouyAEOUY][ùûõÙÛÕ]/

/** True when text looks VNI-encoded rather than real Unicode Vietnamese. */
export function looksLikeVni(text: string): boolean {
  if (UNICODE_VI.test(text)) return false
  return VNI_ONLY.test(text)
}

/**
 * VISCII bytes 0x80–0xFF, read by pdf.js as the same Latin-1 code points. Some sheet music
 * sets the composer's credit in a VISCII font (`NhÕc & L¶i` = `Nhạc & Lời`).
 */
const VISCII_HIGH =
  'ẠẮẰẶẤẦẨẬẼẸẾỀỂỄỆỐỒỔỖỘỢỚỜỞỊỎỌỈỦŨỤỲ' +
  'ÕắằặấầẩậẽẹếềểễệốồổỗỠƠộờởịỰỨỪỬơớƯ' +
  'ÀÁÂÃẢĂẳẵÈÉÊẺÌÍĨỳĐứÒÓÔạỷừửÙÚỹỵÝỡư' +
  'àáâãảăữẫèéêẻìíĩỉđựòóôõỏọụùúũủýợỮ'

/** Convert VISCII-encoded text to NFC Unicode. ASCII passes through unchanged. */
export function decodeViscii(text: string): string {
  let out = ''
  for (const ch of text) {
    // pdf.js reads byte 0xB5 (µ, micro sign) as the Greek μ (U+03BC): `chuμc` = `chuộc`.
    const code = ch === 'μ' ? 0xb5 : ch.charCodeAt(0)
    out += code >= 0x80 && code <= 0xff ? (VISCII_HIGH[code - 0x80] ?? ch) : ch
  }
  return out.normalize('NFC')
}

/**
 * True when text looks VISCII-encoded: a lowercase letter followed by an uppercase Latin-1
 * letter or a Latin-1 symbol (`NhÕc`, `L¶i`, `HuÏnh`) never happens in real Unicode Vietnamese,
 * and VNI puts its lowercase marks after lowercase vowels instead.
 *
 * A lowercase letter followed by a Latin-1 symbol (0xA1–0xBF: `ngß¶i`, `½i`, `l¥m`) is VISCII
 * on its own: VNI never uses those bytes, and VISCII lyrics do have VNI-looking vowel pairs
 * (`Loài`, Loài Người Ơi).
 */
export function looksLikeViscii(text: string): boolean {
  if (/\p{Ll}[¡-¿μ]/u.test(text)) return true
  return /\p{Ll}[ -¿À-Þ]/u.test(text) && !/[aeouy][ùøûõïâêáàåãäéèúüë]/u.test(text)
}

/** Normalize Vietnamese text: Icelandic Ð (U+00D0) → Đ (U+0110), then NFC. */
export function normalizeVi(text: string): string {
  return text.replaceAll('Ð', 'Đ').normalize('NFC')
}
