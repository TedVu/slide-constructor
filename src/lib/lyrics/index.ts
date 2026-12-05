import { buildSong } from './buildSong'
import { classifyItems } from './classify'
import { extractItems } from './extract'
import type { Song } from './types'

export type { Song, SongSection } from './types'

/** PDF bytes → song lyrics (title, author, verses, ĐK). Runs fully in the browser. */
export async function extractSong(pdf: Uint8Array): Promise<Song> {
  return buildSong(classifyItems(await extractItems(pdf)))
}
