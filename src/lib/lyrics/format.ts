/**
 * Tidy lyric text the way the choir's slides are written (final deck of 2026-12-06):
 * - a capitalised word that follows a word with no punctuation starts a new sentence, so a
 *   period goes before it (`cho phẳng Vì này` → `cho phẳng. Vì này`), unless the word is
 *   always capitalised (Chúa, Mẹ, Ngài, …);
 * - the first letter after `.`, `!` or `?` is capitalised;
 * - the section ends with `.` (`khổ đau:` → `khổ đau.`, `đến gần` → `đến gần.`);
 * - each sentence ending in `.` or `?` goes on its own line (`\n`). `!` stays inside the line:
 *   `Hãy dọn đường Chúa đi! Hãy dọn đường Chúa đi.` is one line.
 *
 * Text in parentheses is left as it is. Running it twice gives the same result.
 */

/** Words written with a capital letter in the middle of a sentence. */
const ALWAYS_CAPITAL = new Set(
  [
    'Chúa', 'Cha', 'Con', 'Mẹ', 'Ngài', 'Người', 'Trời', 'Thiên', 'Đức', 'Giêsu', 'Giê-su', 'Kitô',
    'Ki-tô', 'Maria', 'Ma-ri-a', 'Thánh', 'Thần', 'Ba', 'Ngôi', 'Vua', 'Nữ', 'Trinh', 'Đấng', 'Thầy',
    'Lời', 'Mình', 'Máu', 'Giuse', 'Gioan', 'Israel', 'Ít-ra-en', 'Sion', 'Xi-on', 'Giêrusalem',
    'Bêlem', 'Belem', 'Nadarét', 'Emmanuel', 'Emmanuen', 'Amen', 'Alleluia', 'Halleluia', 'Hội',
    'Cứu', 'Độ', 'Thể', 'Lavang', 'La', 'Vang', 'Việt', 'Nam',
  ].map((w) => w.normalize('NFC')),
)

const bare = (word: string): string => word.replace(/^[("'“‘]+|[)"'”’.,!?:;…]+$/gu, '')

export const isAlwaysCapital = (word: string): boolean => ALWAYS_CAPITAL.has(bare(word))

const startsUpper = (word: string): boolean => /^\p{Lu}/u.test(bare(word))
const endsWithLetter = (word: string): boolean => /[\p{L}\p{N}]$/u.test(word)
const capitalize = (word: string): string => word.replace(/\p{L}/u, (c) => c.toLocaleUpperCase('vi'))

export function formatLyrics(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length === 0) return ''
  let depth = 0
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!
    const prev = words[i - 1]
    const inParens = depth > 0 || word.startsWith('(')
    if (prev !== undefined && !inParens) {
      // A run of capitalised words is a name (`Vị Công Chính`, `Trinh Vương`, `Vị Thiên Sai`),
      // not a new sentence. Words that are always capitalised don't make a name on their own:
      // `đời Lạy Cha khoan nhân` is still a new sentence.
      const nameWord = (w: string | undefined): boolean => w !== undefined && startsUpper(w) && !isAlwaysCapital(w)
      const next = words[i + 1]
      const inName =
        startsUpper(prev) || nameWord(next) || (next !== undefined && isAlwaysCapital(next) && nameWord(words[i + 2]))
      if (endsWithLetter(prev) && startsUpper(word) && !isAlwaysCapital(word) && !inName) words[i - 1] = `${prev}.`
      if (/[.!?…]$/u.test(words[i - 1]!)) words[i] = capitalize(word)
    }
    depth += (word.match(/\(/g) ?? []).length - (word.match(/\)/g) ?? []).length
    depth = Math.max(0, depth)
  }
  words[0] = capitalize(words[0]!)
  const last = words.length - 1
  words[last] = words[last]!.replace(/[,:;]+$/u, '')
  if (!/[.!?…)]$/u.test(words[last]!)) words[last] += '.'

  // One sentence per line.
  let out = ''
  depth = 0
  for (const [i, word] of words.entries()) {
    if (i > 0) out += /[.?]$/u.test(words[i - 1]!) && depth === 0 ? '\n' : ' '
    out += word
    depth = Math.max(0, depth + (word.match(/\(/g) ?? []).length - (word.match(/\)/g) ?? []).length)
  }
  return out
}
