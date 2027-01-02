const {chromium,devices}=require('playwright');const path=require('node:path');const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
const root=__dirname;const desk=await b.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});const source='file://'+root+'/showcase.html';
const ready=async(p)=>{await p.goto(source);await p.evaluate(async()=>{await document.fonts.ready;document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager');await Promise.all([...document.querySelectorAll('img')].filter(x=>x.src).map(i=>i.decode().catch(()=>{})));});await p.emulateMedia({reducedMotion:'reduce'});};
const snap=async(p,name,selector)=>{await p.evaluate(sel=>{if(sel)document.querySelector(sel).scrollIntoView({block:'start',behavior:'instant'});else scrollTo(0,0)},selector);await p.screenshot({path:path.join(root,'preview',name+'.jpg'),type:'jpeg',quality:79,animations:'disabled'});};
const full=async(p,name,selector)=>{await p.locator(selector).screenshot({path:path.join(root,'preview',name+'.jpg'),type:'jpeg',quality:79,animations:'disabled'});};
await ready(desk);await snap(desk,'desktop');await full(desk,'travel','#travel');await full(desk,'shop','#shop');await full(desk,'dashboard','#dashboard');
await desk.locator('#lens-toggle').click();await desk.waitForFunction(()=>document.querySelectorAll('.lens-marker').length>=12);await snap(desk,'lens-desktop');await desk.close();
const phone=await b.newContext({...devices['iPhone 13'],defaultBrowserType:'chromium',viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});const mobile=await phone.newPage();await ready(mobile);await snap(mobile,'mobile');await full(mobile,'mobile-travel','#travel');await full(mobile,'mobile-shop','#shop');await full(mobile,'mobile-dashboard','#dashboard');
await mobile.locator('[data-product="1"]').tap();await mobile.locator('#product-image').evaluate(async x=>x.decode());await full(mobile,'mobile-shop-alt','#shop');await mobile.locator('[data-product="0"]').tap();await mobile.locator('#lens-toggle').tap();await mobile.waitForFunction(()=>document.querySelectorAll('.lens-marker').length>=12);await snap(mobile,'lens-mobile');await full(mobile,'lens-mobile-travel','#travel');
await mobile.locator('#lens-toggle').tap();await mobile.emulateMedia({reducedMotion:'no-preference'});
const motion=await mobile.locator('#travel-image').evaluate(el=>{document.querySelector('[data-dest="1"]').click();return el.getAnimations().map(a=>a.effect.getTiming().duration)});
assert(motion.includes(360));await mobile.emulateMedia({reducedMotion:'reduce'});await mobile.waitForTimeout(400);const reduced=await mobile.locator('#travel-image').evaluate(el=>{document.querySelector('[data-dest="2"]').click();return el.getAnimations().length});assert.equal(reduced,0);
console.log(JSON.stringify({imageChangeAnimationMs:motion,reducedMotionAnimationCount:reduced,previewFiles:12}));await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
