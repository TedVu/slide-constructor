import JSZip from 'jszip'

/** A synthetic slide: title runs and body paragraph text, plus optional notes. */
export interface SlideSpec {
  title?: string[]
  body?: string
  /** Body run size in hundredths of a point. */
  size?: number
  notes?: boolean
  image?: boolean
}

const NS_DECL =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const CT = 'application/vnd.openxmlformats-officedocument.presentationml'
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const run = (text: string, sz: number, color = '002060'): string =>
  `<a:r><a:rPr lang="en-US" sz="${sz}" dirty="0" err="1"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:rPr><a:t>${esc(text)}</a:t></a:r>`

function slideXml(spec: SlideSpec): string {
  const shapes: string[] = []
  if (spec.title) {
    const runs = spec.title.map((t, i) => run(t, i === 0 ? 3200 : 2000, 'C00000')).join('')
    shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${runs}<a:endParaRPr lang="en-AU" sz="3200"/></a:p></p:txBody></p:sp>`,
    )
  }
  if (spec.body !== undefined) {
    const sz = spec.size ?? 4000
    shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content 2"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="121060" y="195486"/><a:ext cx="8901880" cy="4899463"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr>${run(spec.body, sz)}</a:p><a:p><a:endParaRPr lang="vi-VN" sz="${sz}"/></a:p></p:txBody></p:sp>`,
    )
  }
  if (spec.image) {
    shapes.push(
      `<p:pic><p:nvPicPr><p:cNvPr id="4" name="Picture"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill><p:spPr/></p:pic>`,
    )
  }
  return `${HEAD}<p:sld ${NS_DECL}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
}

/**
 * Build a small but structurally complete .pptx: content types, package rels, presentation with
 * slide ids, one master + layout + theme, and the given slides (some with notes or an image).
 * Slide files are numbered in reverse so file names don't match deck order, like real decks.
 */
export async function buildMinimalDeck(specs: SlideSpec[]): Promise<Uint8Array> {
  const zip = new JSZip()
  const n = specs.length
  const overrides: string[] = [
    `<Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentation.main+xml"/>`,
    `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.slideMaster+xml"/>`,
    `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}.slideLayout+xml"/>`,
    `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>`,
  ]
  const presRels: string[] = [
    `<Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    `<Relationship Id="rId2" Type="${REL}/theme" Target="theme/theme1.xml"/>`,
  ]
  const sldIds: string[] = []

  specs.forEach((spec, i) => {
    const file = n - i
    const slidePath = `ppt/slides/slide${file}.xml`
    zip.file(slidePath, slideXml(spec))
    const rels = [`<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`]
    if (spec.image) rels.push(`<Relationship Id="rId2" Type="${REL}/image" Target="../media/image1.png"/>`)
    if (spec.notes) {
      rels.push(`<Relationship Id="rId3" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide${file}.xml"/>`)
      zip.file(
        `ppt/notesSlides/notesSlide${file}.xml`,
        `${HEAD}<p:notes ${NS_DECL}><p:cSld><p:spTree/></p:cSld></p:notes>`,
      )
      zip.file(
        `ppt/notesSlides/_rels/notesSlide${file}.xml.rels`,
        `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slide" Target="../slides/slide${file}.xml"/></Relationships>`,
      )
      overrides.push(
        `<Override PartName="/ppt/notesSlides/notesSlide${file}.xml" ContentType="${CT}.notesSlide+xml"/>`,
      )
    }
    zip.file(
      `ppt/slides/_rels/slide${file}.xml.rels`,
      `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`,
    )
    overrides.push(`<Override PartName="/${slidePath}" ContentType="${CT}.slide+xml"/>`)
    presRels.push(`<Relationship Id="rId${10 + i}" Type="${REL}/slide" Target="slides/slide${file}.xml"/>`)
    sldIds.push(`<p:sldId id="${300 + i}" r:id="rId${10 + i}"/>`)
  })

  zip.file('ppt/media/image1.png', new Uint8Array([137, 80, 78, 71]))
  zip.file(
    '[Content_Types].xml',
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`,
  )
  zip.file(
    '_rels/.rels',
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
  )
  zip.file(
    'ppt/presentation.xml',
    `${HEAD}<p:presentation ${NS_DECL}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds.join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
  )
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`,
  )
  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `${HEAD}<p:sldMaster ${NS_DECL}><p:cSld><p:spTree/></p:cSld><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
  )
  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`,
  )
  zip.file('ppt/slideLayouts/slideLayout1.xml', `${HEAD}<p:sldLayout ${NS_DECL}><p:cSld><p:spTree/></p:cSld></p:sldLayout>`)
  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
  )
  zip.file('ppt/theme/theme1.xml', `${HEAD}<a:theme ${NS_DECL} name="T"/>`)
  return zip.generateAsync({ type: 'uint8array' })
}
