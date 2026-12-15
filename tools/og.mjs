// og.png: the page's own ?og view (1200 x 630), screenshotted by headless Chrome.
// usage: node tools/og.mjs [port]   (writes og.png in the repo root)
import { writeFileSync } from 'fs';
import { launch, serve } from './cdp.mjs';
const root = new URL('..', import.meta.url).pathname, srv = await serve(root, +(process.argv[2] || 8853)), page = await launch();
try {
  await page.size(1200, 630); await page.go(srv.url + '?og');
  await page.until('window.rockdice && window.rockdice.og');
  await new Promise(r => setTimeout(r, 300));
  writeFileSync(root + 'og.png', await page.shot());
  console.log('og.png written', page.logs.length ? page.logs : '');
} finally { await page.close(); srv.stop(); }
