import { describe, expect, it } from 'vitest'
import { readDeck } from '../../../src/lib/pptx/readDeck'
import { fixturesPresent, readLocal } from '../../helpers/fixtures'
import { buildMinimalDeck } from '../../helpers/minimalDeck'

describe('readDeck (synthetic)', () => {
  it('lists slides in presentation order with title and body text', async () => {
    const deck = await readDeck(
      await buildMinimalDeck([
        { title: ['BÀI A ', '–TÁC GIẢ'], body: '1. Lời một' },
        { body: 'ĐK: Điệp khúc' },
        {},
      ]),
    )
    expect(deck.slides.map((s) => [s.number, s.path, s.title, s.body])).toEqual([
      [1, 'ppt/slides/slide3.xml', 'BÀI A –TÁC GIẢ', '1. Lời một'],
      [2, 'ppt/slides/slide2.xml', undefined, 'ĐK: Điệp khúc'],
      [3, 'ppt/slides/slide1.xml', undefined, undefined],
    ])
    expect(deck.slides[0]?.layout).toBe('ppt/slideLayouts/slideLayout1.xml')
    expect(deck.slides.map((s) => s.id)).toEqual([300, 301, 302])
  })

  it('rejects a zip that is not a presentation', async () => {
    const JSZip = (await import('jszip')).default
    const zip = new JSZip().file('hello.txt', 'hi')
    await expect(readDeck(await zip.generateAsync({ type: 'uint8array' }))).rejects.toThrow(
      /Not a PowerPoint file/,
    )
  })
})

describe.skipIf(!fixturesPresent)('readDeck (sample deck)', () => {
  it('reads all 74 slides with the song title slide at 14', async () => {
    const deck = await readDeck(readLocal('deck.pptx'))
    expect(deck.slides).toHaveLength(74)
    expect(deck.slides[13]?.title).toBe('TRONG RỪNG SÂU –LM. MI TRẦM')
    expect(deck.slides[13]?.body).toMatch(/^1\. Trong rừng sâu/)
    expect(deck.slides[14]?.body).toMatch(/^ĐK: Này Chúa đến/)
  })
})
