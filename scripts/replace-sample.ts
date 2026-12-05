/**
 * Run the whole pipeline on the local sample files (never committed):
 * tests/fixtures/local/deck.pptx + song1..N.pdf → tests/fixtures/local/out/deck-updated.pptx
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { findSongSections } from '../src/lib/detect/findSongSections'
import { extractSong } from '../src/lib/lyrics'
import { checkIntegrity } from '../src/lib/pptx/integrity'
import { readDeck } from '../src/lib/pptx/readDeck'
import { replaceSongs } from '../src/lib/replace'

const dir = join(import.meta.dirname, '..', 'tests', 'fixtures', 'local')
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, name)))

const started = performance.now()
const deckBytes = read('deck.pptx')
const sections = findSongSections((await readDeck(deckBytes)).slides)
const songs = await Promise.all(
  sections.map((_, i) => {
    const file = `song${i + 1}.pdf`
    if (!existsSync(join(dir, file))) throw new Error(`Missing ${file}`)
    return extractSong(read(file))
  }),
)
const output = await replaceSongs(
  deckBytes,
  sections.map((section, i) => ({ section, song: songs[i]! })),
)

const after = await readDeck(output)
const problems = await checkIntegrity(after.zip)
mkdirSync(join(dir, 'out'), { recursive: true })
const outPath = join(dir, 'out', 'deck-updated.pptx')
writeFileSync(outPath, output)

for (const [i, s] of findSongSections(after.slides).entries()) {
  const old = sections[i]
  console.log(`Bài ${i + 1}: ${old?.title} (${old?.start}–${old?.end}) → ${s.title} –${s.author} (${s.start}–${s.end})`)
}
console.log(`${after.slides.length} slides, ${problems.length} integrity problems`)
for (const p of problems) console.log(`  ! ${p}`)
console.log(`Wrote ${outPath} in ${Math.round(performance.now() - started)} ms`)
