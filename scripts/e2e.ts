/**
 * End-to-end test of the built app in a real browser (headless Edge or Chrome over the DevTools
 * protocol; no extra dependencies). Uses the local sample files, so it is skipped when they or
 * a browser are missing.
 *
 *   npm run test:e2e        (builds, serves dist/ with `vite preview`, runs the flow)
 *   BROWSER_PATH=… npm run test:e2e   to use another Chromium-based browser
 *
 * Checks: wrong file rejected; 4 songs detected; PDFs dropped in random order land in the right
 * slots; Thay thế downloads a valid deck with the 4 new songs; the whole run takes < 3 s; no
 * request uploads anything (only GETs, only to the app itself); no console errors.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findSongSections } from '../src/lib/detect/findSongSections'
import { checkIntegrity } from '../src/lib/pptx/integrity'
import { readDeck } from '../src/lib/pptx/readDeck'

const ROOT = join(import.meta.dirname, '..')
const FIXTURES = join(ROOT, 'tests', 'fixtures', 'local')
const PORT = 4179
const APP = `http://localhost:${PORT}/`
const DEBUG_PORT = 9334
const MAX_RUN_MS = 3000

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter((p): p is string => !!p)

const SONGS = ['Hãy Dọn Đường', 'Thân Lúa Miến', 'Để Chúa Đến', 'Nguồn Cậy Trông']

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const failures: string[] = []
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}`)
  if (!ok) failures.push(what)
}

const browserPath = BROWSERS.find((p) => existsSync(p))
const fixtureFiles = ['deck.pptx', 'song1.pdf', 'song2.pdf', 'song3.pdf', 'song4.pdf']
if (!browserPath || !fixtureFiles.every((f) => existsSync(join(FIXTURES, f)))) {
  console.log(`E2E skipped: ${browserPath ? 'local sample files missing' : 'no Edge/Chrome found (set BROWSER_PATH)'}`)
  process.exit(0)
}

const work = mkdtempSync(join(tmpdir(), 'slide-e2e-'))
const downloads = join(work, 'downloads')
mkdirSync(downloads)
// Real-world names start with the song number; drop them out of order.
const numbered = SONGS.map((_, i) => {
  const file = join(work, `${i + 1} bai ${i + 1}.pdf`)
  copyFileSync(join(FIXTURES, `song${i + 1}.pdf`), file)
  return file
})
const dropOrder = [numbered[2], numbered[0], numbered[3], numbered[1]] as string[]

const children: ChildProcess[] = []
/** Stop the server and browser, wait for them to exit, then delete the temp copies. */
async function cleanup(): Promise<void> {
  await Promise.all(
    children.map(
      (c) =>
        new Promise<void>((resolve) => {
          if (c.exitCode !== null || c.signalCode !== null) return resolve()
          c.once('exit', () => resolve())
          c.kill()
          setTimeout(resolve, 5000)
        }),
    ),
  )
  for (let i = 0; i < 20; i++) {
    try {
      rmSync(work, { recursive: true, force: true })
      return
    } catch {
      await sleep(250) // the browser may still hold its profile for a moment
    }
  }
  console.warn(`  ! could not delete ${work}; please delete it by hand`)
}

async function waitForHttp(url: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      /* not up yet */
    }
    await sleep(150)
  }
  throw new Error(`${url} did not start`)
}

interface CdpMessage {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message: string }
}

