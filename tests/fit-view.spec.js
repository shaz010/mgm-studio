const { test, expect } = require('@playwright/test');

test.setTimeout(180000);

const LONG = 'Balayage with a very long service name that used to slide the sheet sideways on an iPhone';

function appSeed() {
  var LONG = 'Balayage with a very long service name that used to slide the sheet sideways on an iPhone';
  localStorage.setItem('ap_prefs', JSON.stringify({ svcMode: 'hair', splitPct: 100 }));
  localStorage.setItem('cp_unlocked', '1');
  localStorage.setItem('cp_prefs', JSON.stringify({
    trade: 'hair', tourDone: true, name: 'Shahbaz', salon: 'The Salon', rate: 100,
    bookLink: 'https://getcommissionpro.com/book.html'
  }));
  localStorage.setItem('ap_appts', JSON.stringify([
    { id: 'june', name: 'Alexandra Moretti', service: LONG, date: '2026-11-03', time: '10:00', price: 200, tip: 12, status: 'done', splitPct: 100, splitFrozen: true },
    { id: 'dana', name: 'Dana', service: 'Cut', date: '2026-12-02', time: '09:00', price: 10, tip: 0, status: 'done', splitPct: 100, splitFrozen: true }
  ]));
  localStorage.setItem('cp_payments', JSON.stringify([
    { id: 'dec', amountCents: 21200, date: '2026-12-04', method: 'check', note: 'November', createdAt: 2, voided: false }
  ]));
}

function apptSeed() {
  var LONG = 'Balayage with a very long service name that used to slide the sheet sideways on an iPhone';
  localStorage.setItem('cp_unlocked', '1');
  localStorage.setItem('ap_prefs', JSON.stringify({ svcMode: 'hair', splitPct: 100, tourDone: true }));
  localStorage.setItem('cp_prefs', JSON.stringify({ trade: 'hair', tourDone: true, name: 'Shahbaz', salon: 'The Salon', rate: 100 }));
  localStorage.setItem('ap_clients', JSON.stringify([
    { id: 'c1', name: 'Alexandra Moretti', phone: '555-0100', email: '' }
  ]));
  localStorage.setItem('ap_appts', JSON.stringify([
    { id: 'june', name: 'Alexandra Moretti', service: LONG, date: '2026-11-03', time: '10:00', dur: 60, price: 200, tip: 12, status: 'done', phone: '555-0100' }
  ]));
}

const APP_VIEWS = [
  ['invoice', '#exportModal', "openExport('2026-11')"],
  ['monthly statement', '#statementModal', "openStatement('2026-11')"],
  ['price book', '#priceModal', 'openPrices()'],
  ['client cards', '#clientsModal', 'openClients()'],
  ['client form', '#clientFormModal', 'newClient()'],
  ['booking QR', '#qrOverlay', "openQR();var i=document.querySelector('#qrBox img');if(i){i.style.width='900px';i.style.height='900px';}"],
  ['insights', '#inOv', 'openInsights()'],
  ['client search', '#esOv', 'openEarnSearch()'],
  ['message', '#msgOv', "openMsg('Alexandra Moretti','555-0100','winback')"],
  ['erase confirm', '#eraseModal', 'resetApp()'],
  ['confirm', '#cpConfirm', "askConfirm('Keep this long payment note on the screen?',function(){})"],
  ['paywall', '#payGate', 'payShow(false)'],
  ['settings and tax year', '#settingsPanel', "openSettings();var d=document.querySelector('.ty-details');if(d)d.open=true;if(typeof buildTaxYear==='function')buildTaxYear();"],
  ['trade picker', '#tradeScreen', 'openTradePicker()'],
  ['tour', '#tourScreen', 'openTour()'],
  ['feedback', '#fbScreen', 'openFeedback()']
];

