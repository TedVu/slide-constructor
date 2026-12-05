/** The text area of a slide's body placeholder, in points, and its font size. */
export interface TextBox {
  widthPt: number
  heightPt: number
  sizePt: number
}

/**
 * Average character width as a fraction of the font size. Calibrated so that the longest song
 * slides in the sample deck (bold Verdana, the deck's body font) just fit: wide enough to err on
 * the side of splitting early.
 */
const CHAR_EM = 0.6
const LINE_HEIGHT = 1.2

/** Number of lines `text` takes when word-wrapped in `box`. */
export function countLines(text: string, box: TextBox): number {
  const perLine = Math.max(1, Math.floor(box.widthPt / (box.sizePt * CHAR_EM)))
  let lines = 0
  for (const paragraph of text.split('\n')) {
    let used = 0
    lines++
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const need = used === 0 ? word.length : used + 1 + word.length
      if (need <= perLine) used = need
      else if (used === 0) {
        lines += Math.ceil(word.length / perLine) - 1 // a word longer than a line breaks
        used = word.length % perLine || perLine
      } else {
        lines++
        used = Math.min(word.length, perLine)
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
function pack(pieces: string[], box: TextBox, finer: (piece: string) => string[]): string[] {
  const chunks: string[] = []
  let current = ''
  for (const piece of pieces) {
    const candidate = current ? `${current} ${piece}` : piece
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
 * Split text across as many slides as needed so that each part fits, breaking at the end of a
 * sentence where possible, then at a comma, then between words. Nothing is dropped or shrunk.
 */
export function splitToFit(text: string, box: TextBox): string[] {
  const clean = text.replace(/[ \t]+/g, ' ').trim()
  if (fits(clean, box)) return [clean]
  const byWords = (s: string): string[] => pack(s.split(' '), box, (w) => [w])
  const byClauses = (s: string): string[] => pack(s.split(CLAUSE_END), box, byWords)
  return pack(clean.split(SENTENCE_END), box, byClauses)
}
