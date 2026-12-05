import { cleanAuthor } from '../lyrics/buildSong'
import { findPlaceholder } from './readDeck'
import { NS, children, parseXml, path, serializeXml, type Document, type Element } from './xml'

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

/**
 * Put `text` into the slide's body placeholder. The first paragraph with text is the template:
 * it keeps its `<a:pPr>` and `<a:endParaRPr>`, and its runs become one run per line that copies
 * the first run's `<a:rPr>`. Other paragraphs with text are removed; empty paragraphs (spacing)
 * are kept. Lines (`\n`) become separate paragraphs with the same formatting.
 *
 * `align: 'left'` sets `algn="l"` on the lyric paragraphs. The sample deck's layout justifies
 * body text, which opens wide gaps on lines with long words; the user chose left alignment for
 * new song slides (2026-12-04). It is the only formatting the app changes.
 */
export function setBodyText(slideXml: string, text: string, options: { align?: 'left' } = {}): string {
  const doc = parseXml(slideXml)
  const body = txBody(doc, 'body')
  const paragraphs = children(body, NS.a, 'p')
  const template = paragraphs.find(hasText) ?? paragraphs[0]
  if (!template) throw new Error('Body placeholder has no paragraph')
  const firstRun = runs(template)[0]

  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l !== '')
  const newParagraphs = lines.map((line, i) => {
    const p = i === 0 ? template : (template.cloneNode(true) as Element)
    setRuns(p, [makeRun(doc, viRunProps(doc, firstRun), line)])
    if (options.align === 'left') leftAlign(doc, p)
    return p
  })
  let anchor = template
  for (const p of newParagraphs.slice(1)) {
    body.insertBefore(p, anchor.nextSibling)
    anchor = p
  }
  for (const p of paragraphs) if (p !== template && hasText(p)) body.removeChild(p)
  return serializeXml(doc)
}

/** Set `algn="l"` on a paragraph, creating `<a:pPr>` (always the first child) if needed. */
function leftAlign(doc: Document, p: Element): void {
  let pPr = children(p, NS.a, 'pPr')[0]
  if (!pPr) {
    pPr = doc.createElementNS(NS.a, 'a:pPr')
    p.insertBefore(pPr, p.firstChild)
  }
  pPr.setAttribute('algn', 'l')
}

const DASH = /[–-]/

/**
 * Write `TITLE –AUTHOR` into the title placeholder, uppercased for Vietnamese. The title gets the
 * first run's style (32pt) and the author the style of the run holding the dash (20pt). The
 * spacing around the dash follows the template (`NAME –AUTHOR` or `NAME–AUTHOR`).
 */
export function setTitle(slideXml: string, title: string, rawAuthor: string): string {
  const author = cleanAuthor(rawAuthor)
  const doc = parseXml(slideXml)
  const body = txBody(doc, 'title')
  const p = children(body, NS.a, 'p').find(hasText) ?? children(body, NS.a, 'p')[0]
  if (!p) throw new Error('Title placeholder has no paragraph')
  const templateRuns = runs(p)
  const titleRun = templateRuns[0]
  const authorRun = templateRuns.find((r) => DASH.test(r.textContent ?? '')) ?? templateRuns.at(-1)

  const oldText = templateRuns.map((r) => r.textContent ?? '').join('')
  const sep = /(\s*)([–-])(\s*)/.exec(oldText)
  const [, before = ' ', dash = '–', after = ''] = sep ?? []

  const upper = (s: string): string => s.trim().replace(/\s+/g, ' ').toLocaleUpperCase('vi')
  const newRuns =
    author.trim() === ''
      ? [makeRun(doc, viRunProps(doc, titleRun), upper(title))]
      : [
          makeRun(doc, viRunProps(doc, titleRun), upper(title) + before),
          makeRun(doc, viRunProps(doc, authorRun), dash + after + upper(author)),
        ]
  setRuns(p, newRuns)
  return serializeXml(doc)
}
