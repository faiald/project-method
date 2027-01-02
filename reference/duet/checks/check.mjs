// فحص صفحة العرض في متصفح حقيقي (Chrome بدون واجهة).
// يفتح الصفحة على 4 عروض، ويطلع: هل في شي يطلع برا الشاشة، والأهداف اللي أقل من 44 على اللمس،
// والقيم المحسوبة فعليًا من المتصفح (getComputedStyle)، والخطوط اللي نزلت، وأي خطأ JavaScript.
//
// التشغيل:
//   npm i puppeteer-core
//   CHROME=/path/to/chrome node check.mjs ../showcase.html ./out
// بدون CHROME يحاول يستخدم @sparticuz/chromium لو كان منزّل.

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import puppeteer from 'puppeteer-core';

const target = process.argv[2] || '../showcase.html';
const outDir = process.argv[3] || './out';
const url = /^https?:|^file:/.test(target) ? target : pathToFileURL(path.resolve(target)).href;
fs.mkdirSync(outDir, { recursive: true });

let executablePath = process.env.CHROME, args = [];
if (!executablePath) {
  const chromium = (await import('@sparticuz/chromium')).default;
  executablePath = await chromium.executablePath();
  args = chromium.args;
}
if (process.env.HTTPS_PROXY) args = [...args, '--proxy-server=' + process.env.HTTPS_PROXY];
const browser = await puppeteer.launch({ executablePath, args, headless: true });

const views = [
  { n: 'iphone390', w: 390, h: 844, touch: true, dpr: 2 },
  { n: 'android360', w: 360, h: 740, touch: true, dpr: 2 },
  { n: 'tablet768', w: 768, h: 1024, touch: true, dpr: 1 },
  { n: 'desk1440', w: 1440, h: 900, touch: false, dpr: 1 },
];

// حالات نصورها على الجوال والكمبيوتر
const states = [
  { n: 'specs', sel: ['#opts-btn', '#specs-btn', '.sheet-head .icon-btn'] },
  { n: 'options', sel: '#opts-btn' },
  { n: 'menu', sel: '#menu-btn', touchOnly: true },
  { n: 'night', q: '?palette=night&accent=clay&type=kufi&radius=none' },
];

let failed = false;
for (const v of views) {
  const p = await browser.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: v.w, height: v.h, isMobile: v.touch, hasTouch: v.touch, deviceScaleFactor: v.dpr });
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
  await p.evaluate(() => document.fonts.ready);

  const r = await p.evaluate((touch) => {
    const w = innerWidth;
    const overflow = [];
    document.querySelectorAll('body *').forEach(el => {
      const b = el.getBoundingClientRect();
      if (!b.width && !b.height) return;
      if (getComputedStyle(el).position === 'fixed' || el.closest('dialog:not([open])')) return;
      if (b.right > w + 0.5 || b.left < -0.5) {
        let a = el.parentElement, clipped = false;
        while (a && a !== document.body) { if (getComputedStyle(a).overflowX !== 'visible') { clipped = true; break; } a = a.parentElement; }
        if (!clipped) overflow.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${Math.round(b.left)}→${Math.round(b.right)}`);
      }
    });
    const min = touch ? 44 : 24; // WCAG 2.5.5 على اللمس، 2.5.8 على الماوس
    const small = [];
    document.querySelectorAll('a,button,input,select,summary').forEach(el => {
      if (el.closest('dialog:not([open])') || el.closest('[hidden]')) return;
      let t = el;
      if (el.tagName === 'INPUT' && (el.type === 'radio' || el.type === 'checkbox')) t = el.closest('label') || el;
      const b = t.getBoundingClientRect();
      if (!b.width || !b.height) return;
      if (b.height < min || b.width < 24) small.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} ${Math.round(b.width)}×${Math.round(b.height)}`);
    });
    const pick = { h1: 'h1', h2: '#shop-title', lead: '.lead', body: '.steps p', btnLg: '.hero .btn-primary', btnSm: '.product .btn', field: '#f-name', chip: '.chip', header: '.site-head > .wrap' };
    const computed = {};
    for (const [k, s] of Object.entries(pick)) {
      const e = document.querySelector(s); if (!e) continue;
      const b = e.getBoundingClientRect(), c = getComputedStyle(e);
      computed[k] = { w: Math.round(b.width), h: Math.round(b.height), fontSize: c.fontSize, lineHeight: c.lineHeight, paddingInline: c.paddingInlineStart, radius: c.borderRadius };
    }
    const fonts = [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family))];
    return { scrollWidth: document.documentElement.scrollWidth, width: w, overflow, small, computed, fonts };
  }, v.touch);

  const ok = r.scrollWidth <= v.w && !r.overflow.length && (!v.touch || !r.small.length) && !errs.length;
  if (!ok) failed = true;
  console.log(`\n== ${v.n} (${v.w}px) ${ok ? 'OK' : 'FAIL'}`);
  console.log(`   scrollWidth ${r.scrollWidth} / ${v.w}`);
  console.log(`   overflow: ${r.overflow.join(' | ') || 'none'}`);
  console.log(`   targets under ${v.touch ? 44 : 24}: ${r.small.join(' | ') || 'none'}`);
  console.log(`   fonts: ${r.fonts.join(', ')}`);
  console.log(`   computed: ${JSON.stringify(r.computed)}`);
  if (errs.length) console.log(`   js errors: ${errs.join(' | ')}`);
  await p.screenshot({ path: `${outDir}/${v.n}.png` });
  await p.close();

  for (const s of states) {
    if (s.touchOnly && !v.touch) continue;
    if (v.n === 'tablet768' || v.n === 'android360') continue;
    const sp = await browser.newPage();
    await sp.setViewport({ width: v.w, height: v.h, isMobile: v.touch, hasTouch: v.touch, deviceScaleFactor: v.dpr });
    await sp.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await sp.goto(url + (s.q || ''), { waitUntil: 'networkidle0', timeout: 45000 });
    await sp.evaluate(() => document.fonts.ready);
    for (const sel of [].concat(s.sel || [])) { await sp.click(sel); await new Promise(res => setTimeout(res, 150)); }
    await new Promise(res => setTimeout(res, 400));
    const sw = await sp.evaluate(() => document.documentElement.scrollWidth);
    if (sw > v.w) failed = true;
    console.log(`   state ${s.n}: scrollWidth ${sw}`);
    await sp.screenshot({ path: `${outDir}/${v.n}-${s.n}.png` });
    await sp.close();
  }
}
await browser.close();
process.exitCode = failed ? 1 : 0;
