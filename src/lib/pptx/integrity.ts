import type JSZip from 'jszip'
import { CONTENT_TYPES } from './contentTypes'
import { readRels, readXml, relKind, resolveTarget } from './package'
import { PRESENTATION } from './readDeck'
import { NS, children, descendants } from './xml'

/**
 * Structural checks that catch the usual causes of PowerPoint's repair prompt. Returns a list of
 * problems; an empty list means the package looks consistent.
 *
 * - every internal relationship target exists
 * - every part has a content type, and every `<Override>` points to an existing part
 * - slide ids are unique and in range, and each points to a slide relationship
 * - every slide part is in the slide list (no orphans)
 */
export async function checkIntegrity(zip: JSZip): Promise<string[]> {
  const problems: string[] = []
  const parts: string[] = []
  zip.forEach((p, file) => {
    if (!file.dir) parts.push(p)
  })
  const partSet = new Set(parts)

  for (const relsPath of parts.filter((p) => p.endsWith('.rels'))) {
    // `a/_rels/b.xml.rels` belongs to `a/b.xml`; `_rels/.rels` belongs to the package ('').
    const owner = relsPath.replace(/_rels\/([^/]*)\.rels$/, '$1')
    if (owner !== '' && !partSet.has(owner)) problems.push(`${relsPath}: owner part ${owner} is missing`)
    for (const rel of await readRels(zip, owner)) {
      if (rel.external) continue
      const target = resolveTarget(owner, rel.target)
      if (!partSet.has(target)) problems.push(`${relsPath}: ${rel.id} → missing ${target}`)
    }
  }

  const ct = await readXml(zip, CONTENT_TYPES)
  const defaults = new Set(
    children(ct.documentElement!, NS.ct, 'Default').map((d) => (d.getAttribute('Extension') ?? '').toLowerCase()),
  )
  const overrides = new Set(
    children(ct.documentElement!, NS.ct, 'Override').map((o) => (o.getAttribute('PartName') ?? '').slice(1)),
  )
  for (const o of overrides) if (!partSet.has(o)) problems.push(`${CONTENT_TYPES}: override for missing ${o}`)
  for (const p of parts) {
    if (p === CONTENT_TYPES) continue
    const ext = p.slice(p.lastIndexOf('.') + 1).toLowerCase()
    if (!overrides.has(p) && !defaults.has(ext)) problems.push(`${p}: no content type`)
  }

  const pres = await readXml(zip, PRESENTATION)
  const presRels = new Map((await readRels(zip, PRESENTATION)).map((r) => [r.id, r]))
  const ids = new Set<string>()
  const listed = new Set<string>()
  for (const sldId of descendants(pres, NS.p, 'sldId')) {
    const id = sldId.getAttribute('id') ?? ''
    const num = Number(id)
    if (ids.has(id)) problems.push(`presentation.xml: duplicate slide id ${id}`)
    if (!(num >= 256 && num <= 2147483647)) problems.push(`presentation.xml: slide id ${id} out of range`)
    ids.add(id)
    const rel = presRels.get(sldId.getAttributeNS(NS.r, 'id') ?? '')
    if (!rel || relKind(rel.type) !== 'slide') problems.push(`presentation.xml: slide id ${id} has no slide rel`)
    else listed.add(resolveTarget(PRESENTATION, rel.target))
  }
  for (const p of parts) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(p) && !listed.has(p)) problems.push(`${p}: not in the slide list`)
  }
  return problems
}
