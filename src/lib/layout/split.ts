/** The text area of a slide's body placeholder, in points, and its font size. */
export interface TextBox {
  widthPt: number
  heightPt: number
  sizePt: number
  /** Extra space after every character (`spc`), in points; the deck uses -1.7pt. */
  spacingPt?: number
}

/**
 * Advance widths of bold Verdana (the deck's body font) in em, read from verdanab.ttf.
 * Vietnamese letters are as wide as their base letter (`ế` = `e`), except ơ/ư with a horn.
 */
const VERDANA_BOLD: Record<string, number> = {
  ' ': 0.342, '!': 0.402, '"': 0.587, '#': 0.867, '$': 0.711, '%': 1.272, '&': 0.862, "'": 0.332,
  '(': 0.543, ')': 0.543, '*': 0.711, '+': 0.867, ',': 0.361, '-': 0.48, '.': 0.361, '/': 0.689,
  '0': 0.711, '1': 0.711, '2': 0.711, '3': 0.711, '4': 0.711, '5': 0.711, '6': 0.711, '7': 0.711,
  '8': 0.711, '9': 0.711, ':': 0.402, ';': 0.402, '<': 0.867, '=': 0.867, '>': 0.867, '?': 0.617,
  '@': 0.964, A: 0.776, B: 0.762, C: 0.724, D: 0.83, E: 0.683, F: 0.65, G: 0.811, H: 0.837,
  I: 0.546, J: 0.555, K: 0.771, L: 0.637, M: 0.948, N: 0.847, O: 0.85, P: 0.733, Q: 0.85, R: 0.782,
  S: 0.71, T: 0.682, U: 0.812, V: 0.764, W: 1.128, X: 0.764, Y: 0.737, Z: 0.692, '[': 0.543,
  ']': 0.543, a: 0.668, b: 0.699, c: 0.588, d: 0.699, e: 0.664, f: 0.422, g: 0.699, h: 0.712,
  i: 0.342, j: 0.403, k: 0.671, l: 0.342, m: 1.058, n: 0.712, o: 0.687, p: 0.699, q: 0.699,
  r: 0.497, s: 0.593, t: 0.456, u: 0.712, v: 0.65, w: 0.979, x: 0.669, y: 0.651, z: 0.597,
  Đ: 0.83, đ: 0.699, Ơ: 0.914, ơ: 0.687, Ư: 0.846, ư: 0.742, '–': 0.711, '…': 1.049, '“': 0.587,
  '”': 0.587,
}
/** Width of a character missing from the table: wider than most, to err on the safe side. */
const DEFAULT_EM = 0.75
const LINE_HEIGHT = 1.2

function charEm(ch: string): number {
  const direct = VERDANA_BOLD[ch]
  if (direct !== undefined) return direct
  const decomposed = ch.normalize('NFD')
  // ơ/ư keep their horn (U+031B) after decomposition; their width is in the table.
  const horn = decomposed.includes('\u031B')
  const base = decomposed[0] ?? ch
  const key = horn ? (base === base.toUpperCase() ? (base === 'O' ? 'Ơ' : 'Ư') : base === 'o' ? 'ơ' : 'ư') : base
  return VERDANA_BOLD[key] ?? DEFAULT_EM
}

/** Width of `text` in points in `box`'s font size and character spacing. */
export function textWidth(text: string, box: TextBox): number {
  let width = 0
  for (const ch of text.normalize('NFC')) width += charEm(ch) * box.sizePt + (box.spacingPt ?? 0)
  return width
}

/**
 * Number of lines `text` takes when word-wrapped in `box`, the way PowerPoint wraps: a word
 * moves to the next line when it would cross the right edge; `\n` starts a new line. Checked
 * against PowerPoint's own line count on the final deck (2026-12-06).
 */
export function countLines(text: string, box: TextBox): number {
  const space = textWidth(' ', box)
  let lines = 0
  for (const paragraph of text.split('\n')) {
    let used = 0
    lines++
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const w = textWidth(word, box)
      const need = used === 0 ? w : used + space + w
      if (need <= box.widthPt) used = need
      else if (used === 0) {
        lines += Math.ceil(w / box.widthPt) - 1 // a word longer than a line breaks
        used = w % box.widthPt
      } else {
        lines++
        used = Math.min(w, box.widthPt)
      }
    }
  }
  return lines
}

export function maxLines(box: TextBox): number {
  return Math.floor(box.heightPt / (box.sizePt * LINE_HEIGHT))
}

export function fits(text: string, box: TextBox): boolean {
  return countLines(text, box) <= maxLines(box)
}

const SENTENCE_END = /(?<=[.!?;])\s+/
const CLAUSE_END = /(?<=[,:])\s+/

/** Greedily pack pieces into chunks that fit; pieces that don't fit alone are split finer. */
function pack(pieces: string[], box: TextBox, sep: string, finer: (piece: string) => string[]): string[] {
  const chunks: string[] = []
  let current = ''
  for (const piece of pieces) {
    const candidate = current ? `${current}${sep}${piece}` : piece
    if (fits(candidate, box)) {
      current = candidate
      continue
    }
    if (current) chunks.push(current)
    if (fits(piece, box)) current = piece
    else {
      const parts = finer(piece)
      chunks.push(...parts.slice(0, -1))
      current = parts.at(-1) ?? ''
    }
  }
  if (current) chunks.push(current)
  return chunks
}

/**
 * Split text across as many slides as needed so that each part fits. Lines (`\n`) are kept
 * whole where possible; a line too long for one slide breaks at the end of a sentence, then at
 * a comma, then between words. Nothing is dropped or shrunk.
 */
export function splitToFit(text: string, box: TextBox): string[] {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
  const clean = lines.join('\n')
  if (fits(clean, box)) return [clean]
  const byWords = (s: string): string[] => pack(s.split(' '), box, ' ', (w) => [w])
  const byClauses = (s: string): string[] => pack(s.split(CLAUSE_END), box, ' ', byWords)
  const bySentences = (s: string): string[] => pack(s.split(SENTENCE_END), box, ' ', byClauses)
  return balance(pack(lines, box, '\n', bySentences), box)
}

/**
 * Greedy packing can leave a short last slide (`8 lines + 1 line`). Move whole lines from the
 * end of each slide to the next while both still fit and the next stays shorter.
 */
function balance(chunks: string[], box: TextBox): string[] {
  const out = chunks.map((c) => c.split('\n'))
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i]!
    const b = out[i + 1]!
    while (a.length > 1) {
      const moved = [a.at(-1)!, ...b]
      const rest = a.slice(0, -1)
      if (!fits(moved.join('\n'), box) || countLines(moved.join('\n'), box) > countLines(rest.join('\n'), box)) break
      b.unshift(a.pop()!)
    }
  }
  return out.map((lines) => lines.join('\n'))
}