try {
  children.push(
    spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
      cwd: ROOT,
      stdio: 'ignore',
    }),
  )
  await waitForHttp(APP)

  children.push(
    spawn(browserPath, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${join(work, 'profile')}`, '--no-first-run', 'about:blank'], {
      stdio: 'ignore',
    }),
  )
  let target: { webSocketDebuggerUrl: string } | undefined
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(150)
    try {
      target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json()) as typeof target
    } catch {
      /* browser not up yet */
    }
  }
  if (!target) throw new Error('Browser did not start')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r, { once: true }))
  let nextId = 0
  const pending = new Map<number, (m: CdpMessage) => void>()
  const events: CdpMessage[] = []
  ws.addEventListener('message', (m) => {
    const msg = JSON.parse(String(m.data)) as CdpMessage
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)?.(msg)
      pending.delete(msg.id)
    } else events.push(msg)
  })
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = ++nextId
      pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result ?? {})))
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async <T>(expression: string): Promise<T> => {
    const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })) as {
      result: { value: T }
    }
    return r.result.value
  }
  const waitFor = async (expression: string, what: string, ms = 20000) => {
    const start = Date.now()
    while (Date.now() - start < ms) {
      if (await evaluate<boolean>(expression)) return
      await sleep(50)
    }
    throw new Error(`Timed out waiting for: ${what}`)
  }
  const setFiles = async (selector: string, files: string[]) => {
    const { root } = (await send('DOM.getDocument', { depth: -1 })) as { root: { nodeId: number } }
    const { nodeId } = (await send('DOM.querySelector', { nodeId: root.nodeId, selector })) as { nodeId: number }
    await send('DOM.setFileInputFiles', { nodeId, files })
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Log.enable')
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  await send('Page.navigate', { url: APP })
  await waitFor(`document.querySelector('h1')?.textContent === 'Thay bài hát trong slide'`, 'app loaded')
  console.log('E2E: full flow with the sample deck and 4 PDFs')

  await setFiles('input[type=file]', [join(FIXTURES, 'song1.pdf')])
  await waitFor(`document.body.innerText.includes('không phải PowerPoint')`, 'wrong file rejected')
  check(true, 'a PDF given as the deck is rejected with a Vietnamese message')

  const started = Date.now()
  await setFiles('input[type=file]', [join(FIXTURES, 'deck.pptx')])
  await waitFor(`document.querySelectorAll('.section-row').length > 0`, 'sections listed')
  const ranges = await evaluate<string[]>(
    `[...document.querySelectorAll('.section-row')].map(r => [...r.querySelectorAll('input')].map(i => i.value).join('-'))`,
  )
  check(ranges.join(',') === '14-19,38-41,57-63,65-69', `songs detected at ${ranges.join(', ')}`)
  check(await evaluate<boolean>(`document.querySelector('button.primary').disabled`), 'Thay thế is disabled before the songs are added')

  await setFiles('input[type=file][multiple]', dropOrder)
  await waitFor(`document.querySelectorAll('.editor').length === 4 && !document.body.innerText.includes('Đang đọc')`, 'four editors', 30000)
  const titles = await evaluate<string[]>(`[...document.querySelectorAll('.slot .editor-head label:first-child input')].map(i => i.value)`)
  check(titles.join('|') === SONGS.join('|'), `PDFs dropped out of order land in slots 1–4 (${titles.join(', ')})`)

  await evaluate(`document.querySelector('button.primary').click()`)
  await waitFor(`document.body.innerText.includes('Xong!') || document.body.innerText.includes('Không thay được')`, 'replace finished', 30000)
  let file: string | undefined
  for (let i = 0; i < 100 && !file; i++) {
    file = readdirSync(downloads).find((f) => f.endsWith('.pptx'))
    if (!file) await sleep(50)
  }
  const elapsed = Date.now() - started
  check(file === 'deck-updated.pptx', `downloaded ${file ?? 'nothing'}`)
  check(elapsed < MAX_RUN_MS, `deck upload → download took ${elapsed} ms (< ${MAX_RUN_MS} ms)`)

  if (file) {
    const out = await readDeck(new Uint8Array(readFileSync(join(downloads, file))))
    const found = findSongSections(out.slides)
    check(
      found.map((s) => s.title).join('|') === SONGS.map((s) => s.toLocaleUpperCase('vi')).join('|'),
      'the downloaded deck holds the 4 new songs in order',
    )
    check((await checkIntegrity(out.zip)).length === 0, 'the downloaded deck passes the package integrity check')
  }

  const requests = events
    .filter((e) => e.method === 'Network.requestWillBeSent')
    .map((e) => (e.params as { request: { method: string; url: string } }).request)
  const uploads = requests.filter((r) => r.method !== 'GET')
  const external = requests.filter((r) => !r.url.startsWith(APP) && !/^(data|blob):/.test(r.url))
  check(uploads.length === 0, `no request sends data (${uploads.map((r) => r.method + ' ' + r.url).join(', ') || 'only GETs'})`)
  check(external.length === 0, `nothing is loaded from other sites${external.length ? ': ' + external.map((r) => r.url).join(', ') : ''}`)
  const errors = events.filter(
    (e) =>
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Runtime.consoleAPICalled' && (e.params as { type: string }).type === 'error') ||
      (e.method === 'Log.entryAdded' && (e.params as { entry: { level: string } }).entry.level === 'error'),
  )
  check(errors.length === 0, `no console errors${errors.length ? ': ' + JSON.stringify(errors[0]?.params).slice(0, 200) : ''}`)
  ws.close()
} catch (e) {
  failures.push(e instanceof Error ? e.message : String(e))
  console.error(`  ✗ ${failures.at(-1)}`)
} finally {
  await cleanup()
}

console.log(failures.length === 0 ? 'E2E passed' : `E2E failed: ${failures.length} problem(s)`)
process.exit(failures.length === 0 ? 0 : 1)
