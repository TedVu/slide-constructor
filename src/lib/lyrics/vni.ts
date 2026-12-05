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

/** Normalize Vietnamese text: Icelandic Ð (U+00D0) → Đ (U+0110), then NFC. */
export function normalizeVi(text: string): string {
  return text.replaceAll('Ð', 'Đ').normalize('NFC')
}
