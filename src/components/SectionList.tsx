import type { SongSectionRange } from '../lib/detect/findSongSections'
import { vi } from '../strings.vi'

interface Props {
  ranges: SongSectionRange[]
  slideCount: number
  problems: string[]
  detectedNone: boolean
  onChange: (ranges: SongSectionRange[]) => void
}

/** The detected song sections, with editable start/end slides. */
export function SectionList({ ranges, slideCount, problems, detectedNone, onChange }: Props) {
  const update = (i: number, patch: Partial<SongSectionRange>) =>
    onChange(ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  const add = () => {
    const last = ranges.at(-1)
    const start = Math.min(slideCount, (last?.end ?? 0) + 1)
    onChange([...ranges, { start, end: start, title: '', author: '' }])
  }

  return (
    <div className="sections">
      <p className="help">{detectedNone ? vi.noSections : vi.sectionsHelp}</p>
      <ol className="section-list">
        {ranges.map((r, i) => (
          <li key={i} className="section-row">
            <strong>{vi.sectionLabel(i + 1)}</strong>
            <span className="muted">{vi.sectionOld(r.title)}</span>
            <label>
              {vi.from}{' '}
              <input
                type="number"
                min={1}
                max={slideCount}
                value={r.start}
                onChange={(e) => update(i, { start: Number(e.target.value) })}
              />
            </label>
            <label>
              {vi.to}{' '}
              <input
                type="number"
                min={1}
                max={slideCount}
                value={r.end}
                onChange={(e) => update(i, { end: Number(e.target.value) })}
              />
            </label>
            <button type="button" className="ghost" onClick={() => onChange(ranges.filter((_, j) => j !== i))}>
              {vi.removeSection}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="ghost" onClick={add}>
        {vi.addSection}
      </button>
      {problems.map((p) => (
        <p key={p} className="error" role="alert">
          {p}
        </p>
      ))}
    </div>
  )
}
