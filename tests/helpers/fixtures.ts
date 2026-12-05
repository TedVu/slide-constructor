import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Real sample files live here locally only (gitignored). */
export const LOCAL_DIR = fileURLToPath(new URL('../fixtures/local/', import.meta.url))

export const localPath = (name: string): string => LOCAL_DIR + name

export const SONG_FILES = ['song1.pdf', 'song2.pdf', 'song3.pdf', 'song4.pdf'] as const

export const fixturesPresent: boolean =
  existsSync(localPath('deck.pptx')) && SONG_FILES.every((f) => existsSync(localPath(f)))

export const readLocal = (name: string): Uint8Array => new Uint8Array(readFileSync(localPath(name)))
