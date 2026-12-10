# Spec: Slide Constructor — V1

Status: approved (2026-12-03)

## Objective

A website that updates the weekly Mass slide deck (Vietnamese Catholic choir/community) with
the week's new songs. Today someone retypes each song's lyrics into PowerPoint by hand. The app:

1. Takes the current deck (`.pptx`) and finds the song sections in it.
2. Takes one sheet-music PDF per song and pulls out the **lyrics** (title, author, verses,
   chorus). Chords and notation are dropped.
3. Rebuilds each song section with the new lyrics, in the deck's existing slide style.
4. Returns the updated `.pptx`. The user exports the PDF from PowerPoint (File → Export).

**Users:** choir or parish volunteers on a laptop browser. They aren't technical.
**Privacy:** everything runs in the browser and no files leave the machine. The deck holds
parishioners' names in prayer intentions.

## What the sample files show

Sample deck: `CHÚA NHẬT TUẦN 2 - MÙA VỌNG B.pptx` (74 slides, 16:9). Sample songs: 4 PDFs
named `1 …pdf` to `4 …pdf`.

**The deck's song sections** follow one pattern (slides 14–19, 38–41, 57–63, 65–69):

| Slide | Content | Formatting (copied as-is) |
|---|---|---|
| Song title slide | Title shape: `TRONG RỪNG SÂU ` (32pt) + `–LM. MI TRẦM` (20pt), theme colour `accent1`. Body: the first section | Layout 1, body 36pt navy `#002060` |
| Verse slide (`1.`, `2.` …) | One section as a single paragraph | Layout 1, body **40pt** navy `#002060` |
| Chorus slide (`ĐK:`, meaning *điệp khúc*) | The chorus as a single paragraph | Layout 1, body **36pt** navy `#002060` |
| End | Blank separator slide (layout 3), which is *not* part of the song | — |

The body font is **bold Verdana**, inherited from layout 1's placeholder style (corrected
during T8: an earlier reading said Arial from the theme). No song slide sets a font of its own,
so copying the slide keeps the font. All 4 songs in the sample deck follow this pattern.

The chorus is repeated after every verse. If the song starts with the chorus, the order is
`ĐK, 1, ĐK, 2, ĐK, 3, ĐK`; otherwise it's `1, ĐK, 2, ĐK, 3, ĐK`.

**The song PDFs** are text-based sheet music (no OCR needed), one page each:

- Lyric syllables are real text with x/y positions. Chords are a separate, smaller font, and
  notation glyphs are empty strings. Checked with `pdfjs-dist` 6.5.438.
- **3 of the 4 use the legacy VNI font encoding** (`Ñöôøng` = `Đường`, `Chuùa` = `Chúa`). These
  must be converted to Unicode. One uses Unicode already, but writes `ÐK` with `Ð` (U+00D0)
  instead of `Đ`.
- Verses are printed **stacked**: in each line of music, row 1 is verse 1, row 2 is verse 2,
  and so on. The extracted text comes out jumbled (`1. Đây / 2. Đây / 3. Đây / thân / tương …`),
  so the lyrics have to be rebuilt from positions, not from text order.
- Irregular cases in the samples: the chorus starts partway through a verse-2 row (song 3); the
  chorus has two rows played in sequence for 1st/2nd endings (song 4, rows are *not* parallel
  verses); an italic echo line (`Gieo vào lòng đời`, song 2), written in parentheses where it
  is printed; verse rows of different
  lengths (song 1); the chorus printed first (song 2).

Automatic extraction will get most songs right but won't be perfect. **The user reviewing and
editing the lyrics is a required step**, not an optional extra.

## User Flow & Acceptance Criteria

**1. Upload deck**
- One `.pptx` by picker or drag-and-drop. Any other file is rejected with a plain message.

**2. Confirm song sections (auto-detected)**
- A song section starts at a slide whose title text matches `TITLE –AUTHOR` (uppercase, with a
  dash) and whose body starts with `1.` or `ĐK`/`ĐK.`/`ĐK:`. It continues through each
  following slide whose text starts with a verse number or `ĐK`, and stops at the first slide
  that doesn't (normally the blank separator). It also continues through a slide this app wrote
  to continue a section that didn't fit (no title, body text without a label), but only when the
  slide after it is still part of the song or is the empty separator. This way next week's run
  still detects this week's output. (Added during T9, approved 2026-12-04.)
