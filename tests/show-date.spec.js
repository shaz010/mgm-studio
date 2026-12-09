const { test, expect } = require('@playwright/test');

test('Show this date keeps November when the totals panel has not initialised', async ({ page }) => {
  const errors = [];
  page.on('pageerror', function (err) { errors.push(String(err)); });
  await page.addInitScript(function () {
    localStorage.setItem('ap_prefs', JSON.stringify({ svcMode: 'hair', splitPct: 100 }));
    localStorage.setItem('cp_unlocked', '1');
    localStorage.setItem('cp_prefs', JSON.stringify({ trade: 'hair', tourDone: true, name: 'Shahbaz', salon: 'The Salon', rate: 100 }));
    localStorage.setItem('ap_appts', JSON.stringify([
      { id: 'june', name: 'June', service: 'Cut', date: '2026-11-03', time: '10:00', price: 200, tip: 12, status: 'done', splitPct: 100, splitFrozen: true },
      { id: 'dana', name: 'Dana', service: 'Cut', date: '2026-12-02', time: '09:00', price: 10, tip: 0, status: 'done', splitPct: 100, splitFrozen: true }
    ]));
    localStorage.setItem('cp_payments', JSON.stringify([
      { id: 'dec', amountCents: 21200, date: '2026-12-04', method: 'check', note: 'November', createdAt: 2, voided: false }
    ]));
  });
  await page.goto('/app.html');
  await page.evaluate(function () {
    document.getElementById('pMgm').style.display = 'block';
    document.getElementById('auditFrom').value = '2026-11-01';
    document.getElementById('auditTo').value = '2026-11-30';
  });
  expect(await page.evaluate(function () { return _totInit; })).toBe(false);
  await page.evaluate(function () { if (window.closeCPPicker) closeCPPicker(); });
  await page.locator('#auditCard button', { hasText: 'Show this date' }).click();
  await expect(page.locator('#auditStatus')).toHaveText('Showing Nov 1, 2026 – Nov 30, 2026');
  const dates = await page.evaluate(function () {
    return {
      from: document.getElementById('auditFrom').value,
      to: document.getElementById('auditTo').value,
      totFrom: document.getElementById('totFrom').value,
      totTo: document.getElementById('totTo').value
    };
  });
  expect(dates).toEqual({ from: '2026-11-01', to: '2026-11-30', totFrom: '2026-11-01', totTo: '2026-11-30' });
  const list = await page.locator('#auditOut').innerText();
  expect(list).toContain('November 2026');
  expect(list).toContain('Nov 1, 2026 – Nov 30, 2026');
  expect(list).toContain('June');
  expect(list).not.toContain('December 2026');
  expect(list).not.toContain('Dana');
  const top = await page.locator('#auditCard').evaluate(function (el) { return el.getBoundingClientRect().top; });
  expect(top).toBeGreaterThanOrEqual(-2);
  expect(top).toBeLessThan(120);

  await page.evaluate(function () {
    document.getElementById('auditFrom').value = '';
    document.getElementById('auditTo').value = '';
  });
  await page.locator('#auditCard button', { hasText: 'Show this date' }).click();
  await expect(page.locator('#auditStatus')).toHaveText('Pick a From date, a To date, or both.');
  expect(await page.locator('#auditFrom').inputValue()).toBe('');
  expect(await page.locator('#auditTo').inputValue()).toBe('');

  await page.evaluate(function () {
    _totInit = false;
    document.getElementById('totFrom').value = '2026-11-01';
    document.getElementById('totTo').value = '2026-11-30';
  });
  await page.locator('#totalsCard button', { hasText: 'Use these dates' }).click();
  const hero = await page.locator('#totHero').innerText();
  expect(hero).toContain('Nov 1, 2026 – Nov 30, 2026');
  expect(hero).not.toContain('Dec 1, 2026 – Dec 31, 2026');
  await expect(page.locator('#totStatus')).toHaveText('Showing Nov 1, 2026 – Nov 30, 2026');
  const again = await page.locator('#auditOut').innerText();
  expect(again).toContain('November 2026');
  expect(again).not.toContain('December 2026');
  expect(errors.filter(function (e) { return e.indexOf('audio device') === -1; })).toEqual([]);
});