const APPT_VIEWS = [
  ['visit sheet', '#apptModal', "openSheet('june')"],
  ['add visit', 'document', 'openAdd()'],
  ['client sheet', '#clientModal', 'openClientSheet()'],
  ['client bookings', '#clientBookingsModal', "openClientBookings('c1')"],
  ['inventory item', '#stockModal', 'openStockSheet()'],
  ['settings', '#settingsModal', 'openSettings()'],
  ['diagnostics', '#debugModal', 'openDebug()'],
  ['price approval', '#approvePriceModal', "openApprovePrice({_id:'fit-req',name:'Alexandra Moretti',phone:'555-0100',service:" + JSON.stringify(LONG) + ",date:'2026-11-03',time:'10:00',price:200})"],
  ['confirm', '#confirmModal', "askConfirm('Erase this long note?',function(){})"],
  ['erase', '#eraseModal', 'openEraseModal()'],
  ['reorder', '#reorderModal', 'openReorder()'],
  ['trades', '#tradesModal', 'openTrades()'],
  ['booking requests', '#requestsModal', 'openRequests()'],
  ['price book', '#priceModal', 'openPrices()'],
  ['booking confirmation', '#bookConfirmModal', "_confirmShown={};showBookingConfirm({_id:'fit-'+Date.now(),name:'Ronak',phone:'555',service:" + JSON.stringify(LONG) + ",date:'2026-12-02',time:'15:00'})"],
  ['insights', '#insightsModal', 'openInsights()'],
  ['booking QR', '#apptQrOverlay', "openBookingQR();var i=document.querySelector('#apptQrBox img');if(i){i.style.width='900px';i.style.height='900px';}"],
  ['search', '#srchOv', 'openSearch()'],
  ['colour wheel', 'document', "showView('colour')"],
  ['section help', '#sectionHelpSheet', "showSectionHelp('Colour'," + JSON.stringify(LONG) + ")"],
  ['tutorial picker', '#tourPickerSheet', "document.getElementById('tourPickerSheet').classList.add('show')"],
  ['tutorial index', '#tourIndexSheet', 'openTourIndex()'],
  ['tutorial done', '#tourLevelDoneSheet', "document.getElementById('tldTitle').textContent='Level done';document.getElementById('tourLevelDoneSheet').classList.add('show')"]
];