- On the sample deck, detection finds exactly 4 sections: 14–19, 38–41, 57–63, 65–69.
- Each section is listed with its old song title and slide range. Every week **all** the songs
  are replaced. The list is only for checking that detection got it right; if it's wrong, the
  user can change a section's start or end slide.
- The number of song slots equals the number of sections. Slot order = order in the deck
  (song 1 = first song in the deck, song 2 = second, and so on).

**3. Upload songs**
- One PDF per slot. The user can also drop all the PDFs at once: files whose names start with
  a number (`1 …`, `2 …`) go into slot 1, 2, … in that order.
- After each upload, an editor shows the extracted **title**, **author** and **sections**
  (verse 1…n, chorus), each in its own editable textarea. The user can fix text, add or remove
  a section, and mark which section is the chorus.
- A PDF with no lyric text (scanned or image-only) shows "File PDF này không có chữ — vui lòng
  gõ lời bài hát vào bên dưới" and an empty editor.

**4. Replace & download**
- The **Thay thế** (Replace) button is enabled only when **every** slot has a song with a
  title and at least one section. There is no partial replace.
- For each song section in the deck, the old song slides are removed and replaced with new
  ones, in the chorus-repeat order above. The labels are `1.`, `2.` … for verses and `ĐK:` for
  the chorus.

### Keeping the style (top priority)

The new slides must look exactly like the old ones. **Only the text changes.** Every new slide
is a **copy of an old slide from the same song section**, so the layout, the position and size
of the text boxes, the font, colour, size, background and spacing all come along unchanged:

| New slide | Copied from (in the same song section) | Text replaced |
|---|---|---|
| Title slide | The old title slide | Title: `TÊN BÀI –TÁC GIẢ`, keeping its 2 run styles (32pt + 20pt). Body: the first section |
| Verse slide | The old song's first verse slide (40pt) | The verse paragraph |
| Chorus slide | The old song's first `ĐK` slide (36pt) | The chorus paragraph |

- If the old song has no verse slide or no chorus slide, the other kind of slide is used as the
  template, with its formatting unchanged.
- When text is replaced, the section goes into **one paragraph** that keeps its `<a:pPr>`.
  Each line of the lyrics is a run copying the old text run's `<a:rPr>` (size, colour, any
  font), and lines are separated by `<a:br>`. Other paragraphs, empty ones included, are
  removed. The `lang` is set to `vi-VN` and leftover attributes such as `err="1"` are removed.
