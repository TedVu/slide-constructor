import type JSZip from 'jszip'
import type { TextBox } from '../layout/split'
import { readRels, readXml, relKind, resolveTarget } from './package'
import { findPlaceholder } from './readDeck'
import { NS, children, descendants, path, type Element } from './xml'

const EMU_PER_PT = 12700
const DEFAULT_INSETS = { lIns: 91440, rIns: 91440, tIns: 45720, bIns: 45720 }
const DEFAULT_SIZE = 1800

const num = (el: Element | undefined, attr: string): number | undefined => {
  const v = el?.getAttribute(attr)
  return v ? Number(v) : undefined
}

const hasText = (p: Element): boolean => descendants(p, NS.a, 't').some((t) => (t.textContent ?? '') !== '')

/**
 * Measure the body placeholder of a slide: size and insets from the slide, else from its
 * layout's placeholder with the same idx; font size from the first run of the first paragraph
 * with text.
 */
export async function measureBody(zip: JSZip, slidePath: string): Promise<TextBox> {
  const doc = await readXml(zip, slidePath)
  const sp = findPlaceholder(doc, 'body')
  if (!sp) throw new Error(`${slidePath} has no body placeholder`)

  let layoutSp: Element | undefined
  const layoutRel = (await readRels(zip, slidePath)).find((r) => relKind(r.type) === 'slideLayout')
  if (layoutRel) {
    const layout = await readXml(zip, resolveTarget(slidePath, layoutRel.target))
    const idx = path(sp, ['p:nvSpPr', 'p:nvPr', 'p:ph'])?.getAttribute('idx') ?? '1'
    layoutSp = descendants(layout, NS.p, 'sp').find(
      (s) => path(s, ['p:nvSpPr', 'p:nvPr', 'p:ph'])?.getAttribute('idx') === idx,
    )
  }

  const ext = (s: Element | undefined): Element | undefined => s && path(s, ['p:spPr', 'a:xfrm', 'a:ext'])
  const bodyPr = (s: Element | undefined): Element | undefined => s && path(s, ['p:txBody', 'a:bodyPr'])
  const size = ext(sp) ?? ext(layoutSp)
  if (!size) throw new Error(`${slidePath}: body placeholder size not found`)
  const inset = (name: keyof typeof DEFAULT_INSETS): number =>
    num(bodyPr(sp), name) ?? num(bodyPr(layoutSp), name) ?? DEFAULT_INSETS[name]

  const first = children(path(sp, ['p:txBody'])!, NS.a, 'p').find(hasText)
  const sz = num(first && descendants(first, NS.a, 'rPr')[0], 'sz') ?? DEFAULT_SIZE

  return {
    widthPt: ((num(size, 'cx') ?? 0) - inset('lIns') - inset('rIns')) / EMU_PER_PT,
    heightPt: ((num(size, 'cy') ?? 0) - inset('tIns') - inset('bIns')) / EMU_PER_PT,
    sizePt: sz / 100,
  }
}
