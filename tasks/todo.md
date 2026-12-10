# Tasks: Slide Constructor — V1

Spec: [SPEC.md](../SPEC.md) · Plan: [plan.md](plan.md)

Definition of Done for every task: `npm run lint`, `npm run typecheck` and `npm test` are green,
and no sample file is staged in git.

---

## Phase 1: Foundation

- [x] **T1: Scaffold project, tooling, local fixtures** (M)
  - Acceptance:
    - Vite + React + TS (strict), Vitest, ESLint + Prettier, with the scripts listed in SPEC § Commands. Package versions are the latest stable.
    - `.gitignore` includes `tests/fixtures/local/`, `node_modules`, `dist`, `*-updated.pptx`.
    - The sample deck has been **moved** from the repo root to `tests/fixtures/local/deck.pptx`, and the 4 PDFs copied in as `song1.pdf` … `song4.pdf`. `git status` doesn't show them.
    - `tests/helpers/fixtures.ts` exports `fixturesPresent` and paths for `describe.skipIf`.
  - Verify: `npm run build && npm test && npm run lint`; `git status --ignored` shows the fixtures as ignored.
  - Files: `package.json`, `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`, `.gitignore`, `tests/helpers/fixtures.ts`
  - Deps: none

## Phase 2: Lyrics extraction

- [x] **T2: VNI → Unicode decoder** (S)
  - Acceptance:
    - `decodeVni(s)` converts VNI-Windows to NFC Unicode, e.g. `Haõy Doïn Ñöôøng` → `Hãy Dọn Đường`, `Nguoàn Caäy Troâng` → `Nguồn Cậy Trông`, `toäi` → `tội`, `phaúng` → `phẳng`.
    - `looksLikeVni(s)` tells VNI text apart from Unicode, so song 2 (Unicode) is left unchanged.
    - `normalizeVi(s)` changes `Ð` (U+00D0) → `Đ` and NFC-normalizes.
  - Verify: `npx vitest run tests/unit/lyrics/vni.test.ts`, including a word table taken from all 4 PDFs.
  - Files: `src/lib/lyrics/vni.ts`, `tests/unit/lyrics/vni.test.ts`
  - Deps: T1

- [x] **T3: PDF text items + classification** (M)
  - Acceptance:
    - `extractItems(pdfBytes)` → `{str, x, y, size, font, page}[]` (blank items removed).
    - `classifyItems(items)` labels each item as `title` (largest font), `author` (the item near the top right), `chord` (matches the chord regex, small font), `lyric` (the most common font + size) or `other`.
    - On all 4 samples the title and author come out right, after VNI decoding.
  - Verify: `npx vitest run tests/unit/lyrics/extract.test.ts` (synthetic + local fixtures).
  - Files: `src/lib/lyrics/extract.ts`, `src/lib/lyrics/classify.ts`, `src/lib/lyrics/types.ts`, tests
  - Deps: T1, T2

- [x] **T4: Draft the golden lyrics** (S) ⚠️ needs you to check
  - Acceptance:
    - `tests/fixtures/local/golden/song1..4.json` (type `Song`) written from the sheet-music images: title, author, verses 1..n, ĐK, with sections in the order printed.
    - **You have read through and confirmed** all 4 files (or corrected them).
  - Verify: you check them; the JSON matches the `Song` type (a test loads it).
  - Files: `tests/fixtures/local/golden/*.json` (not committed)
  - Deps: T1

- [x] **T5: Rebuild verses and ĐK from positions** (M), the highest-risk task
  - Acceptance:
    - `buildSong(classifiedItems)` → `Song`. Rows are grouped by y. Lines of music are split wherever chord rows / large gaps appear. In the verse part, row k of each line of music = verse k. The ĐK part starts from the `ĐK` token (even mid-row). Rows inside the ĐK are joined in order (1st/2nd endings). The italic echo line inside the ĐK is written in parentheses where it is printed.
    - Syllables are joined with single spaces. Underscores and extension lines `__` are removed.
    - At least **3 of 4** songs match the golden lyrics exactly (whitespace normalized). Any song that doesn't match has its diff recorded in the test as a `todo`.
  - Verify: `npx vitest run tests/unit/lyrics/`
  - Files: `src/lib/lyrics/rows.ts`, `src/lib/lyrics/buildSong.ts`, `src/lib/lyrics/index.ts`, tests
  - Deps: T2, T3, T4

