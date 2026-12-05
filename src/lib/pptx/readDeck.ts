import JSZip from 'jszip'
import { readRels, readXml, relKind, resolveTarget } from './package'
import { NS, children, descendants, path, type Document, type Element } from './xml'

export const PRESENTATION = 'ppt/presentation.xml'

export interface SlideInfo {
  /** 1-based position in the deck. */
  number: number
  /** Package path, e.g. `ppt/slides/slide14.xml`. */
  path: string
  /** `<p:sldId id>` */
  id: number
  /** Relationship id in `presentation.xml.rels`. */
  rId: string
  /** Package path of the slide layout. */
  layout: string | undefined
  /** Text of the title placeholder (paragraphs joined by `\n`), or undefined if there is none. */
  title: string | undefined
  /** Text of the first body/content placeholder, or undefined if there is none. */
  body: string | undefined
}

export interface Deck {
  zip: JSZip
  slides: SlideInfo[]
}

export async function readDeck(data: Uint8Array | ArrayBuffer): Promise<Deck> {
  const zip = await JSZip.loadAsync(data)
  if (!zip.file(PRESENTATION)) throw new Error('Not a PowerPoint file: ppt/presentation.xml is missing')
  return { zip, slides: await listSlides(zip) }
}

/** Slides in presentation order. */
export async function listSlides(zip: JSZip): Promise<SlideInfo[]> {
  const pres = await readXml(zip, PRESENTATION)
  const targets = new Map(
    (await readRels(zip, PRESENTATION)).map((r) => [r.id, resolveTarget(PRESENTATION, r.target)]),
  )
  const slides: SlideInfo[] = []
  for (const el of descendants(pres, NS.p, 'sldId')) {
    const rId = el.getAttributeNS(NS.r, 'id') ?? ''
    const slidePath = targets.get(rId)
    if (!slidePath) throw new Error(`Slide relationship ${rId} not found`)
    const doc = await readXml(zip, slidePath)
    const layoutRel = (await readRels(zip, slidePath)).find((r) => relKind(r.type) === 'slideLayout')
    slides.push({
      number: slides.length + 1,
      path: slidePath,
      id: Number(el.getAttribute('id')),
      rId,
      layout: layoutRel && resolveTarget(slidePath, layoutRel.target),
      title: shapeText(findPlaceholder(doc, 'title')),
      body: shapeText(findPlaceholder(doc, 'body')),
    })
  }
  return slides
}

const TITLE_TYPES = new Set(['title', 'ctrTitle'])
const BODY_TYPES = new Set(['body', 'obj', ''])

/** The first title or body placeholder shape (`<p:sp>`) on a slide. */
export function findPlaceholder(doc: Document, kind: 'title' | 'body'): Element | undefined {
  const types = kind === 'title' ? TITLE_TYPES : BODY_TYPES
  return descendants(doc, NS.p, 'sp').find((sp) => {
    const ph = path(sp, ['p:nvSpPr', 'p:nvPr', 'p:ph'])
    return ph !== undefined && types.has(ph.getAttribute('type') ?? '')
  })
}

export function shapeText(sp: Element | undefined): string | undefined {
  const txBody = sp && path(sp, ['p:txBody'])
  if (!txBody) return undefined
  return children(txBody, NS.a, 'p')
    .map((p) => descendants(p, NS.a, 't').map((t) => t.textContent ?? '').join(''))
    .join('\n')
    .trim()
}
