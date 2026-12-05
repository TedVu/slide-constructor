import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { vi } from '../strings.vi'

interface Props {
  accept: string
  multiple?: boolean
  prompt: string
  onFiles: (files: File[]) => void
  children?: ReactNode
  compact?: boolean
}

/** A drop zone with a file picker button. */
export function FileDrop({ accept, multiple = false, prompt, onFiles, children, compact = false }: Props) {
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      className={`drop${over ? ' drop--over' : ''}${compact ? ' drop--compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <span>{prompt} </span>
      <label htmlFor={id} className="link-button">
        {vi.pickFile}
      </label>
      <input
        id={id}
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length > 0) onFiles(files)
          if (input.current) input.current.value = ''
        }}
      />
      {children}
    </div>
  )
}
