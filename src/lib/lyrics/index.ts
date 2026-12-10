import { buildSong } from './buildSong'
import { classifyItems } from './classify'
import { extractItems } from './extract'
import { formatLyrics } from './format'
import type { Song } from './types'

export type { Song, SongSection } from './types'
export { formatLyrics } from './format'

/** Tidy every section's punctuation and put one sentence per line (see formatLyrics). */
export function formatSong(song: Song): Song {
  return { ...song, sections: song.sections.map((s) => ({ ...s, text: formatLyrics(s.text) })) }
}

/** PDF bytes → song lyrics (title, author, verses, ĐK). Runs fully in the browser. */
export async function extractSong(pdf: Uint8Array): Promise<Song> {
  return formatSong(buildSong(classifyItems(await extractItems(pdf))))
}