- The app never adds a font or size that wasn't already in the old slide. **Exceptions, from
  the final deck the user approved on 2026-12-06** (`CHUA_NHAT_TUAN_2_MUA_VONG_B_THAY_4_BAI_HAT_V2`):
  lyric paragraphs are **centred** (`algn="ctr"`, replacing the left alignment chosen on
  2026-12-04), and the label (`1.`, `ĐK:`) is its own run in **red `FF0000`** (or in the old
  slide's own label colour, if it had one). The new slide keeps the old slide's layout and
  master.
- **Lyric text** is tidied when it is read from the PDF (the user can still edit it): one
  sentence per line (a line ends at `.` or `?`, not at `!`); a missing period is added before a
  capitalised word that starts a new sentence (`cho phẳng Vì này` → `cho phẳng.` / `Vì này`),
  except words that are always capitalised (Chúa, Mẹ, Ngài, …); the letter after `.`, `!`, `?`
  is capitalised; the section ends with `.` instead of `:` or nothing.
- The title is written in uppercase like the deck (`HÃY DỌN ĐƯỜNG –LM. MI TRẦM`). Vietnamese
  is uppercased with `toLocaleUpperCase('vi')`, so the tone marks are kept.
  Trailing punctuation is dropped from the author (`Mi Trầm.` → `MI TRẦM`); inner periods such
  as `Lm.` stay (decided 2026-12-04).
- Labels already typed in a section (`ĐK:`, `ĐK: ĐK:`, `1.`) are removed before the app adds
  its own, so a label is never doubled.
- Verse order follows the numbers printed in the PDF (decided 2026-12-04).
- **Long text:** if a section doesn't fit in the text box at the template's size, it continues
  onto another slide of the same kind, split between lines (then at the end of a sentence,
  then a comma), with the lines balanced between the slides. The text is never shrunk and never
  cut off. The continuation slide has no label of its own.
  The fit is measured with the real character widths of bold Verdana and the deck's character
  spacing (-1.7pt), on the whole placeholder height (the text is centred vertically). This
  matches PowerPoint's own line count on 44 of 47 sample slides and is never below it
  (checked in PowerPoint on 2026-12-06).
- Every slide outside the replaced ranges, the separators included, stays byte-identical and in
  the same order.
- The file downloads as `<original-name>-updated.pptx` and opens with no repair prompt in
  PowerPoint, Keynote and a Google Slides import.

## Tech Stack

This is a standalone web app in its own repo. The Expo/React Native rules in the parent folder's
`AGENTS.md` don't apply.

| Concern | Choice |
|---|---|
| App | Vite + React + TypeScript (strict) |
| PPTX read/write | `jszip` + browser `DOMParser`/`XMLSerializer` on the raw OOXML (cloning slides exactly, adding new slides, rels, content types, `presentation.xml` slide list) |
| PDF text | `pdfjs-dist` legacy build (text items with font, size and x/y position; the legacy build runs under Node and older browsers) |
| VNI → Unicode | Our own small mapping table in `lib/lyrics/vni.ts`, tested against the sample PDFs |
| Unit tests | Vitest |
| XML in Node + browser | `@xmldom/xmldom` (approved 2026-12-03) |
| E2E | Headless Edge/Chrome over the DevTools protocol (`scripts/e2e.ts`, no extra dependencies; Playwright and Testing Library could not be installed, decided 2026-12-04) |
| Lint | oxlint (Vite template default, replaces ESLint + Prettier) |
| Hosting | Any static host |

Versions are pinned at setup to the latest stable and recorded in `package.json`.

## Commands

```bash
npm install
npm run dev          # Vite dev server
npm run build        # tsc --noEmit && vite build
npm run preview      # serve production build
npm run lint         # eslint .
npm run typecheck    # tsc --noEmit
npm test             # vitest run
npm run test:watch   # vitest
npm run test:e2e     # build, serve dist/, run the flow in headless Edge/Chrome
```

## Project Structure

```
src/
  main.tsx, App.tsx     → step flow: deck → sections → songs → replace
  components/           → DeckUpload, SectionList, SongSlot, LyricsEditor, ReplaceButton
  lib/pptx/             → readDeck, listSlides, cloneSlide, removeSlides, insertSlides, writeDeck
  lib/detect/           → findSongSections(slides): pure rules over slide summaries
  lib/lyrics/           → extractItems (pdfjs), vni.ts, classifyItems (title/author/chord/lyric),
                          groupRows → systems → verses/chorus, normalize (Ð→Đ, spacing)
  lib/layout/           → orderSections (chorus repeat), splitToFit
  lib/replace.ts        → deck + sections + songs → Blob
tests/
  fixtures/synthetic/   → small fixtures built by code (minimal .pptx, lists of PDF text items). Committed
  fixtures/local/       → real sample deck + 4 PDFs + golden/*.json. **Gitignored, local only**
  unit/                 → mirrors lib/
e2e/
```

`lib/` has no React imports. The data types shared between modules are:

```ts
interface Song { title: string; author: string; sections: SongSection[] }
interface SongSection { kind: 'verse' | 'chorus'; number?: number; text: string }
interface DeckSection { startSlide: number; endSlide: number; oldTitle: string }
```

## Code Style

```ts
// lib/lyrics/rows.ts
/** Group lyric items into rows by y position (pdf points); tolerance covers baseline jitter. */
export function groupRows(items: LyricItem[], tolerance = 3): LyricRow[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: LyricRow[] = [];
  for (const item of sorted) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - item.y) <= tolerance) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows;
}
```

- Named exports, small pure functions, no `any`.
- **UI in Vietnamese** (V1). All UI strings live in one file, `src/strings.vi.ts`, with nothing
  hardcoded scattered through components. Messages say what to do next, e.g. "Không tìm thấy bài
  hát nào trong file PowerPoint — vui lòng chọn khoảng slide bằng tay." The code (variable
  names, comments) stays in English.

