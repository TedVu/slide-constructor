import { cleanAuthor } from '../lyrics/buildSong'
import { findPlaceholder } from './readDeck'
import { NS, children, descendants, parseXml, path, serializeXml, type Document, type Element } from './xml'

/** Run-level content that gets replaced: text runs, line breaks and fields. */
const RUN_CONTENT = new Set(['r', 'br', 'fld'])

const runs = (p: Element): Element[] => children(p, NS.a, 'r')
const hasText = (p: Element): boolean => runs(p).some((r) => (r.textContent ?? '') !== '')

function txBody(doc: Document, kind: 'title' | 'body'): Element {
  const sp = findPlaceholder(doc, kind)
  const body = sp && path(sp, ['p:txBody'])
  if (!body) throw new Error(`Slide has no ${kind} placeholder with text`)
  return body
}

/** A copy of a run's `<a:rPr>` for new text: Vietnamese language, no spell-check error flag. */
function viRunProps(doc: Document, template: Element | undefined): Element {
  const rPr = template
    ? (children(template, NS.a, 'rPr')[0]?.cloneNode(true) as Element | undefined)
    : undefined
  const props = rPr ?? doc.createElementNS(NS.a, 'a:rPr')
  props.setAttribute('lang', 'vi-VN')
  props.removeAttribute('err')
  return props
}

/** Author size relative to the title in the decks' own titles: 20pt next to a 32pt title. */
const AUTHOR_RATIO = 2000 / 3200

/**
 * Run properties for an author when the old title had no author run (e.g. a blank `Nhập lễ`
 * slot): the title's style, scaled down as in the decks' titles. At the title's own 32pt the
 * author wrapped the title onto the lyrics (2026-12-11).
 */
function addedAuthorProps(doc: Document, titleRun: Element | undefined): Element {
  const props = viRunProps(doc, titleRun)
  const titleSize = Number(props.getAttribute('sz'))
  const size = titleSize > 0 ? Math.round((titleSize * AUTHOR_RATIO) / 100) * 100 : 2000
  props.setAttribute('sz', String(size))
  return props
}

function makeRun(doc: Document, rPr: Element, text: string): Element {
  const r = doc.createElementNS(NS.a, 'a:r')
  r.appendChild(rPr)
  const t = doc.createElementNS(NS.a, 'a:t')
  t.appendChild(doc.createTextNode(text))
  r.appendChild(t)
  return r
}

/** Replace a paragraph's runs with `newRuns`, keeping `<a:pPr>` and `<a:endParaRPr>`. */
function setRuns(p: Element, newRuns: Element[]): void {
  for (let n = p.firstChild; n; ) {
    const next = n.nextSibling
    const el = n as Element
    if (n.nodeType === 1 && el.namespaceURI === NS.a && RUN_CONTENT.has(el.localName ?? '')) p.removeChild(n)
    n = next
  }
  const end = children(p, NS.a, 'endParaRPr')[0] ?? null
  for (const r of newRuns) p.insertBefore(r, end)
}

/** A verse number or chorus label at the start of a section: `1.`, `ĐK:`, `ĐK.`. */
const LABEL = /^(?:\d+\s*\.|[ĐÐ]K\s*[.:]?)/u
/** Red used for the label when the template has no label colour of its own (final deck). */
export const LABEL_COLOR = 'FF0000'

export interface BodyOptions {
  /** Paragraph alignment to set (`algn`); the template's is kept when omitted. */
  align?: 'ctr' | 'l'
  /** Write the leading label (`1.`, `ĐK:`) as its own run in the label colour. */
  redLabel?: boolean
  /**
   * Font size for the new text, in points. Only a size the same song already uses on another
   * slide (its ĐK slides at 36pt, say), so that a section fits on one slide (user, 2026-12-14).
   */
  sizePt?: number
}

const fillColor = (rPr: Element | undefined): string | undefined =>
  rPr ? descendants(rPr, NS.a, 'srgbClr')[0]?.getAttribute('val') ?? undefined : undefined

/** A copy of `rPr` with its fill replaced by a solid `color`. */
function withColor(doc: Document, rPr: Element, color: string): Element {
  for (const fill of children(rPr, NS.a, 'solidFill')) rPr.removeChild(fill)
  const fill = doc.createElementNS(NS.a, 'a:solidFill')
  const clr = doc.createElementNS(NS.a, 'a:srgbClr')
  clr.setAttribute('val', color)
  fill.appendChild(clr)
  // solidFill comes after ln and before effects/fonts in CT_TextCharacterProperties.
  const before = children(rPr, NS.a, 'ln')[0]?.nextSibling ?? rPr.firstChild
  rPr.insertBefore(fill, before)
  return rPr
}

/**
 * Put `text` into the slide's body placeholder, the way the choir's song slides are written:
 * one paragraph, lines (`\n`) separated by `<a:br>`. The first paragraph with text is the
 * template: it keeps its `<a:pPr>` and `<a:endParaRPr>`, and every run copies the template's
 * text run `<a:rPr>`. Every other paragraph is removed, empty ones too: an empty paragraph adds a
 * blank line that pushed 8-line slides into the title (PowerPoint check, 2026-12-06).
 *
 * With `redLabel`, a leading `1.` or `ĐK:` gets its own run: the template's label run style if
 * the old slide already had a coloured label, otherwise the text style in red (FF0000), as in
 * the final deck the user approved (2026-12-06). `align: 'ctr'` centres the lyrics, also as in
 * that deck. These are the only formatting changes the app makes.
 */