### ✅ Checkpoint A: Extraction
- [x] All tests green; ≥ 3/4 golden match (4/4)
- [x] You have checked the golden lyrics
- [x] Look at the results together before starting the PPTX work

## Phase 3: PPTX pipeline

- [x] **T6: Read deck + detect song sections** (M)
  - Acceptance:
    - `readDeck(bytes)` → `Deck` (JSZip + slides in `presentation.xml` order, each with its path, layout and text by placeholder: title/body).
    - `findSongSections(slides)` follows the SPEC rule (title `NAME –AUTHOR` uppercase + body `1.`/`ĐK`; continues while slides start with a verse number/ĐK).
    - On the sample deck it returns exactly 14–19, 38–41, 57–63, 65–69. Readings, Đáp ca and the prayers aren't picked up.
  - Verify: `npx vitest run tests/unit/pptx/read.test.ts tests/unit/detect/`
  - Files: `src/lib/pptx/readDeck.ts`, `src/lib/pptx/xml.ts`, `src/lib/detect/findSongSections.ts`, tests
  - Deps: T1

- [x] **T7: Clone / remove / insert slides** (M)
  - Acceptance:
    - `cloneSlide(deck, slidePath)` creates `slideN.xml` + its `.rels` (same layout, images/media shared rather than copied, notes slide dropped), and adds an entry to `[Content_Types].xml`.
    - `removeSlides` / `insertSlides` update `presentation.xml` (`sldIdLst`, ids unique ≥ 256) and `presentation.xml.rels`. Orphaned slide parts are deleted.
    - Integrity test: every rel target exists, every part has a content type, and no slide id is duplicated.
  - Verify: `npx vitest run tests/unit/pptx/` (synthetic minimal deck + sample deck)
  - Files: `src/lib/pptx/cloneSlide.ts`, `src/lib/pptx/slideList.ts`, `src/lib/pptx/integrity.ts` (shared by the tests), tests
  - Deps: T6

- [x] **T8: Replace text while keeping the style** (S)
  - Acceptance:
    - `setBodyText(slideXml, text)`: keeps `<a:bodyPr>` and `<a:pPr>`, puts all the text in one run that copies the first run's `<a:rPr>` (removes `err`, sets `lang="vi-VN"`), and keeps `<a:endParaRPr>`.
    - `setTitle(slideXml, title, author)`: two runs that copy the styles of the template's 2 runs (32pt + 20pt), uppercased with `toLocaleUpperCase('vi')`.
    - Style diff test: template vs result, with all `<a:t>` removed and runs merged, gives identical XML.
  - Verify: `npx vitest run tests/unit/pptx/text.test.ts`
  - Files: `src/lib/pptx/text.ts`, tests
  - Deps: T6

- [x] **T9: `replace()` pipeline** (M)
  - Acceptance:
    - `orderSections(song)`: `ĐK,1,ĐK,2,…,ĐK` if the song starts with ĐK, otherwise `1,ĐK,2,ĐK,…`. Labels `1.`, `2.`, `ĐK:`.
    - `splitToFit(text, limit)`: splits at the end of a sentence or line. The limit for each kind (verse 40pt / ĐK 36pt) is calibrated from the longest slide of that kind in the sample deck.
    - `replace(deckBytes, sections, songs)` → `Blob`/`Uint8Array`. Templates are chosen per section (title / first verse / first ĐK slide, with the other kind as fallback). Sections are processed from the end of the deck backwards so slide numbers don't shift.
    - Round-trip on the sample deck: the slide count is as expected, the other slides are byte-identical, the integrity test passes, and the style diff passes for every new slide.
    - `npm run replace:sample` writes `tests/fixtures/local/out/deck-updated.pptx`.
  - Verify: `npx vitest run tests/unit/replace.test.ts`; run the script.
  - Files: `src/lib/layout/order.ts`, `src/lib/layout/split.ts`, `src/lib/replace.ts`, `scripts/replace-sample.ts`, tests
  - Deps: T5, T7, T8

