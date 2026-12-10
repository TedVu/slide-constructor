/**
 * Reduce slide XML to its formatting: text, `lang`, `err` and creation ids removed, and runs
 * with identical properties merged. Two slides with the same skeleton look the same apart from
 * their words.
 */
export function styleSkeleton(xml: string): string {
  let s = xml
    .replace(/\r\n/g, '\n')
    .replace(/<a:t>[^<]*<\/a:t>/g, '')
    .replace(/<a:t\/>/g, '')
    .replace(/ (lang|err|altLang)="[^"]*"/g, '')
    .replace(/(<p14:creationId [^>]*val=")\d+"/g, '$1"')
  // Merge consecutive runs with the same properties (text already removed).
  const run = /(<a:r>(?:<a:rPr[^>]*\/>|<a:rPr[^>]*>(?:(?!<\/a:rPr>).)*<\/a:rPr>)?<\/a:r>)\1+/g
  let prev
  do {
    prev = s
    s = s.replace(run, '$1')
  } while (s !== prev)
  return s
}

const mergeRuns = (xml: string): string => styleSkeleton(xml)

/**
 * styleSkeleton without the formatting the app deliberately changes on song slides (final deck,
 * 2026-12-06): centred alignment, the red label run, `<a:br>` line breaks and empty paragraphs.
 * An old slide and its replacement must have the same lyric skeleton.
 */
export function lyricSkeleton(xml: string): string {
  const s = styleSkeleton(xml)
    .replace(/<a:pPr algn="ctr"\/>/g, '')
    .replace(/ algn="ctr"/g, '')
    .replace(/<a:r><a:rPr[^>]*><a:solidFill><a:srgbClr val="FF0000"\/><\/a:solidFill><\/a:rPr><\/a:r>/g, '')
    .replace(/<a:br>(?:(?!<\/a:br>).)*<\/a:br>|<a:br\/>/g, '')
    .replace(
      /<a:p>(?:<a:pPr(?:[^>]*\/>|[^>]*>(?:(?!<\/a:pPr>).)*<\/a:pPr>))?(?:<a:endParaRPr(?:[^>]*\/>|[^>]*>(?:(?!<\/a:endParaRPr>).)*<\/a:endParaRPr>))?<\/a:p>|<a:p\/>/g,
      '',
    )
  return mergeRuns(s)
}
