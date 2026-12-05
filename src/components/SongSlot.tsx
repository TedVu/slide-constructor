import type { SongSectionRange } from '../lib/detect/findSongSections'
import type { Song } from '../lib/lyrics/types'
import type { SongSlot as Slot } from '../state'
import { vi } from '../strings.vi'
import { FileDrop } from './FileDrop'
import { LyricsEditor } from './LyricsEditor'

interface Props {
  index: number
  range: SongSectionRange
  slot: Slot
  onPdf: (file: File) => void
  onSong: (song: Song) => void
}

/** One song: its PDF and the lyrics editor. */
export function SongSlot({ index, range, slot, onPdf, onSong }: Props) {
  return (
    <section className="card slot">
      <header className="slot-head">
        <h3>
          {vi.sectionLabel(index + 1)}
          <span className="muted"> · {vi.sectionOld(range.title)}</span>
        </h3>
        {slot.status !== 'empty' && slot.fileName && <span className="file-name">{slot.fileName}</span>}
      </header>

      <FileDrop
        accept=".pdf,application/pdf"
        prompt={slot.status === 'empty' ? vi.pdfDrop : vi.pdfReplace + ':'}
        compact={slot.status !== 'empty'}
        onFiles={([file]) => file && onPdf(file)}
      />

      {slot.status === 'loading' && <p className="muted">{vi.reading}</p>}
      {slot.status === 'ready' && (
        <>
          {slot.notice && (
            <p className={slot.notice === vi.checkLyrics ? 'help' : 'warning'} role="status">
              {slot.notice}
            </p>
          )}
          <LyricsEditor song={slot.song} onChange={onSong} />
        </>
      )}
    </section>
  )
}
