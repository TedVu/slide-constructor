import type JSZip from 'jszip'
import { updateOverrides } from './contentTypes'
import {
  readRels,
  readXml,
  relativeTarget,
  relKind,
  relsPathFor,
  resolveTarget,
  writeXml,
} from './package'
import { PRESENTATION } from './readDeck'
import { NS, children, descendants, type Document, type Element } from './xml'

const PRES_RELS = relsPathFor(PRESENTATION)
const SLIDE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide'
const MIN_SLIDE_ID = 256
const MAX_SLIDE_ID = 2147483647

function sldIdLst(pres: Document): Element {
  const list = descendants(pres, NS.p, 'sldIdLst')[0]
  if (!list) throw new Error('presentation.xml has no sldIdLst')
  return list
}

/**
 * Add slide parts (already in the package, e.g. from cloneSlide) to the presentation, in the
 * given order, before the slide currently at 0-based `index` (or at the end).
 */
export async function insertSlides(zip: JSZip, slidePaths: string[], index: number): Promise<void> {
  const pres = await readXml(zip, PRESENTATION)
  const rels = await readXml(zip, PRES_RELS)
  const relsRoot = rels.documentElement!
  const list = sldIdLst(pres)

  const relIds = children(relsRoot, NS.rels, 'Relationship').map((r) => r.getAttribute('Id') ?? '')
  let nextRel = Math.max(0, ...relIds.map((id) => Number(/^rId(\d+)$/.exec(id)?.[1] ?? 0))) + 1
  const existing = children(list, NS.p, 'sldId')
  let nextId = Math.max(MIN_SLIDE_ID - 1, ...existing.map((e) => Number(e.getAttribute('id')))) + 1
  const before = existing[index] ?? null

  for (const slidePath of slidePaths) {
    if (nextId > MAX_SLIDE_ID) throw new Error('No free slide id left')
    const rId = `rId${nextRel++}`
    const rel = rels.createElementNS(NS.rels, 'Relationship')
    rel.setAttribute('Id', rId)
    rel.setAttribute('Type', SLIDE_REL)
    rel.setAttribute('Target', relativeTarget(PRESENTATION, slidePath))
    relsRoot.appendChild(rel)

    const sldId = pres.createElementNS(NS.p, 'p:sldId')
    sldId.setAttribute('id', String(nextId++))
    sldId.setAttributeNS(NS.r, 'r:id', rId)
    list.insertBefore(sldId, before)
  }
  writeXml(zip, PRESENTATION, pres)
  writeXml(zip, PRES_RELS, rels)
}

/**
 * Remove slides from the presentation and delete their parts: the slide, its rels, and its
 * notes slide. Shared parts (layouts, media) are kept.
 */
export async function removeSlides(zip: JSZip, slidePaths: string[]): Promise<void> {
  const targets = new Set(slidePaths)
  const pres = await readXml(zip, PRESENTATION)
  const rels = await readXml(zip, PRES_RELS)
  const relsRoot = rels.documentElement!

  const removedRelIds = new Set<string>()
  for (const rel of children(relsRoot, NS.rels, 'Relationship')) {
    const target = resolveTarget(PRESENTATION, rel.getAttribute('Target') ?? '')
    if (relKind(rel.getAttribute('Type') ?? '') === 'slide' && targets.has(target)) {
      removedRelIds.add(rel.getAttribute('Id') ?? '')
      relsRoot.removeChild(rel)
    }
  }
  const list = sldIdLst(pres)
  for (const sldId of children(list, NS.p, 'sldId')) {
    if (removedRelIds.has(sldId.getAttributeNS(NS.r, 'id') ?? '')) list.removeChild(sldId)
  }

  const deleted: string[] = []
  for (const slidePath of slidePaths) {
    for (const rel of await readRels(zip, slidePath)) {
      if (relKind(rel.type) !== 'notesSlide') continue
      const notes = resolveTarget(slidePath, rel.target)
      zip.remove(notes)
      zip.remove(relsPathFor(notes))
      deleted.push(notes)
    }
    zip.remove(slidePath)
    zip.remove(relsPathFor(slidePath))
    deleted.push(slidePath)
  }
  writeXml(zip, PRESENTATION, pres)
  writeXml(zip, PRES_RELS, rels)
  await updateOverrides(zip, [], deleted)
}
