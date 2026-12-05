import { useState } from 'react'
import { FileDrop } from './components/FileDrop'
import { SectionList } from './components/SectionList'
import { SongSlot } from './components/SongSlot'
import { findSongSections, type SongSectionRange } from './lib/detect/findSongSections'
import { downloadFile } from './lib/download'
import type { Song } from './lib/lyrics/types'
import { readDeck } from './lib/pptx/readDeck'
import {
  assignToSlots,
  canReplace,
  emptySong,
  isPdf,
  isPptx,
  outputName,
  rangeProblems,
  slotFromPdf,
  type SongSlot as Slot,
} from './state'
import { vi } from './strings.vi'

interface LoadedDeck {
  name: string
  bytes: Uint8Array
  slideCount: number
}

type ReplaceState =
  | { status: 'idle' }
  | { status: 'working' }
  | { status: 'done'; fileName: string; bytes: Uint8Array }
  | { status: 'failed'; message: string }

/** pdf.js is large: load it (and its worker) only when the first PDF arrives. */
async function readSongFromPdf(file: File): Promise<Song> {
  const [{ extractSong }] = await Promise.all([import('./lib/lyrics'), import('./pdfWorker')])
  return extractSong(new Uint8Array(await file.arrayBuffer()))
}

const resize = (slots: Slot[], n: number): Slot[] =>
  Array.from({ length: n }, (_, i) => slots[i] ?? { status: 'empty' })

