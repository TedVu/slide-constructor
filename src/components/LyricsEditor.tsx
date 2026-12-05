import type { Song, SongSection } from '../lib/lyrics/types'
import { sectionLabels } from '../state'
import { vi } from '../strings.vi'

interface Props {
  song: Song
  onChange: (song: Song) => void
}

/** Edit title, author and each section (verse / ĐK) of a song. */
export function LyricsEditor({ song, onChange }: Props) {
  const labels = sectionLabels(song.sections)
  const setSections = (sections: SongSection[]) => onChange({ ...song, sections })
  const update = (i: number, patch: Partial<SongSection>) =>
    setSections(song.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const move = (i: number, by: number) => {
    const next = [...song.sections]
    const [item] = next.splice(i, 1)
    if (item) next.splice(i + by, 0, item)
    setSections(next)
  }

  return (
    <div className="editor">
      <div className="editor-head">
        <label>
          {vi.songTitle}
          <input value={song.title} onChange={(e) => onChange({ ...song, title: e.target.value })} />
        </label>
        <label>
          {vi.songAuthor}
          <input value={song.author} onChange={(e) => onChange({ ...song, author: e.target.value })} />
        </label>
      </div>

      {song.sections.map((section, i) => (
        <div key={i} className={`part part--${section.kind}`}>
          <div className="part-head">
            <strong>{labels[i]}</strong>
            <select
              aria-label={labels[i]}
              value={section.kind}
              onChange={(e) => update(i, { kind: e.target.value as SongSection['kind'] })}
            >
              <option value="verse">{vi.kindVerse}</option>
              <option value="chorus">{vi.kindChorus}</option>
            </select>
            <span className="spacer" />
            <button type="button" className="ghost" disabled={i === 0} onClick={() => move(i, -1)}>
              {vi.moveUp}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={i === song.sections.length - 1}
              onClick={() => move(i, 1)}
            >
              {vi.moveDown}
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => setSections(song.sections.filter((_, j) => j !== i))}
            >
              {vi.removePart}
            </button>
          </div>
          <textarea
            aria-label={labels[i]}
            rows={Math.max(3, Math.ceil(section.text.length / 70))}
            value={section.text}
            onChange={(e) => update(i, { text: e.target.value })}
          />
        </div>
      ))}

      <div className="editor-actions">
        <button type="button" className="ghost" onClick={() => setSections([...song.sections, { kind: 'verse', text: '' }])}>
          {vi.addVerse}
        </button>
        <button type="button" className="ghost" onClick={() => setSections([...song.sections, { kind: 'chorus', text: '' }])}>
          {vi.addChorus}
        </button>
      </div>
    </div>
  )
}