## Testing Strategy

- **Sample files are local only**, in `tests/fixtures/local/` (gitignored). Tests that need
  them use `describe.skipIf(!fixturesPresent)`, so they still run on this machine but are
  skipped on another machine or in CI. The committed tests use synthetic fixtures only.
- **Golden lyrics:** `tests/fixtures/local/golden/<n>.json` holds the correct `Song` for each
  sample PDF. I draft these from the sheet music and **you check them**. The extraction tests
  compare against them.
- **Unit tests (Vitest), written test-first:** VNI decoding (whole-word table taken from the
  samples), row/system grouping, verse de-interleaving, chorus detection including mid-row
  `ĐK`, section detection on the sample deck (expects the 4 ranges above), chorus-repeat
  ordering, split-to-fit.
- **Round-trip test:** replace all 4 songs in the sample deck, reopen the output with JSZip,
  then check that the slide count and order are as expected, the slides outside the replaced
  ranges are byte-identical, and no relationship or content-type entries are left dangling.
- **E2E (`scripts/e2e.ts`, headless Edge/Chrome):** upload the deck, drop the 4 PDFs, Replace, check the downloaded file.
- **Manual check per release:** open the output in PowerPoint and Google Slides.
- Coverage: 90% lines in `lib/`.

## Boundaries

- **Always:** process files only in the browser; leave non-song slides untouched; run lint,
  typecheck and tests before calling a task done; add a fixture-based test when fixing an
  extraction bug.
- **Ask first:** adding a server or backend; adding dependencies beyond the stack table;
  changing the detection rules after approval.
- **Never:** commit the real sample deck, PDFs or golden lyrics to git. The deck has
  parishioners' names and the songs are copyrighted.
- **Never:** upload or transmit file contents; send lyrics to AI or OCR services; make up or
  "fix" lyrics beyond decoding and spacing; drop text that doesn't fit.

## Success Criteria

1. Detection on the sample deck returns exactly 14–19, 38–41, 57–63, 65–69.
2. Automatic extraction matches the golden lyrics for **at least 3 of the 4 sample songs with
   no edits**. Every song is word-for-word correct after editing in the UI.
3. VNI decoding turns every lyric word in songs 1, 3 and 4 into correct Unicode Vietnamese
   (no leftover `ñ`, `ö`, `ô` + tone-mark sequences).
4. **Style:** in the output deck, every new slide has the same layout, placeholders, position,
   size and run formatting (`sz`, colour, font) as its template slide from the same song.
   Verse slides are 40pt, ĐK slides 36pt, the title 32pt + 20pt, all in the deck's own font (bold Verdana) and colours. An
   automated test compares the XML of each new slide with its template's, ignoring only the
   text. Every other slide is byte-identical.
5. The output opens with no repair prompt in PowerPoint and imports into Google Slides.
   (PowerPoint: checked by opening it through COM on 2026-12-04. Google Slides: still to check by hand.)
6. No network request carries file contents (checked in E2E).
7. The full sample run (74-slide deck + 4 PDFs) finishes in under 3 s on a typical laptop.

## Out of Scope (Deferred)

- **Direct PDF download.** Needs server-side PPTX→PDF conversion (LibreOffice or Gotenberg).
- **OCR for scanned or image-only PDFs.** For now the user types the lyrics in the editor.
- **Updating the cover slide** (`CHÚA NHẬT II – MÙA VỌNG NĂM B`), readings, prayer intentions.
- **Multi-page PDFs.** None of the samples have one. V1 reads every page but isn't tuned for them.
- **A song library**, so lyrics fixed once can be reused next time.
- **English UI** or other languages.
- **Partial replace** (replacing only some songs). Not needed: every week all the songs change.
- **Google Slides integration.**

## Decisions (settled)

1. The sample files are for reference only. They are **not committed to git** and stay in
   `tests/fixtures/local/` (gitignored).
2. **ĐK = điệp khúc**. The output always uses `ĐK:`.
3. Song order is fixed: PDF 1 → first song in the deck, PDF 2 → second, and so on.
4. **All** songs are replaced every week. There's no partial replace.
5. The UI is **in Vietnamese**.

## Open Questions

None left.
