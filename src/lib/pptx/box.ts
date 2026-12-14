import type JSZip from 'jszip'
import type { TextBox } from '../layout/split'
import { readRels, readXml, relKind, resolveTarget } from './package'
import { findPlaceholder } from './readDeck'
import { NS, children, descendants, path, type Element } from './xml'

const EMU_PER_PT = 12700
const DEFAULT_INSETS = { lIns: 91440, rIns: 91440 }
const DEFAULT_SIZE = 1800

const num = (el: Element | undefined, attr: string): number | undefined => {
  const v = el?.getAttribute(attr)
  return v ? Number(v) : undefined
}

const VISIBLE_SLACK_PT = 4

/** Slide height in points, from `<p:sldSz cy>` in presentation.xml. */
async function readSlideHeight(zip: JSZip): Promise<number | undefined> {
  const cy = /<p:sldSz\b[^>]*\bcy="(\d+)"/.exec((await zip.file('ppt/presentation.xml')?.async('string')) ?? '')?.[1]
  return cy ? Number(cy) / EMU_PER_PT : undefined
}

/** Slide width in EMU, from `<p:sldSz cx>` in presentation.xml. */
export async function readSlideWidthEmu(zip: JSZip): Promise<number | undefined> {
  const cx = /<p:sldSz\b[^>]*\bcx="(\d+)"/.exec((await zip.file('ppt/presentation.xml')?.async('string')) ?? '')?.[1]
  return cx ? Number(cx) : undefined
}

const hasText = (p: Element): boolean => descendants(p, NS.a, 't').some((t) => (t.textContent ?? '') !== '')

/**
 * Measure the body placeholder of a slide: size and insets from the slide, else from its
 * layout's placeholder with the same idx; font size from the first run of the first paragraph
 * with text.
 *
 * The width excludes the left/right insets. The height is the whole placeholder: the deck's
 * song text is centred vertically, and PowerPoint lets it run into the top/bottom insets
 * without leaving the slide (checked in PowerPoint on the final deck, 2026-12-06: 8 lines of
 * 40pt fill a 386pt placeholder whose inner height is 376pt).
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
  const firstRPr = first && descendants(first, NS.a, 'rPr')[0]
  const sz = num(firstRPr, 'sz') ?? DEFAULT_SIZE
  // Character spacing (hundredths of a point): the run's, else the layout's level-1 default.
  const layoutDefRPr = layoutSp && path(layoutSp, ['p:txBody', 'a:lstStyle', 'a:lvl1pPr', 'a:defRPr'])
  const spc = num(firstRPr, 'spc') ?? num(layoutDefRPr, 'spc') ?? 0

  // The song text is centred vertically in the box, so it has to stay inside the slide on
  // both sides of the box's centre. Some decks place the box partly below the slide edge
  // (week 3: 38–424pt on a 405pt slide). A couple of points' slack covers the approved deck
  // whose 384pt of text sat at 22–406pt.
  const boxHeight = (num(size, 'cy') ?? 0) / EMU_PER_PT
  const off = path(sp, ['p:spPr', 'a:xfrm', 'a:off']) ?? (layoutSp && path(layoutSp, ['p:spPr', 'a:xfrm', 'a:off']))
  const slideHeight = await readSlideHeight(zip)
  const top = num(off, 'y')
  const visible =
    top !== undefined && slideHeight !== undefined
      ? 2 * Math.min(top / EMU_PER_PT + boxHeight / 2, slideHeight - top / EMU_PER_PT - boxHeight / 2) + VISIBLE_SLACK_PT
      : boxHeight

  return {
    widthPt: ((num(size, 'cx') ?? 0) - inset('lIns') - inset('rIns')) / EMU_PER_PT,
    heightPt: Math.min(boxHeight, visible),
    sizePt: sz / 100,
    spacingPt: spc / 100,
  }
}
