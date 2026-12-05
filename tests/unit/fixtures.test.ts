import { describe, expect, it } from 'vitest'
import { fixturesPresent, readLocal } from '../helpers/fixtures'

describe.skipIf(!fixturesPresent)('local sample fixtures', () => {
  it('loads the sample deck as a zip', () => {
    const deck = readLocal('deck.pptx')
    expect([deck[0], deck[1]]).toEqual([0x50, 0x4b]) // "PK"
  })
})
