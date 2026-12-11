const { test, expect } = require('@playwright/test');

test('a tip left off the salon statement is not in Salon owes me', async ({ page }) => {
  await page.addInitScript(function () {
    localStorage.setItem('ap_prefs', JSON.stringify({ svcMode: 'hair', splitPct: 100 }));
    localStorage.setItem('cp_unlocked', '1');
    localStorage.setItem('cp_prefs', JSON.stringify({ trade: 'hair', tourDone: true, name: 'Shahbaz', salon: 'The Salon', rate: 100 }));
    localStorage.setItem('ap_appts', JSON.stringify([
      { id: 'sep', name: 'September', service: 'Cut', date: '2026-09-10', time: '10:00', price: 461, tip: 0, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'oct', name: 'October', service: 'Cut', date: '2026-10-08', time: '10:00', price: 281, tip: 0, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'nov', name: 'Ronak', service: 'Cut', date: '2026-11-29', time: '10:00', price: 316, tip: 5, status: 'done', splitPct: 100, splitFrozen: true, tipLeftOffStatement: true },
      { id: 'dec', name: 'December', service: 'Cut', date: '2026-12-02', time: '10:00', price: 27, tip: 0, status: 'done', splitPct: 100, splitFrozen: true }
    ]));
    localStorage.setItem('cp_payments', JSON.stringify([
      { id: 'base', amountCents: 46100, date: '2026-09-19', method: 'check', createdAt: 1, voided: false },
      { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 2, voided: false },
      { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', createdAt: 3, voided: false }
    ]));
  });
  await page.goto('/app.html');
  await page.evaluate(function () { showTab('mgm'); if (window.closeCPPicker) closeCPPicker(); });
  expect(await page.locator('#mgmOwed').innerText()).toContain('$117.00');
  await page.evaluate(function () { showTab('hist'); });
  const tipCell = page.locator('#tableView tr', { hasText: 'Ronak' }).locator('.tip-off-lbl');
  await expect(tipCell).toContainText('Left off salon statement');
  const fit = await tipCell.evaluate(function (el) {
    var r = el.getBoundingClientRect();
    return { overflow: el.scrollWidth > el.clientWidth + 1, right: r.right, width: window.innerWidth };
  });
  expect(fit.overflow).toBe(false);
  expect(fit.right).toBeLessThanOrEqual(fit.width + 1);
  await expect(tipCell.locator('input')).toBeChecked();
  await tipCell.locator('input').click();
  await page.evaluate(function () { showTab('mgm'); });
  expect(await page.locator('#mgmOwed').innerText()).toContain('$122.00');
});
