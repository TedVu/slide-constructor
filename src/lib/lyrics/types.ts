/** One text item from a PDF page, in PDF points (y grows upwards). */
export interface PdfItem {
  str: string
  x: number
  y: number
  /** Advance width of the text in points. */
  width: number
  size: number
  font: string
  italic: boolean
  page: number
}

export type ItemKind = 'title' | 'author' | 'lyric' | 'other'

export interface ClassifiedItem extends PdfItem {
  kind: ItemKind
}

export interface SongSection {
  kind: 'verse' | 'chorus'
  /** Verse number (1-based). Not set for the chorus. */
  number?: number
  text: string
}

export interface Song {
  title: string
  author: string
  sections: SongSection[]
}
