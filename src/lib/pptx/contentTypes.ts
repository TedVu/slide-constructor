import type JSZip from 'jszip'
import { readXml, writeXml } from './package'
import { NS, children } from './xml'

export const CONTENT_TYPES = '[Content_Types].xml'
export const SLIDE_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'

/** Add or remove `<Override>` entries for package parts (paths without a leading slash). */
export async function updateOverrides(
  zip: JSZip,
  add: Array<{ path: string; contentType: string }>,
  remove: string[] = [],
): Promise<void> {
  const doc = await readXml(zip, CONTENT_TYPES)
  const root = doc.documentElement!
  const removeSet = new Set(remove.map((p) => `/${p}`))
  for (const el of children(root, NS.ct, 'Override')) {
    if (removeSet.has(el.getAttribute('PartName') ?? '')) root.removeChild(el)
  }
  for (const { path, contentType } of add) {
    const el = doc.createElementNS(NS.ct, 'Override')
    el.setAttribute('PartName', `/${path}`)
    el.setAttribute('ContentType', contentType)
    root.appendChild(el)
  }
  writeXml(zip, CONTENT_TYPES, doc)
}
