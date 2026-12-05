import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { cloneSlide } from '../../../src/lib/pptx/cloneSlide'
import { checkIntegrity } from '../../../src/lib/pptx/integrity'
import { readRels, readText } from '../../../src/lib/pptx/package'
import { listSlides, readDeck } from '../../../src/lib/pptx/readDeck'
import { insertSlides, removeSlides } from '../../../src/lib/pptx/slideList'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'
import { buildMinimalDeck } from '../../helpers/minimalDeck'

const bodies = async (zip: JSZip): Promise<Array<string | undefined>> =>
  (await listSlides(zip)).map((s) => s.body)

async function minimal(): Promise<JSZip> {
  const { zip } = await readDeck(
    await buildMinimalDeck([
      { title: ['A ', '–B'], body: '1. one' },
      { body: 'ĐK: chorus', notes: true, image: true },
      { body: '2. two' },
      {},
    ]),
  )
  return zip
}

describe('slide operations (synthetic deck)', () => {
  it('starts out consistent', async () => {
    expect(await checkIntegrity(await minimal())).toEqual([])
  })

  it('clones a slide without its notes, sharing layout and media', async () => {
    const zip = await minimal()
    const [, chorus] = await listSlides(zip)
    const copy = await cloneSlide(zip, chorus!.path)
    expect(copy).toBe('ppt/slides/slide5.xml')
    const rels = await readRels(zip, copy)
    expect(rels.map((r) => r.target).sort()).toEqual(['../media/image1.png', '../slideLayouts/slideLayout1.xml'])
    expect(await readText(zip, copy)).toContain('ĐK: chorus')

    await insertSlides(zip, [copy], 2)
    expect(await bodies(zip)).toEqual(['1. one', 'ĐK: chorus', 'ĐK: chorus', '2. two', undefined])
    expect(await checkIntegrity(zip)).toEqual([])
  })

  it('applies an edit to the cloned XML', async () => {
    const zip = await minimal()
    const copy = await cloneSlide(zip, (await listSlides(zip))[2]!.path, (xml) => xml.replace('2. two', '3. three'))
    await insertSlides(zip, [copy], 4)
    expect((await bodies(zip)).at(-1)).toBe('3. three')
  })

  it('removes slides with their notes and keeps shared parts', async () => {
    const zip = await minimal()
    const slides = await listSlides(zip)
    await removeSlides(zip, [slides[1]!.path, slides[2]!.path])
    expect(await bodies(zip)).toEqual(['1. one', undefined])
    expect(zip.file(/notesSlide/)).toHaveLength(0)
    expect(zip.file('ppt/media/image1.png')).not.toBeNull()
    expect(await checkIntegrity(zip)).toEqual([])
  })

  it('gives new slides unique ids and relationship ids', async () => {
    const zip = await minimal()
    const slides = await listSlides(zip)
    const copies = [await cloneSlide(zip, slides[0]!.path), await cloneSlide(zip, slides[0]!.path)]
    await insertSlides(zip, copies, 0)
    const after = await listSlides(zip)
    expect(new Set(after.map((s) => s.id)).size).toBe(after.length)
    expect(new Set(after.map((s) => s.rId)).size).toBe(after.length)
    expect(await checkIntegrity(zip)).toEqual([])
  })

  it('reports broken packages', async () => {
    const zip = await minimal()
    zip.remove('ppt/slideLayouts/slideLayout1.xml')
    zip.file('ppt/slides/slide99.xml', '<x/>')
    const problems = await checkIntegrity(zip)
    expect(problems.some((p) => p.includes('missing ppt/slideLayouts/slideLayout1.xml'))).toBe(true)
    expect(problems.some((p) => p.includes('slide99.xml: not in the slide list'))).toBe(true)
  })
})

describe.skipIf(!fixturesPresent)('slide operations (sample deck)', () => {
  it('the sample deck is consistent before and after clone + insert + remove', async () => {
    const { zip, slides } = await readDeck(readLocal('deck.pptx'))
    expect(await checkIntegrity(zip)).toEqual([])
    const copy = await cloneSlide(zip, slides[14]!.path)
    await insertSlides(zip, [copy], 13)
    await removeSlides(zip, slides.slice(13, 19).map((s) => s.path))
    const after = await listSlides(zip)
    expect(after).toHaveLength(74 - 6 + 1)
    expect(after[13]?.body).toMatch(/^ĐK: Này Chúa đến/)
    expect(after[14]?.path).toBe(slides[19]?.path)
    expect(await checkIntegrity(zip)).toEqual([])
  })
})
