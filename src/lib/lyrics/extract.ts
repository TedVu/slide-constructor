import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import type { PdfItem } from './types'
import { decodeVni, looksLikeVni, normalizeVi } from './vni'

/** Gap in points between pages, so items from different pages never share a row. */
const PAGE_OFFSET = 10_000

/**
 * Read every non-blank text item from a PDF, with its position, size and font.
 * VNI-encoded documents are decoded to Unicode; all text is NFC-normalized.
 */
export async function extractItems(data: Uint8Array): Promise<PdfItem[]> {
  // pdf.js takes ownership of the buffer, so give it a copy.
  // verbosity 0: we only read text, so missing standard-font data warnings are irrelevant.
  const task = getDocument({ data: data.slice(), verbosity: 0 })
  const doc = await task.promise
  const raw: PdfItem[] = []
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      for (const it of content.items) {
        if (!('str' in it)) continue
        const t = it as TextItem
        if (t.str.trim() === '') continue
        const [a, b, c, d, e, f] = t.transform as number[]
        raw.push({
          str: t.str,
          x: e ?? 0,
          y: (f ?? 0) - (p - 1) * PAGE_OFFSET,
          width: t.width,
          // d is the vertical scale; skew (c) for synthetic italics must not change the size.
          size: Math.round(Math.abs(d ?? 0) || Math.hypot(a ?? 0, b ?? 0)),
          font: t.fontName,
          italic: Math.abs(c ?? 0) > 0.01, // skewed text = synthetic italic
          page: p,
        })
      }
    }
  } finally {
    await task.destroy()
  }

  const isVni = looksLikeVni(raw.map((i) => i.str).join(' '))
  return raw.map((i) => ({ ...i, str: normalizeVi(isVni ? decodeVni(i.str) : i.str) }))
}
