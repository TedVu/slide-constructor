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