export function setBodyText(slideXml: string, text: string, options: BodyOptions = {}): string {
  const doc = parseXml(slideXml)
  const body = txBody(doc, 'body')
  const paragraphs = children(body, NS.a, 'p')
  const template = paragraphs.find(hasText) ?? paragraphs[0]
  if (!template) throw new Error('Body placeholder has no paragraph')

  // The old slide may already have a label run of its own colour (`ĐK.` red, text blue).
  const [first, second] = runs(template)
  const firstRPr = first && children(first, NS.a, 'rPr')[0]
  const secondRPr = second && children(second, NS.a, 'rPr')[0]
  const oldLabel =
    first !== undefined &&
    second !== undefined &&
    LABEL.test((first.textContent ?? '').trim()) &&
    (first.textContent ?? '').trim().replace(LABEL, '').trim() === '' &&
    fillColor(firstRPr) !== undefined &&
    fillColor(firstRPr) !== fillColor(secondRPr)
  const textRun = oldLabel ? second : first

  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '')
  const newRuns: Element[] = []
  lines.forEach((line, i) => {
    if (i > 0) {
      const br = doc.createElementNS(NS.a, 'a:br')
      br.appendChild(viRunProps(doc, textRun))
      newRuns.push(br)
    }
    const label = i === 0 && options.redLabel ? LABEL.exec(line)?.[0] : undefined
    if (label) {
      const labelProps = oldLabel ? viRunProps(doc, first) : withColor(doc, viRunProps(doc, textRun), LABEL_COLOR)
      newRuns.push(makeRun(doc, labelProps, label))
      const rest = line.slice(label.length)
      if (rest.trim() !== '') newRuns.push(makeRun(doc, viRunProps(doc, textRun), rest))
    } else newRuns.push(makeRun(doc, viRunProps(doc, textRun), line))
  })
  if (options.sizePt !== undefined) {
    const sz = String(Math.round(options.sizePt * 100))
    for (const run of newRuns) for (const rPr of children(run, NS.a, 'rPr')) rPr.setAttribute('sz', sz)
  }
  setRuns(template, newRuns)
  if (options.align) setAlign(doc, template, options.align)
  for (const p of paragraphs) if (p !== template) body.removeChild(p)
  return serializeXml(doc)
}

/** Set `algn` on a paragraph, creating `<a:pPr>` (always the first child) if needed. */
function setAlign(doc: Document, p: Element, align: 'ctr' | 'l'): void {
  let pPr = children(p, NS.a, 'pPr')[0]
  if (!pPr) {
    pPr = doc.createElementNS(NS.a, 'a:pPr')
    p.insertBefore(pPr, p.firstChild)
  }
  pPr.setAttribute('algn', align)
}

const DASH = /[–-]/

/**
 * Write `TITLE –AUTHOR` into the title placeholder. The title gets the first run's style (32pt)
 * and the author the style of the run holding the dash (20pt), written `NAME –AUTHOR`. Uppercase
 * (Vietnamese rules) only when the old title was uppercase; no author when the old title had no
 * author run.
 */
export function setTitle(slideXml: string, title: string, rawAuthor: string): string {
  const author = cleanAuthor(rawAuthor)
  const doc = parseXml(slideXml)
  const body = txBody(doc, 'title')
  const p = children(body, NS.a, 'p').find(hasText) ?? children(body, NS.a, 'p')[0]
  if (!p) throw new Error('Title placeholder has no paragraph')
  const templateRuns = runs(p)
  const titleRun = templateRuns[0]
  const authorRun = templateRuns.find((r) => DASH.test(r.textContent ?? ''))

  // Always `TÊN BÀI –TÁC GIẢ`, as in the final deck, even where the old title had no space.
  const [before, dash, after] = [' ', '–', '']

  // Follow the old title's casing: `TRONG RỪNG SÂU –LM. MI TRẦM` → uppercase; `Vui lên sion`
  // → the song's own casing (`Trời Cao Hỡi!`).
  const oldTitle = (p.textContent ?? '').split(DASH)[0] ?? ''
  const uppercase = !/\p{Ll}/u.test(oldTitle)
  const tidy = (s: string): string => {
    const t = s.trim().replace(/\s+/g, ' ')
    return uppercase ? t.toLocaleUpperCase('vi') : t
  }
  const newRuns =
    author.trim() === ''
      ? [makeRun(doc, viRunProps(doc, titleRun), tidy(title))]
      : [
          makeRun(doc, viRunProps(doc, titleRun), tidy(title) + before),
          makeRun(doc, authorRun ? viRunProps(doc, authorRun) : addedAuthorProps(doc, titleRun), dash + after + tidy(author)),
        ]
  setRuns(p, newRuns)
  return serializeXml(doc)
}

/**
 * Move the body box back inside the slide when it runs past the right edge, keeping its size.
 * The text is centred in the box, so a box sticking out cuts off the end of long lines: week 3's
 * slide 15 was 31–732pt wide on a 720pt slide (user report, 2026-12-14). Only the position
 * changes; a box wider than the slide starts at the left edge.
 */
export function keepBodyInsideSlide(slideXml: string, slideWidthEmu: number): string {
  const doc = parseXml(slideXml)
  const sp = findPlaceholder(doc, 'body')
  const off = sp && path(sp, ['p:spPr', 'a:xfrm', 'a:off'])
  const ext = sp && path(sp, ['p:spPr', 'a:xfrm', 'a:ext'])
  const x = Number(off?.getAttribute('x'))
  const cx = Number(ext?.getAttribute('cx'))
  if (!off || !Number.isFinite(x) || !Number.isFinite(cx) || x + cx <= slideWidthEmu) return slideXml
  off.setAttribute('x', String(Math.max(0, slideWidthEmu - cx)))
  return serializeXml(doc)
}
