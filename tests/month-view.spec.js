const { test, expect } = require('@playwright/test');

test('tapping the previous month lists its jobs and the full check', async ({ page }) => {
  const errors = [];
  page.on('pageerror', function (err) { errors.push(String(err)); });
  await page.addInitScript(function () {
    localStorage.setItem('ap_prefs', JSON.stringify({ svcMode: 'hair', splitPct: 100 }));
    localStorage.setItem('cp_unlocked', '1');
    localStorage.setItem('cp_prefs', JSON.stringify({ trade: 'hair', tourDone: true, name: 'Shahbaz', salon: 'The Salon', rate: 100 }));
    localStorage.setItem('ap_appts', JSON.stringify([
      { id: 'sep', name: 'September', service: 'Cut', date: '2026-09-10', time: '10:00', price: 461, tip: 0, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'oct', name: 'October', service: 'Cut', date: '2026-10-08', time: '10:00', price: 281, tip: 0, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'nov', name: 'Ronak', service: 'Cut', date: '2026-11-12', time: '10:00', price: 316, tip: 0, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'dec', name: 'December', service: 'Cut', date: '2026-12-02', time: '10:00', price: 27, tip: 0, status: 'done', splitPct: 100, splitFrozen: true }
    ]));
    localStorage.setItem('cp_payments', JSON.stringify([
      { id: 'base', amountCents: 46100, date: '2026-09-19', method: 'check', createdAt: 1, voided: false },
      { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 2, voided: false },
      { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', note: 'November', createdAt: 3, voided: false }
    ]));
  });
  await page.goto('/app.html');
  await page.evaluate(function () {
    showTab('mgm');
    if (window.closeCPPicker) closeCPPicker();
    var pin = document.getElementById('earnPin');
    if (pin && pin.classList.contains('is-collapsed') && window.toggleEarnTabs) toggleEarnTabs();
    var owed = document.getElementById('owedPin');
    if (owed && !owed.classList.contains('open') && window.toggleOwedPin) toggleOwedPin();
  });
  const glance = await page.locator('#monthGlance').innerText();
  expect(glance).toContain('November work');
  expect(glance).toContain('$316.00');
  expect(glance).not.toContain('Unpaid from October');
  expect(glance).not.toContain('Paid later');
  expect(glance).not.toContain('$199.00');
  expect(glance).toContain('In progress');
  expect(glance).toContain('December work');
  expect(glance).toContain('$27.00');
  expect(await page.locator('#mgmOwed').innerText()).toContain('$117.00');
  const october = await page.locator('#stmtList .pay-row', { hasText: 'October 2026' }).innerText();
  expect(october).toContain('Partly paid');
  expect(october).toContain('Still owed $13.00');
  expect(october).not.toContain('Fully paid');
  const novemberRow = await page.locator('#stmtList .pay-row', { hasText: 'November 2026' }).innerText();
  expect(novemberRow).toContain('Paid $212.00');
  expect(novemberRow).toContain('Still owed $104.00');
  expect(novemberRow).not.toContain('$199.00');
  await expect(page.locator('#mgmSplit')).toBeHidden();
  await expect(page.locator('#totMonthList .tot-month')).toHaveCount(0);
  await page.locator('#monthGlance [data-paymonth="2026-11"]').click();
  const open = await page.locator('#monthGlance [data-paymonth="2026-11"]').innerText();
  expect(open).toContain('Ronak');
  expect(open).toContain('Share');
  expect(open).toContain('$316.00');
  expect(open).toContain('Tip');
  expect(open).toContain('$0.00');
  expect(open).toContain('Earned');
  expect(open).toContain('Nov 3, 2026');
  expect(open).toContain('$268.00');
  expect(open).toContain('Dec 4, 2026');
  expect(open).toContain('$212.00');
  expect(open).not.toContain('$199.00');
  expect(open).not.toContain('Unpaid from October');
  expect(open).not.toContain('Paid later');
  const box = await page.locator('.mgm-hero', { hasText: 'Record a payment' }).innerText();
  expect(box.match(/\$117\.00/g)).toHaveLength(1);
  expect(box).toContain('Record a payment');
  expect(box).not.toContain('Still owed');
  await expect(page.locator('#mgmNextDue')).toHaveCount(0);
  const top = await page.locator('#monthGlance [data-paymonth="2026-11"]').evaluate(function (el) { return el.getBoundingClientRect().top; });
  expect(top).toBeLessThan(400);
  expect(errors.filter(function (e) { return e.indexOf('audio device') === -1; })).toEqual([]);
});
