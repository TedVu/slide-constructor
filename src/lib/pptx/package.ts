import type JSZip from 'jszip'
import { NS, children, parseXml, serializeXml, type Document } from './xml'

/** `ppt/slides/slide1.xml` → `ppt/slides/_rels/slide1.xml.rels` */
export function relsPathFor(partPath: string): string {
  const slash = partPath.lastIndexOf('/')
  return `${partPath.slice(0, slash + 1)}_rels/${partPath.slice(slash + 1)}.rels`
}

/** Resolve a relationship target against the part that owns the relationship. */
export function resolveTarget(partPath: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const parts = partPath.split('/').slice(0, -1)
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg !== '.' && seg !== '') parts.push(seg)
  }
  return parts.join('/')
}

/** Relative target from the owner part's folder to `targetPath` (both package paths). */
export function relativeTarget(partPath: string, targetPath: string): string {
  const from = partPath.split('/').slice(0, -1)
  const to = targetPath.split('/')
  let common = 0
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++
  return [...from.slice(common).map(() => '..'), ...to.slice(common)].join('/')
}

export async function readText(zip: JSZip, path: string): Promise<string> {
  const file = zip.file(path)
  if (!file) throw new Error(`Missing part: ${path}`)
  return file.async('string')
}

export async function readXml(zip: JSZip, path: string): Promise<Document> {
  return parseXml(await readText(zip, path))
}

export function writeXml(zip: JSZip, path: string, doc: Document): void {
  zip.file(path, serializeXml(doc))
}

export interface Relationship {
  id: string
  type: string
  target: string
  external: boolean
}

export async function readRels(zip: JSZip, partPath: string): Promise<Relationship[]> {
  const relsPath = relsPathFor(partPath)
  if (!zip.file(relsPath)) return []
  const doc = await readXml(zip, relsPath)
  return children(doc.documentElement!, NS.rels, 'Relationship').map((el) => ({
    id: el.getAttribute('Id') ?? '',
    type: el.getAttribute('Type') ?? '',
    target: el.getAttribute('Target') ?? '',
    external: el.getAttribute('TargetMode') === 'External',
  }))
}

/** Last segment of a relationship type URI, e.g. `slideLayout`. */
export const relKind = (type: string): string => type.slice(type.lastIndexOf('/') + 1)
