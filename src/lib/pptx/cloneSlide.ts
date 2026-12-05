import type JSZip from 'jszip'
import { SLIDE_CONTENT_TYPE, updateOverrides } from './contentTypes'
import { readText, readXml, relKind, relsPathFor, writeXml } from './package'
import { NS, children, descendants } from './xml'

const P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main'
/** Relationships a copied slide must not keep: the notes belong to the original slide. */
const DROPPED_RELS = new Set(['notesSlide'])

/** Next free `ppt/slides/slideN.xml` path. */
function nextSlidePath(zip: JSZip): string {
  let max = 0
  zip.forEach((p) => {
    const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(p)
    if (m) max = Math.max(max, Number(m[1]))
  })
  return `ppt/slides/slide${max + 1}.xml`
}

/**
 * Copy a slide part and its relationships to a new slide part. The copy shares the layout and
 * any media with the original (same targets); the notes slide is not copied. The new slide is
 * registered in `[Content_Types].xml` but not yet added to the presentation (see insertSlides).
 *
 * `edit` may change the slide XML before it is written.
 */
export async function cloneSlide(
  zip: JSZip,
  sourcePath: string,
  edit?: (xml: string) => string,
): Promise<string> {
  const target = nextSlidePath(zip)
  const doc = await readXml(zip, sourcePath)
  // A fresh creation id, so PowerPoint doesn't see two slides as the same one.
  for (const el of descendants(doc, P14, 'creationId')) {
    el.setAttribute('val', String(Math.floor(Math.random() * 0xffffffff)))
  }
  writeXml(zip, target, doc)
  if (edit) zip.file(target, edit(await readText(zip, target)))

  const relsPath = relsPathFor(sourcePath)
  if (zip.file(relsPath)) {
    const rels = await readXml(zip, relsPath)
    const root = rels.documentElement!
    for (const rel of children(root, NS.rels, 'Relationship')) {
      if (DROPPED_RELS.has(relKind(rel.getAttribute('Type') ?? ''))) root.removeChild(rel)
    }
    // Same folder, so relative targets stay valid.
    writeXml(zip, relsPathFor(target), rels)
  }
  await updateOverrides(zip, [{ path: target, contentType: SLIDE_CONTENT_TYPE }])
  return target
}
