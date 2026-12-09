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
      { id: 'nov', name: 'Ronak', service: 'Cut', date: '2026-11-12', time: '10:00', price: 316, tip: 5, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'dec', name: 'December', service: 'Cut', date: '2026-12-02', time: '10:00', price: 27, tip: 0, status: 'done', splitPct: 100, splitFrozen: true }
    ]));
    localStorage.setItem('cp_payments', JSON.stringify([
      { id: 'base', amountCents: 46100, date: '2026-09-19', method: 'check', createdAt: 1, voided: false },
      { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 2, voided: false },
      { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', note: 'November', createdAt: 3, voided: false }
    ]));
  });
  await page.goto('/app.html');
  await page.evaluate(function () { showTab('mgm'); if (window.closeCPPicker) closeCPPicker(); });
  const glance = await page.locator('#monthGlance').innerText();
  expect(glance).toContain('November work');
  expect(glance).toContain('$321.00');
  expect(glance).toContain('Unpaid from October');
  expect(glance).toContain('$13.00');
  expect(glance).toContain('Paid from Dec 4, 2026');
  expect(glance).toContain('$212.00');
  expect(glance).toContain('Still owed');
  expect(glance).toContain('$122.00');
  expect(glance).toContain('In progress');
  expect(glance).toContain('December work');
  expect(glance).toContain('$27.00');
  expect(glance).not.toContain('Finished months only');
  expect(glance).not.toContain('$199.00');
  await expect(page.locator('#totMonthList .tot-month')).toHaveCount(0);
  expect(await page.locator('#totHero').innerText()).not.toContain('Due now');
  await page.locator('#monthGlance [data-paymonth="2026-11"]').click();
  const open = await page.locator('#monthGlance [data-paymonth="2026-11"]').innerText();
  expect(open).toContain('Ronak');
  expect(open).toContain('Share');
  expect(open).toContain('$316.00');
  expect(open).toContain('Tip');
  expect(open).toContain('$5.00');
  expect(open).toContain('Earned');
  expect(open).toContain('$321.00');
  expect(open).toContain('Salon payment');
  expect(open).toContain('$212.00');
  const top = await page.locator('#monthGlance [data-paymonth="2026-11"]').evaluate(function (el) { return el.getBoundingClientRect().top; });
  expect(top).toBeLessThan(400);
  expect(errors.filter(function (e) { return e.indexOf('audio device') === -1; })).toEqual([]);
});