export function App() {
  const [deck, setDeck] = useState<LoadedDeck>()
  const [deckError, setDeckError] = useState<string>()
  const [deckLoading, setDeckLoading] = useState(false)
  const [ranges, setRanges] = useState<SongSectionRange[]>([])
  const [detectedNone, setDetectedNone] = useState(false)
  const [slots, setSlots] = useState<Slot[]>([])
  const [pdfError, setPdfError] = useState<string>()
  const [result, setResult] = useState<ReplaceState>({ status: 'idle' })

  const slideCount = deck?.slideCount ?? 0
  const problems = deck ? rangeProblems(ranges, slideCount) : []
  const ready = canReplace(deck !== undefined, ranges, slideCount, slots)

  const changeRanges = (next: SongSectionRange[]) => {
    setRanges(next)
    setSlots((s) => resize(s, next.length))
    setResult({ status: 'idle' })
  }

  const openDeck = async (file: File) => {
    setDeckError(undefined)
    setResult({ status: 'idle' })
    if (!isPptx(file.name)) {
      setDeckError(vi.notPptx)
      return
    }
    setDeckLoading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { slides } = await readDeck(bytes)
      const found = findSongSections(slides)
      setDeck({ name: file.name, bytes, slideCount: slides.length })
      setDetectedNone(found.length === 0)
      changeRanges(found)
    } catch {
      setDeckError(vi.deckBroken)
    } finally {
      setDeckLoading(false)
    }
  }

  const setSlot = (i: number, slot: Slot) => {
    setSlots((s) => s.map((x, j) => (j === i ? slot : x)))
    setResult({ status: 'idle' })
  }

  const updateSong = (i: number, song: Song) => {
    setSlots((s) => s.map((x, j) => (j === i && x.status === 'ready' ? { ...x, song } : x)))
    setResult({ status: 'idle' })
  }

  const loadPdf = async (i: number, file: File) => {
    setPdfError(undefined)
    if (!isPdf(file.name)) {
      setPdfError(vi.notPdf)
      return
    }
    setSlot(i, { status: 'loading', fileName: file.name })
    try {
      setSlot(i, slotFromPdf(file.name, await readSongFromPdf(file)))
    } catch {
      setSlot(i, { status: 'ready', fileName: file.name, song: emptySong(), notice: vi.pdfBroken })
    }
  }

  const loadManyPdfs = (files: File[]) => {
    const pdfs = files.filter((f) => isPdf(f.name))
    setPdfError(pdfs.length < files.length ? vi.notPdf : undefined)
    const pairs = assignToSlots(
      pdfs.map((f) => f.name),
      slots.length,
      slots.map((s) => s.status !== 'empty'),
    )
    for (const [f, slot] of pairs) {
      const file = pdfs[f]
      if (file) void loadPdf(slot, file)
    }
  }

  const replace = async () => {
    if (!deck || !ready) return
    setResult({ status: 'working' })
    try {
      const { replaceSongs } = await import('./lib/replace')
      const bytes = await replaceSongs(
        deck.bytes,
        ranges.map((section, i) => {
          const slot = slots[i]
          if (slot?.status !== 'ready') throw new Error('missing song')
          return { section, song: slot.song }
        }),
      )
      const fileName = outputName(deck.name)
      downloadFile(bytes, fileName)
      setResult({ status: 'done', fileName, bytes })
    } catch (e) {
      setResult({ status: 'failed', message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <div className="site">
      <header className="site-header">
        <img src="/brand/logo.png" alt={vi.logoAlt} width={100} height={100} />
        <div className="site-name">
          <strong>{vi.siteName.toLocaleUpperCase('vi')}</strong>
          <span>{vi.siteSub1.toLocaleUpperCase('vi')}</span>
          <span>{vi.siteSub2.toUpperCase()}</span>
        </div>
      </header>
      <div className="title-band">
        <h1>{vi.appTitle}</h1>
        <p className="muted">{vi.appIntro}</p>
      </div>
      <main className="page">
        <section className="card">
          <h2>{vi.step1}</h2>
          {deck ? (
            <p className="deck-loaded">
              <strong>{vi.deckLoaded(deck.name, deck.slideCount)}</strong>
            </p>
          ) : null}
          <FileDrop
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            prompt={deck ? vi.deckChange + ':' : vi.deckDrop}
            compact={deck !== undefined}
            onFiles={([file]) => file && void openDeck(file)}
          />
          {deckLoading && <p className="muted">{vi.reading}</p>}
          {deckError && (
            <p className="error" role="alert">
              {deckError}
            </p>
          )}
        </section>

        {deck && (
          <section className="card">
            <h2>{vi.step2}</h2>
            <SectionList
              ranges={ranges}
              slideCount={slideCount}
              problems={problems}
              detectedNone={detectedNone}
              onChange={changeRanges}
            />
          </section>
        )}

        {deck && ranges.length > 0 && (
          <>
            <section className="card">
              <h2>{vi.step3}</h2>
              <FileDrop accept=".pdf,application/pdf" multiple prompt={vi.pdfMultiDrop} onFiles={loadManyPdfs} />
              {pdfError && (
                <p className="error" role="alert">
                  {pdfError}
                </p>
              )}
            </section>
            {ranges.map((range, i) => (
              <SongSlot
                key={i}
                index={i}
                range={range}
                slot={slots[i] ?? { status: 'empty' }}
                onPdf={(file) => void loadPdf(i, file)}
                onSong={(song) => updateSong(i, song)}
              />
            ))}
          </>
        )}

        {deck && (
          <section className="card replace">
            <h2>{vi.step4}</h2>
            <button
              type="button"
              className="primary"
              disabled={!ready || result.status === 'working'}
              onClick={() => void replace()}
            >
              {result.status === 'working' ? vi.replacing : vi.replace}
            </button>
            {!ready && <p className="muted">{vi.replaceNeeds}</p>}
            {result.status === 'done' && (
              <p className="success" role="status">
                {vi.replaceDone(result.fileName)}{' '}
                <button type="button" className="link-button" onClick={() => downloadFile(result.bytes, result.fileName)}>
                  {vi.downloadAgain}
                </button>
              </p>
            )}
            {result.status === 'failed' && (
              <p className="error" role="alert">
                {vi.replaceFailed(result.message)}
              </p>
            )}
          </section>
        )}
      </main>
      <footer className="site-footer">{vi.footer}</footer>
    </div>
  )
}
