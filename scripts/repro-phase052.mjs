import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const require = createRequire('/opt/hatch/skills/spaces/ts-runtime/dist/');
const { chromium } = require('playwright-core');
const root = process.env.REPRO_ROOT || new URL('..', import.meta.url).pathname;
mkdirSync(root + 'screenshots', { recursive: true });
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const args = ['--no-sandbox'];
if (existsSync(policyPath)) args.push(`--hatch-webgl-allowed-domains-file=${policyPath}`,
  `--hatch-webgl-allowed-domains-sha256=${createHash('sha256').update(readFileSync(policyPath)).digest('hex')}`);
const browser = await chromium.launch({ headless: true,
  executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', chromiumSandbox: true,
  args: [...args, `--hatch-sandbox-read=${root}`] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', e => console.log('PAGEERROR', String(e)));
await page.route(/googletagmanager|google-analytics/, r => r.abort());
await page.goto(`file://${root}index.html?debug=1&fx=skip`);
await page.waitForSelector('[data-testid="debug-enemy"]');
await page.locator('[data-testid="debug-start-battle"]').click();
await page.waitForTimeout(600);
// mulligan confirm if present
const mc = page.locator('[data-testid="mulligan-confirm"]');
if (await mc.count()) { await mc.click(); await page.waitForTimeout(600); }
if (process.env.REPRO_SCENARIO) {
  const t = page.locator('[data-testid="debug-drawer-toggle"]');
  const drawer = page.locator('[data-testid="debug-drawer"]');
  const isOpen = async () => await drawer.count() && await drawer.evaluate(d => d.open);
  if (await t.count() && !(await isOpen())) await t.click();
  await page.waitForTimeout(200);
  await page.locator(`[data-testid="debug-scenario-${process.env.REPRO_SCENARIO}"]`).click();
  await page.waitForTimeout(400);
  if (await t.count() && await isOpen()) await t.click();
  await page.waitForTimeout(200);
}
await page.screenshot({ path: join(new URL('..', import.meta.url).pathname, 'screenshots', process.env.REPRO_SHOT || 'phase052-before-1600x900.png') });
const report = await page.evaluate(() => {
  const sel = s => document.querySelector(s);
  const box = e => e ? (() => { const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      bottom: Math.round(r.bottom), right: Math.round(r.right), text: (e.textContent||'').trim().slice(0,120) }; })() : null;
  const items = {
    leaderStandee: box(sel('.leader-standee.side-0')),
    leaderFigure: box(sel('[data-testid="ally-leader"]')),
    leaderPlate: box(sel('.leader-standee.side-0 .leader-plate')),
    hpGauge: box(sel('[data-testid="ally-hp-gauge"]')),
    skill: box(sel('[data-testid="leader-skill"]')),
    leftInfo: box(sel('.battle-left-info')),
    mana: box(sel('[data-testid="mana-crystals"]')),
    condition: box(sel('[data-testid="battle-condition-status"]')),
    bottom: box(sel('.battle-bottom')),
    hand: box(sel('[data-testid="fan-hand"]')),
    ops: box(sel('.battle-ops')),
    detail: box(sel('[data-testid="card-detail"]')),
  };
  const overlap = (a,b) => a && b && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
  const pairs = [['leaderPlate','leftInfo'],['skill','leftInfo'],['skill','mana'],['skill','condition'],
    ['hpGauge','leftInfo'],['leaderPlate','hand'],['leftInfo','hand'],['skill','hand'],['detail','leaderPlate']];
  items.overlaps = pairs.filter(([a,b]) => overlap(items[a], items[b])).map(p => p.join(' x '));
  items.battle = window.__game?.getBattle?.();
  items.leaderSkillText = sel('[data-testid="leader-skill"]')?.title;
  items.scroll = { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
    iw: innerWidth, ih: innerHeight };
  return items;
});
console.log(JSON.stringify(report, null, 1));
await browser.close();
