import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom'

export type { Document, Element }

export const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  rels: 'http://schemas.openxmlformats.org/package/2006/relationships',
  ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
} as const

export function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'text/xml')
}

export function serializeXml(doc: Document): string {
  return new XMLSerializer().serializeToString(doc)
}

/** Direct child elements of `el` with the given namespace and local name. */
export function children(el: Element, ns: string, local: string): Element[] {
  const out: Element[] = []
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1) {
      const child = n as Element
      if (child.namespaceURI === ns && child.localName === local) out.push(child)
    }
  }
  return out
}

export function child(el: Element, ns: string, local: string): Element | undefined {
  return children(el, ns, local)[0]
}

/** All descendant elements of `el` with the given namespace and local name, in document order. */
export function descendants(el: Element | Document, ns: string, local: string): Element[] {
  return Array.from(el.getElementsByTagNameNS(ns, local))
}

/** Follow a path of child names, e.g. `path(sp, ['p:nvSpPr', 'p:nvPr', 'p:ph'])`. */
export function path(el: Element, steps: string[]): Element | undefined {
  let current: Element | undefined = el
  for (const step of steps) {
    if (!current) return undefined
    const [prefix = '', local = ''] = step.split(':')
    current = child(current, NS[prefix as keyof typeof NS], local)
  }
  return current
}
