import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildSong } from '../../../src/lib/lyrics/buildSong'
import { classifyItems } from '../../../src/lib/lyrics/classify'
import { extractItems } from '../../../src/lib/lyrics/extract'
import type { ClassifiedItem, Song } from '../../../src/lib/lyrics/types'
import { fixturesPresent, localPath, readLocal } from '../../helpers/fixtures'

const SIZE = 12
/** Build lyric items from rows of "word@x" tokens. Rows are listed top to bottom from y. */
function rows(spec: Array<[y: number, words: string, italic?: boolean]>): ClassifiedItem[] {
  return spec.flatMap(([y, words, italic = false]) =>
    words.split(' ').map((tok) => {
      const [str = '', x = '0'] = tok.split('@')
      return {
        str: str.replaceAll('_', ' '),
        x: Number(x),
        y,
        width: str.length * 5,
        size: SIZE,
        font: 'lyric',
        italic,
        page: 1,
        kind: 'lyric' as const,
      }
    }),
  )
}

const header: ClassifiedItem[] = [
  { str: 'Tên Bài', x: 200, y: 800, width: 100, size: 30, font: 't', italic: false, page: 1, kind: 'title' },
  { str: 'Tác Giả', x: 450, y: 770, width: 60, size: 12, font: 'a', italic: false, page: 1, kind: 'author' },
]

const texts = (song: Song): string[] =>
  song.sections.map((s) => `${s.kind === 'chorus' ? 'ĐK' : s.number}: ${s.text}`)

