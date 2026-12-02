// Hospitality test run: drives Ask, Ask -> Talk to a person, and the Have a problem form in a real browser.
// Usage: node web.js scenarios.json out   (serve the repo first: python3 -m http.server 8765)
// Writes out/N.json (answer, confirmation, errors) + screenshots. Test rows use @example.com emails, so the Desk marks them Test.
const { chromium } = require('playwright');
const fs = require('fs');
const T = JSON.parse(fs.readFileSync(process.argv[2] || 'scenarios.json'));
const OUT = process.argv[3] || 'out';
const only = (process.env.ONLY || '').split(',').filter(Boolean).map(Number);
const BASE = process.env.BASE || 'http://localhost:8765/';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } });
  for (const t of T) {
    if (only.length && !only.includes(t.n)) continue;
    if (!['ask', 'ask_person', 'form'].includes(t.path)) continue;
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const o = { n: t.n, path: t.path, q: t.q, t0: Date.now() };
    const name = 'Test ' + ['Avery', 'Jordan', 'Riley', 'Casey', 'Morgan', 'Quinn', 'Taylor'][t.n % 7];
    try {
      if (t.path === 'form') {
        await p.goto(BASE + 'how-can-we-help/#problem');
        await p.fill('#p-name', name); await p.fill('#p-email', `test${t.n}@example.com`);
        await p.fill('#p-city', t.city); await p.fill('#p-problem', t.q);
        await p.click('#problem-form button[type=submit]');
        await p.waitForSelector('#problem-form-done:not([hidden]), .err-summary:not([hidden])', { timeout: 60000 });
        o.confirm = (await p.locator('#problem-form-done').innerText().catch(() => '')).trim();
        o.err = (await p.locator('#problem-form .err-summary').innerText().catch(() => '')).trim();
        await p.locator('#problem').screenshot({ path: `${OUT}/${t.n}.png` });
      } else {
        await p.goto(BASE + 'ask/');
        await p.fill('#chat-q', t.q); await p.keyboard.press('Enter');
        await p.waitForSelector('.msg-bot .msg-actions', { timeout: 120000 });
        o.secs = Math.round((Date.now() - o.t0) / 1000);
        o.answer = (await p.locator('.msg-bot .answer').innerText()).trim();
        o.sources = await p.locator('.msg-bot .src a, .msg-bot .sources a').allInnerTexts().catch(() => []);
        await p.screenshot({ path: `${OUT}/${t.n}.png`, fullPage: true });
        if (t.path === 'ask_person') {
          await p.click('.act-person');
          await p.fill('#person-form [name=name]', name); await p.fill('#person-form [name=email]', `test${t.n}@example.com`);
          await p.fill('#person-form [name=town]', t.city || 'Providence');
          o.prefilled = await p.inputValue('#person-form [name=problem]');
          await p.click('#person-form button[type=submit]');
          await p.waitForSelector('#person-done:not([hidden])', { timeout: 60000 });
          o.confirm = (await p.locator('#person-done').innerText()).trim();
          await p.locator('#person').screenshot({ path: `${OUT}/${t.n}-confirm.png` });
        }
      }
    } catch (e) { o.error = e.message.split('\n')[0]; }
    o.errs = errs; fs.writeFileSync(`${OUT}/${t.n}.json`, JSON.stringify(o, null, 1));
    console.log(t.n, t.path, o.error || 'ok', (o.confirm || '').match(/GSP-\d+/) ? (o.confirm.match(/GSP-\d+/)[0]) : '');
    await ctx.close();
  }
  await b.close();
})();
