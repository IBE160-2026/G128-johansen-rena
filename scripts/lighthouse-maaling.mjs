// Lighthouse-måling av én side i demomodus mot produksjonsbygget (Story 7.2, NFR7).
// Måler i samme fane (brukerflyt), slik at rollen i sessionStorage følger med: Lighthouse åpner ellers en ny fane
// uten rollen, og måler velkomstsiden. Kald cache: ny Chrome-profil og nettverkscachen tømmes rett før målingen.
//
// Bruk (fra rotmappen, i et eget skall):
//   npm run build && npx vite preview --port 5188 &
//   npm install --no-save lighthouse puppeteer-core        # ikke avhengigheter i prosjektet
//   node scripts/lighthouse-maaling.mjs http://localhost:5188 /t/provetur deltaker ut/idag-1.json
//   node scripts/lighthouse-maaling.mjs http://localhost:5188 /t/provetur/kart deltaker ut/kart.json accessibility
// Argumenter: adresse, side, rolle (deltaker | arrangor | ingen), utfil, kategorier (standard: alle tre).
// Krever Google Chrome (sett CHROME_PATH hvis den ikke ligger på macOS-stedet).
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import puppeteer from 'puppeteer-core'
import { startFlow } from 'lighthouse'

const [base, path, role, outFile, categories = 'performance,accessibility,best-practices'] = process.argv.slice(2)
const profile = mkdtempSync(join(tmpdir(), 'lh-'))
const chrome = spawn(process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let port
for (let i = 0; i < 100 && !port; i++) { await sleep(100); if (existsSync(join(profile, 'DevToolsActivePort'))) port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0] }
const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null })
try {
  const [page] = await browser.pages()
  await page.goto(`${base}/`, { waitUntil: 'networkidle0' })
  if (role === 'deltaker') await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('tripbuilder-demo-v2')); sessionStorage.setItem('tripbuilder-user-v2', d.members.find((m) => m.role === 'participant').user_id) })
  if (role === 'arrangor') await page.evaluate(() => sessionStorage.setItem('tripbuilder-user-v2', 'demo-admin'))
  const cdp = await page.createCDPSession(); await cdp.send('Network.clearBrowserCache'); await cdp.detach()
  const settings = { onlyCategories: categories.split(','), disableStorageReset: true, formFactor: 'mobile', screenEmulation: { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false } }
  const flow = await startFlow(page, { config: { extends: 'lighthouse:default', settings } })
  await flow.navigate(`${base}${path}`)
  const result = await flow.createFlowResult()
  const l = result.steps[0].lhr
  const text = (await page.evaluate(() => document.body.innerText.slice(0, 80))).replace(/\n/g, ' ')
  const lcpNode = l.audits['lcp-breakdown-insight']?.details?.items?.find((i) => i.type === 'node')?.selector
  mkdirSync(dirname(outFile), { recursive: true })
  writeFileSync(outFile, JSON.stringify(l))
  console.log(JSON.stringify({ sti: path, rolle: role, side: new URL(l.finalDisplayedUrl).pathname, lcp_ms: l.audits['largest-contentful-paint'] ? Math.round(l.audits['largest-contentful-paint'].numericValue) : null, ytelse: l.categories.performance?.score, tilgjengelighet: l.categories.accessibility?.score, lcpElement: lcpNode, tekst: text.slice(0, 50) }))
} finally { await browser.disconnect(); chrome.kill() }