async function closeOpen(page) {
  await page.evaluate(function () {
    document.querySelectorAll('.modal-overlay.open, #qrOverlay.open, #inOv.open, .srch-ov.open, .msg-ov.open, .erase-modal.open, #cpConfirm.open, #authOv.open, .modal.show').forEach(function (el) {
      el.classList.remove('open');
      el.classList.remove('show');
    });
    ['tradeScreen', 'tourScreen', 'fbScreen', 'settingsPanel', 'apptQrOverlay'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    if (typeof payClose === 'function') payClose();
    document.body.classList.remove('modal-open');
    document.body.classList.remove('settings-open');
    var doc = document.scrollingElement;
    if (doc) { doc.scrollLeft = 0; doc.scrollTop = 0; }
  });
}

async function assertFits(page, selector, label) {
  const open = await page.evaluate(function (sel) {
    var el = sel === 'document' ? document.body : document.querySelector(sel);
    if (!el) return { ok: false, why: 'missing' };
    var cs = getComputedStyle(el);
    return {
      ok: cs.display !== 'none' && cs.visibility !== 'hidden',
      display: cs.display,
      className: el.className,
      alert: window.__fitAlert || '',
      err: window.__fitErr || '',
      jobs: (typeof data !== 'undefined' && data && data.length) || 0
    };
  }, selector);
  expect(open.ok, label + ' is open ' + JSON.stringify(open)).toBe(true);
  const box = await page.evaluate(function (sel) {
    var doc = document.scrollingElement || document.documentElement;
    var scroller = sel === 'document' ? doc : document.querySelector(sel);
    var inners = [];
    if (scroller && sel !== 'document') {
      scroller.querySelectorAll('.sheet, .modal, .invoice-preview, .in-body, .settings-sheet, .msg-box, .srch-box, .erase-card, .pg-card, .tour-card, .ty-body, #qrBox, #apptQrBox, #taxYearOut').forEach(function (n) { inners.push(n); });
    }
    var nodes = [scroller].concat(inners).filter(Boolean);
    var close = scroller && scroller.querySelector('.modal-close, .in-x, .srch-x, .sheet-x, .settings-close, .tour-skip, .auth-x, .msg-x, .pg-close, .erase-cancel');
    var r = close ? close.getBoundingClientRect() : null;
    return {
      sizes: nodes.map(function (n) { return { sw: n.scrollWidth, cw: n.clientWidth, id: n.id || n.className }; }),
      docW: doc.scrollWidth,
      docC: doc.clientWidth,
      close: r && r.width ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null,
      vw: window.innerWidth,
      vh: window.innerHeight
    };
  }, selector);
  expect(box.docW, label + ' page').toBeLessThanOrEqual(box.docC + 2);
  box.sizes.forEach(function (s) {
    expect(s.sw, label + ' ' + s.id).toBeLessThanOrEqual(s.cw + 2);
  });
  if (box.close) {
    expect(box.close.left, label + ' close').toBeGreaterThanOrEqual(-2);
    expect(box.close.right, label + ' close').toBeLessThanOrEqual(box.vw + 2);
    expect(box.close.bottom, label + ' close').toBeGreaterThan(0);
    expect(box.close.top, label + ' close').toBeLessThan(box.vh);
  }
  const vp = page.viewportSize();
  const y = Math.max(80, Math.round((vp.height || 800) * 0.42));
  const x0 = Math.max(80, Math.round((vp.width || 390) * 0.62));
  const x1 = Math.max(48, Math.round((vp.width || 390) * 0.36));
  await page.mouse.move(x0, y);
  await page.mouse.down();
  await page.mouse.move(x1, y, { steps: 10 });
  await page.mouse.up();
  const after = await page.evaluate(function (sel) {
    var doc = document.scrollingElement || document.documentElement;
    var scroller = sel === 'document' ? doc : (document.querySelector(sel) || doc);
    return {
      x: scroller.scrollLeft || 0,
      docX: doc.scrollLeft || 0,
      sw: scroller.scrollWidth,
      cw: scroller.clientWidth,
      docW: doc.scrollWidth,
      docC: doc.clientWidth
    };
  }, selector);
  expect(after.sw, label + ' after swipe').toBeLessThanOrEqual(after.cw + 2);
  expect(after.docW, label + ' page after swipe').toBeLessThanOrEqual(after.docC + 2);
  expect(Math.abs(after.x), label + ' scrollLeft').toBeLessThan(2);
  expect(Math.abs(after.docX), label + ' page scrollLeft').toBeLessThan(2);
}

async function runViews(page, views, shot) {
  for (const orient of [{ w: 390, h: 844, name: 'portrait' }, { w: 844, h: 390, name: 'landscape' }]) {
    await page.setViewportSize({ width: orient.w, height: orient.h });
    for (const view of views) {
      await closeOpen(page);
      await page.evaluate(function (code) {
        window.__fitAlert = '';
        window.__fitErr = '';
        window.alert = function (m) { window.__fitAlert = String(m); };
        try { eval(code); } catch (e) { window.__fitErr = (e && e.message ? e.message : String(e)); }
      }, view[2]);
      await page.waitForTimeout(40);
      await assertFits(page, view[1], view[0] + ' ' + orient.name);
      if (shot && view[0] === shot.name && orient.name === 'portrait') {
        await page.screenshot({ path: shot.path });
      }
    }
  }
}

test('every viewer stays inside the phone in portrait and landscape', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    baseURL: 'http://127.0.0.1:8791'
  });
  await context.addInitScript(appSeed);
  const page = await context.newPage();
  await page.goto('/app.html');
  await page.addStyleTag({ content: '#updateBar,.update-bar,#updBanner,#tutAt{display:none!important}' });
  await page.evaluate(function () { showTab('mgm'); });
  const wired = await page.evaluate(function () {
    return [taxExportPDF, printStatement, printInvoice, clientPdf].map(function (fn) { return fn.toString(); }).join('\n');
  });
  expect(wired).toContain('fitPrintCss');
  await runViews(page, APP_VIEWS, { name: 'invoice', path: '/opt/cursor/artifacts/invoice-after-portrait.png' });
  await closeOpen(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(function () { openStatement('2026-11'); });
  await assertFits(page, '#statementModal', 'statement portrait again');
  await page.screenshot({ path: '/opt/cursor/artifacts/statement-after-portrait.png' });
  await page.setViewportSize({ width: 844, height: 390 });
  await assertFits(page, '#statementModal', 'statement rotated to landscape');
  await page.setViewportSize({ width: 390, height: 844 });
  await assertFits(page, '#statementModal', 'statement rotated back to portrait');

  const css = await page.evaluate(function () { return fitPrintCss(); });
  const print = await context.newPage();
  await print.setViewportSize({ width: 390, height: 844 });
  await print.setContent('<!DOCTYPE html><html><head><style>' + css + 'body{font-family:sans-serif;padding:16px}</style></head><body><img alt="" width="1200" height="40" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"><table><tr><th>Service</th><th>Amount</th></tr><tr><td>' + LONG + '</td><td>$200.00</td></tr></table></body></html>');
  await assertFits(print, 'document', 'printed tax, statement, invoice, and consent');
  await print.setViewportSize({ width: 844, height: 390 });
  await assertFits(print, 'document', 'printed sheet landscape');
  await print.close();
  await context.close();

  const apptContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    baseURL: 'http://127.0.0.1:8791'
  });
  await apptContext.addInitScript(apptSeed);
  await apptContext.addInitScript(function () { localStorage.setItem('ap_tourDone', '1'); });
  const appt = await apptContext.newPage();
  await appt.goto('/appt.html');
  await appt.addStyleTag({ content: '#updateBar,.update-bar,#tutAt{display:none!important}' });
  await runViews(appt, APPT_VIEWS);
  await apptContext.close();

  const salonContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    baseURL: 'http://127.0.0.1:8791'
  });
  const salon = await salonContext.newPage();
  await salon.addInitScript(function () {
    HTMLCanvasElement.prototype.getContext = function () { return null; };
    window.requestAnimationFrame = function () { return 0; };
  });
  await salon.goto('/salon.html', { waitUntil: 'domcontentloaded' });
  for (const orient of [{ w: 390, h: 844, name: 'portrait' }, { w: 844, h: 390, name: 'landscape' }]) {
    await salon.setViewportSize({ width: orient.w, height: orient.h });
    await salon.evaluate(function () { document.getElementById('authOv').classList.add('open'); });
    await assertFits(salon, '#authOv', 'sign-in ' + orient.name);
  }
  await salonContext.close();
  await browser.close();
});
