import { describe, expect, it } from 'vitest'
import { readText } from '../../../src/lib/pptx/package'
import { readDeck } from '../../../src/lib/pptx/readDeck'
import { keepBodyInsideSlide, setBodyText, setTitle } from '../../../src/lib/pptx/text'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'
import { lyricSkeleton } from '../../helpers/styleSkeleton'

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

  it('keeps pPr and endParaRPr of the template paragraph and drops every other paragraph', () => {
    const body = out.split('<p:ph idx="1"/>')[1] ?? ''
    expect(body.match(/<a:p>/g)).toHaveLength(1)
    expect(body).toContain('<a:pPr><a:spcBef><a:spcPts val="0"/></a:spcBef></a:pPr><a:r>')
    expect(body).not.toContain('more')
    expect(body).not.toContain('sz="3200"') // the empty spacing paragraph is gone
  })

  it('leaves the title alone', () => {
    expect(out).toContain('<a:t>TRONG RỪNG SÂU </a:t>')
  })

  it('centres the lyrics, adding pPr when missing', () => {
    const body = setBodyText(TEMPLATE, 'một\nhai', { align: 'ctr' }).split('<p:ph idx="1"/>')[1] ?? ''
    expect(body).toContain('<a:pPr algn="ctr"><a:spcBef>')
    const bare = TEMPLATE.replace(/<a:pPr><a:spcBef><a:spcPts val="0"\/><\/a:spcBef><\/a:pPr><a:r>/, '<a:r>')
    expect(setBodyText(bare, 'x', { align: 'ctr' })).toMatch(/<a:p><a:pPr algn="ctr"\/><a:r>/)
  })

  it('turns lines into <a:br> breaks inside one paragraph, with the text style', () => {
    const xml = setBodyText(TEMPLATE, 'một\nhai')
    const body = xml.split('<p:ph idx="1"/>')[1] ?? ''
    expect(bodyRuns(xml).map((r) => /<a:t>(.*)<\/a:t>/.exec(r)?.[1])).toEqual(['một', 'hai'])
    expect(body.match(/<a:p>/g)).toHaveLength(1)
    expect(body).toContain(`<a:t>một</a:t></a:r><a:br><a:rPr lang="vi-VN" sz="3600" dirty="0"><a:solidFill><a:srgbClr val="002060"/></a:solidFill></a:rPr></a:br><a:r>`)
  })

  it('writes the label (1., ĐK:) as its own red run', () => {
    const texts = (xml: string) => bodyRuns(xml).map((r) => [/val="(\w+)"/.exec(r)?.[1], /<a:t>(.*)<\/a:t>/.exec(r)?.[1]])
    expect(texts(setBodyText(TEMPLATE, '1. Lời một\nLời hai', { redLabel: true }))).toEqual([
      ['FF0000', '1.'],
      ['002060', ' Lời một'],
      ['002060', 'Lời hai'],
    ])
    expect(texts(setBodyText(TEMPLATE, 'ĐK: Điệp khúc', { redLabel: true }))[0]).toEqual(['FF0000', 'ĐK:'])
    // a continuation slide has no label
    expect(texts(setBodyText(TEMPLATE, 'tiếp theo', { redLabel: true }))).toEqual([['002060', 'tiếp theo']])
  })

  it("keeps the old slide's own label colour when it had one", () => {
    const red = (sz: number) => `<a:rPr lang="vi-VN" sz="${sz}"><a:solidFill><a:srgbClr val="C00000"/></a:solidFill></a:rPr>`
    const blue = (sz: number) => `<a:rPr lang="vi-VN" sz="${sz}"><a:solidFill><a:srgbClr val="003366"/></a:solidFill></a:rPr>`
    const tpl = slide('<a:p/>', `<a:p><a:r>${red(3996)}<a:t>ĐK. </a:t></a:r><a:r>${blue(3996)}<a:t>Chúa ơi</a:t></a:r></a:p>`)
    const runsOut = bodyRuns(setBodyText(tpl, '2. Đây tương lai', { redLabel: true }))
    expect(runsOut[0]).toContain('C00000')
    expect(runsOut[0]).toContain('<a:t>2.</a:t>')
    expect(runsOut[1]).toContain('003366')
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

  it('always writes `TITLE –AUTHOR`, using the author run that holds the dash', () => {
    const tpl = slide(
      `<a:p><a:r>${rPr(3200)}<a:t>MAU </a:t></a:r><a:r>${rPr(3200, ' err="1"')}<a:t>MAU</a:t></a:r><a:r>${rPr(2000)}<a:t>–ANH TUẤN</a:t></a:r></a:p>`,
      '<a:p/>',
    )
    const out = setTitle(tpl, 'Nguồn cậy trông', 'Thái Nguyên')
    expect(out).toContain('<a:t>NGUỒN CẬY TRÔNG </a:t>')
    expect(out).toContain('<a:t>–THÁI NGUYÊN</a:t>')
    expect(out.match(/<a:r>/g)).toHaveLength(2)
  })

  it('drops trailing punctuation from the author but keeps inner periods', () => {
    const out = setTitle(TEMPLATE, 'Hãy dọn đường', 'Lm. Mi Trầm. ')
    expect(out).toContain('<a:t>–LM. MI TRẦM</a:t>')
  })

  it("keeps the song's own casing when the old title was not uppercase (week 3 deck)", () => {
    const tpl = slide(
      `<a:p><a:r>${rPr(3200)}<a:t>Vui lên sion</a:t></a:r><a:r>${rPr(2000)}<a:t>–LM. Thành tâm</a:t></a:r></a:p>`,
      '<a:p/>',
    )
    const out = setTitle(tpl, 'Trời Cao Hỡi!', 'Lm. Thành Tâm')
    expect(out).toContain('<a:t>Trời Cao Hỡi! </a:t>')
    expect(out).toContain('<a:t>–Lm. Thành Tâm</a:t>')
  })

  it('adds a smaller author run when the old title had none (blank `Nhập lễ` slot, user 2026-12-16)', () => {
    // A 32pt author made `CUNG CHÚC TRINH VƯƠNG –LM. HOÀI ĐỨC` wrap onto the lyrics (2026-12-11),
    // so the author takes the title run's style at the 20/32 ratio the decks use.
    const tpl = slide(`<a:p><a:r>${rPr(3200, ' err="1"')}<a:t>Nhập</a:t></a:r><a:r>${rPr(3200)}<a:t> lễ</a:t></a:r></a:p>`, '<a:p/>')
    const out = setTitle(tpl, 'Cung Chúc Trinh Vương', 'Lm. Hoài Đức')
    const title = out.split('<p:ph idx="1"/>')[0] ?? ''
    expect(title.match(/<a:r>/g)).toHaveLength(2)
    const fill = '<a:solidFill><a:srgbClr val="002060"/></a:solidFill></a:rPr>'
    expect(title).toContain(`<a:rPr lang="vi-VN" sz="3200" dirty="0">${fill}<a:t>Cung Chúc Trinh Vương </a:t>`)
    expect(title).toContain(`<a:rPr lang="vi-VN" sz="2000" dirty="0">${fill}<a:t>–Lm. Hoài Đức</a:t>`)
  })

  it('gives an added author run 20pt when the title size is inherited', () => {
    const tpl = slide(`<a:p><a:r><a:rPr lang="en-US"/><a:t>Kết lễ</a:t></a:r></a:p>`, '<a:p/>')
    const out = setTitle(tpl, 'Mẹ Lên Trời', 'Hải Linh')
    expect(out).toContain(`<a:rPr lang="vi-VN" sz="2000"/><a:t>–Hải Linh</a:t>`)
  })

  it('writes only the title when there is no author', () => {
    const out = setTitle(TEMPLATE, 'Bài ca', '')
    expect(out.split('<p:ph idx="1"/>')[0]?.match(/<a:r>/g)).toHaveLength(1)
    expect(out).toContain('<a:t>BÀI CA</a:t>')
  })
})

