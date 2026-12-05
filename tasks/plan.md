# Implementation Plan: Slide Constructor — V1

Source spec: [SPEC.md](../SPEC.md) (approved 2026-12-03)

## Overview

This is a static web app (Vite + React + TS) that runs entirely in the browser. You upload the
weekly Mass `.pptx` and one sheet-music PDF per song. The app pulls the Vietnamese lyrics out of
each PDF and rebuilds every song section by **copying the deck's own slides and changing only
the text**. You download the updated `.pptx`. The UI is in Vietnamese.

## Architecture Decisions

- **Riskiest work first.** Two things could sink the project: (1) rebuilding lyrics from
  stacked-verse sheet music in VNI encoding, and (2) editing the OOXML so PowerPoint opens the
  file with no repair prompt and the style is unchanged. Both are built and proven with tests on
  the real sample files **before any UI is written**. The UI is thin: it only calls `lib/`.
- **`lib/` is pure TypeScript with no React.** Every step can be tested in Vitest under Node
  (pdfjs through its legacy build, and an XML parser that works in Node, see Risks). A small
  dev script, `npm run replace:sample`, runs the whole pipeline on the sample files and writes a
  `.pptx` you can open in PowerPoint and check by eye at Checkpoint B.
- **Style comes from cloning, never from generating.** New slides are deep copies of a template
  slide (title, verse or ĐK) from the same song section. Only `<a:t>` text and the run structure
  change. A test diffs the XML of each new slide against its template with the text removed.
- **Sample files stay local.** The real deck and PDFs live in `tests/fixtures/local/`, which is
  gitignored. Tests that use them are skipped when the files aren't there. The committed tests
  use synthetic fixtures built in code.
- **Golden lyrics are the measure.** Before writing the extraction code, I draft the correct
  lyrics for the 4 songs (`golden/*.json`) by reading the sheet music, and **you check them**.
  The extraction code is measured against them.

## Dependency Graph

```
T1 scaffold
 ├── T2 VNI decoder ──┐
 ├── T3 PDF items ────┼── T5 lyric reconstruction ──┐
 ├── T4 golden lyrics ┘   (you check T4)            │
 ├── T6 deck read + section detection ──┐           │
 └── T7 slide clone/remove/insert ──────┼── T8 style-preserving text ──┐
                                        │                              │
                                        └──────── T9 replace pipeline ←┘ (+ T5)
                                                       │
                             T10 UI deck+sections ─ T11 UI songs+editor ─ T12 UI replace/download
                                                       │
                                                  T13 E2E + finishing
```

T2–T4 and T6–T7 don't depend on each other and could be built in parallel. In this session
they'll be done in the order listed.

## Task List

Details for each task (acceptance criteria, verification, files) are in [todo.md](todo.md).

### Phase 1: Foundation
- [x] T1: Scaffold project, tooling, local fixtures

### Phase 2: Lyrics extraction (risk 1)
- [x] T2: VNI → Unicode decoder
- [x] T3: PDF text items + classification (title / author / chord / lyric)
- [x] T4: Draft the golden lyrics for the 4 songs → **you check them**
- [x] T5: Rebuild verses / ĐK from positions

### Checkpoint A: extraction
- [x] At least 3 of 4 songs match the golden lyrics; all tests pass; you have checked the golden files

### Phase 3: PPTX pipeline (risk 2)
- [x] T6: Read deck + detect song sections
- [x] T7: Clone / remove / insert slides (package integrity)
- [x] T8: Replace text while keeping the style
- [x] T9: `replace()` pipeline: ĐK order, split-to-fit, `npm run replace:sample`

### Checkpoint B: output deck
- [x] Round-trip test + style XML diff test pass
- [ ] **You open the output `.pptx` in PowerPoint** (decisions on split slides, verse order, author punctuation: done 2026-12-04): no repair prompt, and the style matches the old deck

### Phase 4: Vietnamese UI
- [x] T10: Strings file + deck upload + section list
- [x] T11: Song slots (multi-file drop) + lyrics editor
- [x] T12: Replace button + download + error states

### Checkpoint C: full flow in the browser
- [ ] `npm run dev`: the complete flow with the sample files works

### Phase 5: Finishing
- [x] T13: E2E in headless Edge (incl. no network uploads) + performance < 3 s + README

### Checkpoint: Complete
- [ ] Every Success Criterion in SPEC.md is met; lint, typecheck and tests are green

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Rebuilding the lyrics is wrong on irregular songs (ĐK mid-row, 1st/2nd-ending rows, harmony line) | High | Golden tests on all 4 samples; the editor is a required step; the target is 3/4 with no edits, not 4/4 |
| VNI decoding misses a combination | Med | Mapping table taken from the samples; test asserts no leftover VNI characters remain |
| PowerPoint shows a repair prompt after cloning slides (rels, `[Content_Types].xml`, slide ids, notes slides) | High | T7 has a package integrity test (every rel target exists, ids are unique, content types are complete); manual open in PowerPoint at Checkpoint B |
| "Does it fit on the slide?" can't be measured exactly in the browser | Med | Conservative character/line limit calibrated against the longest existing slides in the sample deck; err towards splitting early, never shrink the font |
| `DOMParser` doesn't exist under Node, so `lib/pptx` can't be tested | Med | Use `@xmldom/xmldom` in both the browser and Node (pure JS, follows the DOM API). This is the one dependency beyond the spec's stack table, so it needs your OK in T1 |
| Real PDFs from other weeks differ from the samples | Med | Use relative signals (most common font = lyrics, largest font = title), not hard-coded font names; anything that slips through gets fixed in the editor |

## Open Questions

- Adding `@xmldom/xmldom` (see Risks), which is not in the spec's stack table. I propose adding it in T1.