### ✅ Checkpoint B: Output deck
- [x] All tests green
- [ ] **You open `deck-updated.pptx` in PowerPoint**: no repair prompt; font, size, colour and layout are the same as the old deck; the other slides are unchanged
- [ ] Check the result in a Google Slides import

## Phase 4: Vietnamese UI

- [x] **T10: Strings file + deck upload + section list** (M)
  - Acceptance:
    - `src/strings.vi.ts` holds all the UI text. There's no hard-coded text in components.
    - Upload `.pptx` (picker + drag-and-drop). Any other file gets a message in Vietnamese.
    - Shows the detected song list: "Bài 1: TRONG RỪNG SÂU — slide 14–19". You can edit the start/end slide. If nothing is found, an error message asks you to enter the ranges by hand.
  - Verify: component test (Vitest + Testing Library) + check by eye with `npm run dev`.
  - Files: `src/strings.vi.ts`, `src/App.tsx`, `src/components/DeckUpload.tsx`, `src/components/SectionList.tsx`, tests
  - Deps: T6

- [x] **T11: Song slots + lyrics editor** (M)
  - Acceptance:
    - One slot per song. You can drop several PDFs at once and they're sorted by the number at the start of the file name.
    - The editor shows the title, author and each section (verse n / ĐK) as an editable textarea, with buttons to add/remove a section and to mark the ĐK.
    - A PDF with no text shows the message from the spec and an empty editor.
  - Verify: component test + run the 4 samples by hand.
  - Files: `src/components/SongSlot.tsx`, `src/components/LyricsEditor.tsx`, `src/state.ts`, tests
  - Deps: T5, T10

- [x] **T12: Replace button + download + error states** (S)
  - Acceptance:
    - The **Thay thế** button is only enabled when every slot has a song. It shows a loading state while working, then downloads `<tên-gốc>-updated.pptx`.
    - Errors (corrupt file, …) show a message in Vietnamese and the app doesn't crash.
  - Verify: component test + run by hand.
  - Files: `src/components/ReplaceButton.tsx`, `src/lib/download.ts`, tests
  - Deps: T9, T11

> Note (2026-12-04): installing Testing Library/jsdom was blocked, so T10–T12 have no component
> tests. Their logic lives in `src/state.ts` (tested in `tests/unit/state.test.ts`), and the full
> flow was checked in headless Edge over the DevTools protocol (upload deck + 4 PDFs in random
> order → Thay thế → download, no non-GET or external requests, no console errors, 0.5 s).

### ✅ Checkpoint C: Full flow in the browser
- [ ] `npm run dev`: upload deck → 4 PDFs → edit → Thay thế → open the file in PowerPoint and it's correct

## Phase 5: Finishing

- [x] **T13: E2E + performance + README** (M)
  - Acceptance:
    - E2E (headless Edge/Chrome via DevTools protocol, `scripts/e2e.ts`; Playwright could not be installed): the full flow with the local fixtures (skipped if they're missing). It checks the downloaded file and asserts **no request carries a file body** (every request is GET/static).
    - The whole sample run finishes in < 3 s (measured in E2E).
    - README in Vietnamese: how to use it, how to export the PDF from PowerPoint, and how to run it in dev.
  - Verify: `npm run test:e2e`; `npm run build`.
  - Files: `scripts/e2e.ts`, `README.md`
  - Deps: T12

### ✅ Checkpoint: Complete
- [ ] Every Success Criterion in SPEC.md (1–7) is met
- [ ] lint + typecheck + unit + e2e green
- [ ] Ready for review / deploy