describe('buildSong (synthetic)', () => {
  it('drops trailing punctuation from the author', () => {
    const dotted = header.map((i) => (i.kind === 'author' ? { ...i, str: 'Mi Trầm.' } : i))
    expect(buildSong([...dotted, ...rows([[700, '1.@50 Một@70']])]).author).toBe('Mi Trầm')
  })

  it('reads title and author', () => {
    const song = buildSong([...header, ...rows([[700, '1.@50 Một@70 hai@120']])])
    expect(song.title).toBe('Tên Bài')
    expect(song.author).toBe('Tác Giả')
  })

  it('splits stacked rows into verses and continues them across systems', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, '1.@50 Một@70 hai@120'],
        [685, '2.@50 Ba@70 bốn@120'],
        [600, 'năm@70 sáu.@120'],
        [585, 'bảy@70 tám.@120'],
      ]),
    ])
    expect(texts(song)).toEqual(['1: Một hai năm sáu.', '2: Ba bốn bảy tám.'])
  })

  it('copies text printed on only one row into every verse', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [760, 'Mở@70 đầu.@120'], // intro before the numbered rows
        [700, '1.@50 Một@70 hai@120'],
        [685, '2.@50 Ba@70 bốn@120 Chung@300 nhau@350'],
      ]),
    ])
    expect(texts(song)).toEqual(['1: Mở đầu. Một hai Chung nhau', '2: Mở đầu. Ba bốn Chung nhau'])
  })

  it('starts the chorus at ĐK, even in the middle of a row', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, '1.@50 Một@70 hai:@120'],
        [685, '2.@50 Ba@70 bốn:@120 ĐK:@200 Điệp@230 khúc@280'],
        [600, 'tiếp@70 theo.@120'],
      ]),
    ])
    expect(texts(song)).toEqual(['1: Một hai:', '2: Ba bốn:', 'ĐK: Điệp khúc tiếp theo.'])
  })

  it('keeps the chorus first when the song starts with ĐK, and writes an italic echo line in parentheses', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [760, 'ĐK.@50 Chúa@70 ơi@120 miến@200'],
        [745, 'Gieo@300 vào@330 lòng@360', true],
        [700, '1.@50 Đây@70 thân@120'],
        [685, '2.@50 Đây@70 tương@120', true],
      ]),
    ])
    expect(texts(song)).toEqual(['ĐK: Chúa ơi miến (gieo vào lòng)', '1: Đây thân', '2: Đây tương'])
  })

  it('places an echo spread over two lines of music where it is printed', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [760, 'ĐK.@50 thân@70 lúa@120 miến@200'],
        [745, 'Gieo@300 vào@330 lòng@360', true],
        [700, 'gieo@70 vào@100 lòng@130 đời@160'],
        [685, 'đời@40', true],
      ]),
    ])
    expect(texts(song)).toEqual(['ĐK: thân lúa miến (gieo vào lòng đời) gieo vào lòng đời'])
  })

  it('sings a two-row chorus as two passes (1st/2nd ending) and drops "..."', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [800, '1.@50 Lời@70 một.@120'],
        [785, '2.@50 Lời@70 hai.@120 ĐK:@300 Mẹ@330'],
        [700, 'nguồn@70 cậy@120'],
        [685, 'nguồn@70 vui@120'],
        [600, 'nài@70 van.@120 Mẹ_...@200'],
        [585, 'khấn@70 con_...@120'],
        [500, 'nhận@70 lời.@120'],
      ]),
    ])
    expect(texts(song)).toEqual([
      '1: Lời một.',
      '2: Lời hai.',
      'ĐK: Mẹ nguồn cậy nài van. Mẹ nguồn vui khấn con nhận lời.',
    ])
  })

  it('keeps 1st/2nd endings printed before verse 1 on the same row in the chorus (Nguyện Mùa Vọng)', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [800, 'ĐK:@50 Từ@80 trần@110 gian@150'],
        [785, 'đêm@150 con@180'],
        [700, 'Chúa@70 ơi!@120 Nghe@170 lời@200'],
        [685, 'Chúa@70 thương,@120 cho@170 đoàn_...@200'],
        [600, 'Ngày@50 và_...@80 con@120 ngóng@150 chờ.@190 1.@250 Xa@270 xôi.@300'],
        [585, '2.@250 Xin@270 mưa.@300'],
      ]),
    ])
    expect(texts(song)).toEqual([
      'ĐK: Từ trần gian Chúa ơi! Nghe lời Ngày và đêm con Chúa thương, cho đoàn con ngóng chờ.',
      '1: Xa xôi.',
      '2: Xin mưa.',
    ])
  })

  it('reads unmarked lines before verse 1 of a numbered song as the chorus (Loài Người Ơi)', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [800, 'Loài@70 người@100 ơi!@150'],
        [700, 'than.@70 Nào@100 Si@150'],
        [600, 'Be@90 lem@121 -@123 năm@160 ấy.@200'],
        [597, '1.@60'],
        [583, 'Ta@90 theo@120 sao@160 sáng.@200'],
        [580, '2.@60'],
      ]),
    ])
    expect(texts(song)).toEqual(['ĐK: Loài người ơi! than. Nào Si', '1: Be-lem năm ấy.', '2: Ta theo sao sáng.'])
  })

  it('attaches punctuation-only items to the previous word', () => {
    const song = buildSong([...header, ...rows([[700, '1.@50 Một@70 ,@95 hai@120 !@140']])])
    expect(texts(song)).toEqual(['1: Một, hai!'])
  })

  it('recognises a lowercase `Đk:` chorus marker mid-row', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, '1.@50 Một@70'],
        [685, '2.@50 Hai@70 Đk:@150 Hãy@180'],
        [600, 'đến@70 hỡi.@120'],
      ]),
    ])
    expect(texts(song)).toEqual(['1: Một', '2: Hai', 'ĐK: Hãy đến hỡi.'])
  })

  it('drops a metronome mark printed in the lyric font (`♩= 65 -`)', () => {
    const song = buildSong([...header, ...rows([[760, '=_65_-@90'], [700, '1.@50 Một@70'], [685, '2.@50 Hai@70']])])
    expect(texts(song)).toEqual(['1: Một', '2: Hai'])
  })

  it('drops the coda (`....Trời. (Guitare.....)`) after the last system', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, '1.@50 Một@70'],
        [685, '2.@50 Hai@70'],
        [600, '....Trời.@70 (Guitare.....)@150'],
      ]),
    ])
    expect(texts(song)).toEqual(['1: Một', '2: Hai'])
  })

  it('reads unnumbered stacked rows after a leading ĐK as verses, from where the stacking starts', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, 'ĐK.@50 Vui@80 lên_!@110 Trời.@150 Nào@200 ta@240'],
        [685, 'Nào@200 ta@240'],
        [670, 'Nào@200 ta@240'],
        [600, 'đến@70 một.@120'],
        [585, 'đến@70 hai.@120'],
        [570, 'đến@70 ba.@120'],
      ]),
    ])
    expect(texts(song)).toEqual([
      'ĐK: Vui lên! Trời.',
      '1: Nào ta đến một.',
      '2: Nào ta đến hai.',
      '3: Nào ta đến ba.',
    ])
  })

  it('joins syllables split by hyphens (`Ma ri - - a`, `Fa - ti - ma`)', () => {
    const song = buildSong([
      ...header,
      ...rows([
        [700, 'ĐK:_Mẹ@50 Ma_ri@90 -@120'],
        [600, '-_a!@50 Mẹ@100 Fa@130 -@150 ti@160 -@180 ma!@190'],
      ]),
    ])
    expect(texts(song)).toEqual(['ĐK: Mẹ Ma-ri-a! Mẹ Fa-ti-ma!'])
  })
})

const normalize = (song: Song): Song => ({
  ...song,
  sections: song.sections.map((s) => ({ ...s, text: s.text.replace(/\s+/g, ' ').trim() })),
})

const GOLDEN = [1, 2, 3, 4].map((n) => ({ n, pdf: `song${n}.pdf`, golden: `golden/song${n}.json` }))

describe.skipIf(!fixturesPresent)('buildSong on the sample PDFs vs golden lyrics', () => {
  it.each(GOLDEN)('song $n', async ({ pdf, golden }) => {
    const expected = JSON.parse(readFileSync(localPath(golden), 'utf8')) as Song
    const song = buildSong(classifyItems(await extractItems(readLocal(pdf))))
    expect(normalize(song)).toEqual(normalize(expected))
  })
})
