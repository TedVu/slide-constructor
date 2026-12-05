import { describe, expect, it } from 'vitest'
import { readText } from '../../../src/lib/pptx/package'
import { readDeck } from '../../../src/lib/pptx/readDeck'
import { setBodyText, setTitle } from '../../../src/lib/pptx/text'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'
import { styleSkeleton } from '../../helpers/styleSkeleton'

const NS =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const rPr = (sz: number, extra = ''): string =>
  `<a:rPr lang="en-US" sz="${sz}" dirty="0"${extra}><a:solidFill><a:srgbClr val="002060"/></a:solidFill></a:rPr>`

const slide = (title: string, body: string): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ${NS}><p:cSld><p:spTree>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="T"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${title}</p:txBody></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="B"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp>` +
  `</p:spTree></p:cSld></p:sld>`

const TEMPLATE = slide(
  `<a:p><a:r>${rPr(3200)}<a:t>TRONG RỪNG SÂU </a:t></a:r><a:r>${rPr(2000)}<a:t>–LM. MI TRẦM</a:t></a:r><a:endParaRPr lang="en-AU" sz="3200"/></a:p>`,
  `<a:p><a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr><a:r>${rPr(3600, ' err="1"')}<a:t>ĐK: Này </a:t></a:r><a:r>${rPr(3600)}<a:t>Chúa</a:t></a:r><a:br>${rPr(3600)}</a:br><a:r>${rPr(3600)}<a:t>đến.</a:t></a:r></a:p>` +
    `<a:p><a:r>${rPr(3600)}<a:t>more</a:t></a:r></a:p>` +
    `<a:p><a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr><a:endParaRPr lang="vi-VN" sz="3200"/></a:p>`,
)

const bodyRuns = (xml: string): string[] =>
  [...(xml.split('<p:ph idx="1"/>')[1] ?? '').matchAll(/<a:r>(.*?)<\/a:r>/g)].map((m) => m[1] ?? '')

describe('setBodyText', () => {
  const out = setBodyText(TEMPLATE, '1. Lời mới & <đẹp>')

  it('puts all text in one run copying the first run style, lang vi-VN, no err', () => {
    const r = bodyRuns(out)
    expect(r).toHaveLength(1)
    expect(r[0]).toBe(
      `<a:rPr lang="vi-VN" sz="3600" dirty="0"><a:solidFill><a:srgbClr val="002060"/></a:solidFill></a:rPr><a:t>1. Lời mới &amp; &lt;đẹp&gt;</a:t>`,
    )
  })

  it('keeps pPr, drops other text paragraphs, keeps the empty spacing paragraph', () => {
    const body = out.split('<p:ph idx="1"/>')[1] ?? ''
    expect(body.match(/<a:p>/g)).toHaveLength(2)
    expect(body).toContain('<a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr><a:r>')
    expect(body).toContain('<a:endParaRPr lang="vi-VN" sz="3200"/></a:p>')
    expect(body).not.toContain('more')
  })

  it('leaves the title alone', () => {
    expect(out).toContain('<a:t>TRONG RỪNG SÂU </a:t>')
  })

  it('can left-align the lyric paragraphs, adding pPr when missing', () => {
    const left = setBodyText(TEMPLATE, 'một\nhai', { align: 'left' })
    const body = left.split('<p:ph idx="1"/>')[1] ?? ''
    expect(body.match(/<a:pPr algn="l">/g)).toHaveLength(2)
    expect(body).toContain('<a:pPr algn="l"><a:spcBef>')
    const bare = TEMPLATE.replace(/<a:pPr><a:spcBef><a:spcPts val="0"\/><\/a:spcBef><\/a:pPr><a:r>/, '<a:r>')
    expect(setBodyText(bare, 'x', { align: 'left' })).toMatch(/<a:p><a:pPr algn="l"\/><a:r>/)
    // the empty spacing paragraph is untouched
    expect(body).toContain('<a:p><a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr><a:endParaRPr')
  })

  it('turns lines into paragraphs with the same formatting', () => {
    const two = setBodyText(TEMPLATE, 'một\nhai')
    expect(bodyRuns(two).map((r) => /<a:t>(.*)<\/a:t>/.exec(r)?.[1])).toEqual(['một', 'hai'])
  })
})

describe('setTitle', () => {
  it('writes uppercase Vietnamese title and author in the two template run styles', () => {
    const out = setTitle(TEMPLATE, 'Hãy dọn đường', 'Lm. Mi Trầm')
    const title = out.split('<p:ph idx="1"/>')[0] ?? ''
    expect(title).toContain(`<a:rPr lang="vi-VN" sz="3200" dirty="0">`)
    expect(title).toContain('<a:t>HÃY DỌN ĐƯỜNG </a:t>')
    expect(title).toContain(`<a:rPr lang="vi-VN" sz="2000" dirty="0">`)
    expect(title).toContain('<a:t>–LM. MI TRẦM</a:t>')
    expect(title).toContain('<a:endParaRPr lang="en-AU" sz="3200"/>')
  })

  it('follows the template spacing around the dash and its author run', () => {
    const tpl = slide(
      `<a:p><a:r>${rPr(3200)}<a:t>MAU </a:t></a:r><a:r>${rPr(3200, ' err="1"')}<a:t>MAU</a:t></a:r><a:r>${rPr(2000)}<a:t>–ANH TUẤN</a:t></a:r></a:p>`,
      '<a:p/>',
    )
    const out = setTitle(tpl, 'Nguồn cậy trông', 'Thái Nguyên')
    expect(out).toContain('<a:t>NGUỒN CẬY TRÔNG</a:t>')
    expect(out).toContain('<a:t>–THÁI NGUYÊN</a:t>')
    expect(out.match(/<a:r>/g)).toHaveLength(2)
  })

  it('drops trailing punctuation from the author but keeps inner periods', () => {
    const out = setTitle(TEMPLATE, 'Hãy dọn đường', 'Lm. Mi Trầm. ')
    expect(out).toContain('<a:t>–LM. MI TRẦM</a:t>')
  })

  it('writes only the title when there is no author', () => {
    const out = setTitle(TEMPLATE, 'Bài ca', '')
    expect(out.split('<p:ph idx="1"/>')[0]?.match(/<a:r>/g)).toHaveLength(1)
    expect(out).toContain('<a:t>BÀI CA</a:t>')
  })
})

describe.skipIf(!fixturesPresent)('style is unchanged on the sample deck slides', () => {
  it.each([14, 15, 16, 38, 39, 57, 58, 65, 66])('slide %i', async (n) => {
    const { zip, slides } = await readDeck(readLocal('deck.pptx'))
    const slide = slides[n - 1]!
    const xml = await readText(zip, slide.path)
    let out = setBodyText(xml, 'Lời mới thử nghiệm.')
    if (slide.title) out = setTitle(out, 'Bài mới', 'Tác giả')
    expect(styleSkeleton(out)).toBe(styleSkeleton(xml))
  })
})