describe.skipIf(!fixturesPresent)('style is unchanged on the sample deck slides (apart from the deliberate changes)', () => {
  it.each([14, 15, 16, 38, 39, 57, 58, 65, 66])('slide %i', async (n) => {
    const { zip, slides } = await readDeck(readLocal('deck.pptx'))
    const slide = slides[n - 1]!
    const xml = await readText(zip, slide.path)
    let out = setBodyText(xml, '1. Lời mới thử nghiệm.\nDòng hai.', { align: 'ctr', redLabel: true })
    if (slide.title) out = setTitle(out, 'Bài mới', 'Tác giả')
    expect(lyricSkeleton(out)).toBe(lyricSkeleton(xml))
  })
})

describe('keepBodyInsideSlide', () => {
  const withBox = (x: number, cx: number): string =>
    TEMPLATE.replace('<p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>', `<p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="483518"/><a:ext cx="${cx}" cy="4902000"/></a:xfrm></p:spPr>`)
  const W = 9144000

  it('moves a body box that runs past the right edge back inside, keeping its size (week 3 slide 15)', () => {
    const out = keepBodyInsideSlide(withBox(395536, 8902700), W)
    expect(out).toContain(`<a:off x="${W - 8902700}" y="483518"/><a:ext cx="8902700" cy="4902000"/>`)
  })

  it('leaves a box that is inside the slide, and the title, untouched', () => {
    const xml = withBox(107504, 8928992)
    expect(keepBodyInsideSlide(xml, W)).toBe(xml)
  })
})
