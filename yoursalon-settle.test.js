/* Plain node checks for Your Salon settlement rules. No dependencies.
   Run: node yoursalon-settle.test.js
   Also run with TZ=America/Los_Angeles so the Pacific evening / month-boundary case is real. */
'use strict';

var assert = require('assert');
var YS = require('./yoursalon-settle.js');

var failed = 0;
function check(name, fn) {
  try { fn(); console.log('ok  ' + name); }
  catch (e) { failed++; console.error('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
}

check('60/40 of $100 splits evenly', function () {
  var s = YS.splitCharge(100, 60);
  assert.strictEqual(s.meC, 6000);
  assert.strictEqual(s.salonC, 4000);
  assert.strictEqual(s.meC + s.salonC, s.chargeC);
});

check('50/50 of an odd cent does not create an extra cent', function () {
  var s = YS.splitCharge(10.01, 50);
  assert.strictEqual(s.chargeC, 1001);
  assert.strictEqual(s.meC + s.salonC, 1001);
  assert.strictEqual(s.meC, 501);
  assert.strictEqual(s.salonC, 500);
});

check('half-dollar at 50% used to round both sides up', function () {
  var s = YS.splitCharge(33.33, 50);
  assert.strictEqual(s.chargeC, 3333);
  assert.strictEqual(s.meC + s.salonC, 3333);
  assert.strictEqual(s.me, 16.67);
  assert.strictEqual(s.salon, 16.66);
});

check('booth renter keeps the whole charge', function () {
  var s = YS.splitCharge(85.5, 100);
  assert.strictEqual(s.meC, 8550);
  assert.strictEqual(s.salonC, 0);
});

check('addMoney stays on integer cents', function () {
  assert.strictEqual(YS.addMoney(0.1, 0.2), 0.3);
});

check('only Done appointments count toward owed', function () {
  assert.strictEqual(YS.countsTowardOwed({ _src: 'appt', status: 'done', price: 80 }), true);
  assert.strictEqual(YS.countsTowardOwed({ _src: 'appt', status: 'confirmed', price: 80 }), false);
  assert.strictEqual(YS.countsTowardOwed({ _src: 'appt', status: 'cancelled', price: 80 }), false);
  assert.strictEqual(YS.countsTowardOwed({ _src: 'appt', status: 'noshow', price: 80 }), false);
  assert.strictEqual(YS.countsTowardOwed({ _src: 'appt', price: 80 }), false);
  assert.strictEqual(YS.countsTowardOwed({ price: 80, status: 'confirmed' }), false);
  assert.strictEqual(YS.countsTowardOwed({ price: 80, status: 'done' }), true);
});

check('Earnings log rows with no status still count', function () {
  assert.strictEqual(YS.countsTowardOwed({ id: 1, charge: 120, tip: 20, name: 'Ada' }), true);
  assert.strictEqual(YS.countsTowardOwed({ charge: 120, status: 'done' }), true);
  assert.strictEqual(YS.countsTowardOwed({ charge: 120, status: 'cancelled' }), false);
  assert.strictEqual(YS.countsTowardOwed({ charge: 120, status: 'confirmed' }), false);
  assert.strictEqual(YS.needsClosing({ charge: 120, date: '2020-01-01', time: '09:00' }, new Date(2026, 0, 2)), false);
});

check('past confirmed appointments need closing; closed ones do not', function () {
  var now = new Date(2026, 10, 16, 18, 0, 0);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-15', time: '10:00' }, now), true);
  assert.strictEqual(YS.needsClosing({ status: 'confirmed', price: 40, date: '2026-11-15', time: '10:00' }, now), true);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'done', date: '2026-11-15', time: '10:00' }, now), false);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'cancelled', date: '2026-11-15', time: '10:00' }, now), false);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'noshow', date: '2026-11-15', time: '10:00' }, now), false);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-17', time: '10:00' }, now), false);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-16', time: '19:00' }, now), false);
});

check('a booking still inside its duration is not flagged', function () {
  var now = new Date(2026, 10, 16, 18, 0, 0);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-16', time: '17:00', dur: 90 }, now), false);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-16', time: '16:00', dur: 60 }, now), true);
  assert.strictEqual(YS.needsClosing({ _src: 'appt', status: 'confirmed', date: '2026-11-16', time: '17:30' }, now), true);
});

check('a date-only confirmed booking flags only after that local day', function () {
  var evening = new Date(2026, 10, 16, 21, 0, 0);
  var nextMorning = new Date(2026, 10, 17, 0, 5, 0);
  assert.strictEqual(YS.needsClosing({ status: 'confirmed', price: 10, date: '2026-11-16' }, evening), false);
  assert.strictEqual(YS.needsClosing({ status: 'confirmed', price: 10, date: '2026-11-16' }, nextMorning), true);
});

check('local calendar day ignores UTC', function () {
  var d = new Date(2026, 10, 30, 17, 30, 0);
  assert.strictEqual(YS.localYMD(d), '2026-11-30');
  assert.strictEqual(YS.localYM(d), '2026-11');
  assert.strictEqual(d.getDate(), 30);
});

check('week filter starts at local Sunday midnight', function () {
  var wed = new Date(2026, 10, 18, 15, 30, 0);
  var sow = YS.startOfLocalWeek(wed);
  assert.strictEqual(sow.getDay(), 0);
  assert.strictEqual(sow.getHours(), 0);
  assert.strictEqual(sow.getMinutes(), 0);
  assert.strictEqual(YS.localYMD(sow), '2026-11-15');
  var sundayNoon = new Date(2026, 10, 15, 12, 0, 0);
  assert.ok(sundayNoon >= sow);
});

if (process.env.TZ === 'America/Los_Angeles') {
  check('after 4pm Pacific on the last day of the month, the calendar month stays put', function () {
    var d = new Date(2026, 10, 30, 17, 0, 0);
    assert.strictEqual(d.toISOString().slice(0, 10), '2026-12-01', 'UTC date rolled forward, which is the bug');
    assert.strictEqual(YS.localYMD(d), '2026-11-30');
    assert.strictEqual(YS.localYM(d), '2026-11');
    assert.notStrictEqual(d.toISOString().slice(0, 7), YS.localYM(d));
  });
}

check('running balance subtracts only live payments', function () {
  var rows = [
    { _src: 'appt', status: 'done', me: 60, tip: 15 },
    { _src: 'appt', status: 'cancelled', me: 40, tip: 10 },
    { charge: 33.33, me: 20, tip: 0 }
  ];
  var owed = YS.owedCentsForRows(rows);
  assert.strictEqual(owed, 60 * 100 + 15 * 100 + 20 * 100);
  var pays = [
    { id: 'a', amountCents: 5000, voided: false, date: '2026-11-16' },
    { id: 'b', amountCents: 1000, voided: true, date: '2026-11-16' }
  ];
  var bal = YS.runningBalance(owed, pays);
  assert.strictEqual(bal.paidCents, 5000);
  assert.strictEqual(bal.dueCents, owed - 5000);
});

check('overpayment is a credit', function () {
  var bal = YS.runningBalance(1000, [{ id: 'a', amountCents: 2500, voided: false }]);
  assert.strictEqual(bal.dueCents, -1500);
});

check('mark-paid migration is idempotent and dated from the old timestamp', function () {
  var rows = [
    { _src: 'appt', status: 'done', date: '2026-11-10', me: 60, tip: 15 },
    { _src: 'appt', status: 'done', date: '2026-12-02', me: 30, tip: 0 }
  ];
  var ts = new Date(2026, 10, 30, 17, 0, 0).getTime();
  var first = YS.migratePaidMonths({ '2026-11': ts }, rows, []);
  assert.strictEqual(first.added.length, 1);
  assert.strictEqual(first.added[0].id, 'mig-cp_paid-2026-11');
  assert.strictEqual(first.added[0].amountCents, 7500);
  assert.strictEqual(first.added[0].date, '2026-11-30');
  assert.strictEqual(first.added[0].note, 'Migrated from Mark paid');
  var second = YS.migratePaidMonths({ '2026-11': ts }, rows, first.payments);
  assert.strictEqual(second.added.length, 0);
  assert.strictEqual(second.payments.length, 1);
  var again = YS.migratePaidMonths({ '2026-11': ts + 99999 }, rows, second.payments);
  assert.strictEqual(again.payments.length, 1);
  assert.strictEqual(again.payments[0].amountCents, 7500);
});

check('a later void wins over an older copy of the same payment', function () {
  var older = { id: 'p1', amountCents: 4000, voided: false, updatedAt: 100, date: '2026-11-01' };
  var newer = { id: 'p1', amountCents: 4000, voided: true, voidReason: 'wrong amount', updatedAt: 200, date: '2026-11-01' };
  var other = { id: 'p2', amountCents: 100, voided: false, updatedAt: 50, date: '2026-11-02' };
  var merged = YS.mergePaymentLists([older, other], [newer]);
  assert.strictEqual(merged.length, 2);
  var p1 = merged.filter(function (p) { return p.id === 'p1'; })[0];
  assert.strictEqual(p1.voided, true);
  assert.strictEqual(p1.voidReason, 'wrong amount');
  var back = YS.mergePaymentLists([newer], [older]);
  assert.strictEqual(back.filter(function (p) { return p.id === 'p1'; })[0].voided, true);
});

check('freezing a split keeps the old percent when the rate changes', function () {
  var saved = YS.applyFrozenSplit({ price: 33.33, tip: 1 }, 50, 'price');
  assert.strictEqual(saved.splitPct, 50);
  assert.strictEqual(saved.splitFrozen, true);
  assert.strictEqual(saved.meCents + saved.salonCents, saved.chargeCents);
  assert.strictEqual(saved.meCents, 1667);
  var later = YS.applyFrozenSplit(saved, 70, 'price');
  assert.strictEqual(later.splitPct, 50);
  assert.strictEqual(later.meCents, 1667);
  var repriced = YS.applyFrozenSplit(Object.assign({}, saved, { price: 10 }), 70, 'price');
  assert.strictEqual(repriced.splitPct, 50);
  assert.strictEqual(repriced.meCents, 500);
});

check('week and month period bounds are local calendar ranges', function () {
  var wed = new Date(2026, 10, 18, 15, 30, 0);
  var week = YS.periodBounds('week', wed);
  assert.strictEqual(week.from, '2026-11-15');
  assert.strictEqual(week.to, '2026-11-21');
  var month = YS.periodBounds('month', new Date(2026, 10, 30, 17, 0, 0));
  assert.strictEqual(month.from, '2026-11-01');
  assert.strictEqual(month.to, '2026-11-30');
});

check('audit log only appends and will not rewrite an existing event', function () {
  var mem = {};
  var get = function (k) { return mem[k] == null ? null : mem[k]; };
  var set = function (k, v) { mem[k] = v; };
  var first = YS.storeAudit(get, set, { id: 'e1', at: new Date(2026, 10, 16, 9, 5, 0).getTime(), type: 'payment.record', summary: 'Paid $10', source: 'earn', actor: 'this device', entityType: 'payment', entityId: 'p1' });
  assert.strictEqual(first.stored, true);
  assert.strictEqual(first.event.localDate, '2026-11-16');
  assert.strictEqual(first.event.localTime, '09:05:00');
  var second = YS.storeAudit(get, set, { id: 'e1', at: new Date(2026, 10, 16, 18, 0, 0).getTime(), type: 'payment.void', summary: 'changed', source: 'earn' });
  assert.strictEqual(second.stored, false);
  var saved = JSON.parse(mem['ys_audit_2026-11']);
  assert.strictEqual(saved.length, 1);
  assert.strictEqual(saved[0].summary, 'Paid $10');
  assert.strictEqual(saved[0].type, 'payment.record');
  var merged = YS.mergeAuditLists(saved, [{ id: 'e1', at: saved[0].at + 10, type: 'payment.void', summary: 'nope' }, { id: 'e2', at: saved[0].at + 20, type: 'note', summary: 'later', localDate: '2026-11-16' }]);
  assert.strictEqual(merged.length, 2);
  assert.strictEqual(merged[0].summary, 'Paid $10');
});

check('saving, status, price, and tip each plan an audit event', function () {
  var created = YS.planSaveEvents(null, { id: 'a1', name: 'Ada', date: '2026-11-16', charge: 100, tip: 5, splitPct: 60, splitFrozen: true, meCents: 6000, salonCents: 4000, chargeCents: 10000, tipCents: 500 });
  assert.strictEqual(created.length, 1);
  assert.strictEqual(created[0].type, 'appointment.create');
  var priced = YS.planSaveEvents(
    { id: 'a1', name: 'Ada', date: '2026-11-16', charge: 100, tip: 5, splitPct: 60, chargeCents: 10000, meCents: 6000, tipCents: 500 },
    { id: 'a1', name: 'Ada', date: '2026-11-16', charge: 120, tip: 8, splitPct: 60, chargeCents: 12000, meCents: 7200, tipCents: 800 }
  );
  var types = priced.map(function (e) { return e.type; }).sort();
  assert.deepStrictEqual(types, ['price.change', 'tip.change']);
  var st = YS.planStatusEvent({ id: 'a1', name: 'Ada', _src: 'appt', splitPct: 60 }, 'confirmed', 'done');
  assert.strictEqual(st.type, 'status.change');
  assert.strictEqual(st.summary, 'Ada confirmed → done');
  var phoneEdit = YS.planClientEdit({ id: 'k1', name: 'Kori', phone: '111' }, { id: 'k1', name: 'Kori', phone: '9495004779' });
  assert.strictEqual(phoneEdit.type, 'client.edit');
  assert.strictEqual(phoneEdit.entityType, 'ap_client');
  assert.strictEqual(phoneEdit.before.phone, '111');
  assert.strictEqual(phoneEdit.after.phone, '9495004779');
  var nameEdit = YS.planClientEdit({ id: 'j1', name: 'Joni', phone: '2213218523' }, { id: 'j1', name: 'Joni V', phone: '2213218523' });
  assert.strictEqual(nameEdit.after.name, 'Joni V');
  assert.strictEqual(nameEdit.before.name, 'Joni');
  assert.strictEqual(YS.planClientEdit({ id: 'k1', name: 'Kori', phone: '111' }, { id: 'k1', name: 'Kori', phone: '111' }), null);
});

check('day follow-through shows frozen work, tips, payments, and the balance before and after', function () {
  var rows = [
    { _src: 'appt', status: 'done', name: 'Ada', date: '2026-11-15', me: 30, tip: 0, splitPct: 60 },
    { _src: 'appt', status: 'done', name: 'Bea', date: '2026-11-16', me: 60, tip: 15, splitPct: 60 },
    { _src: 'appt', status: 'cancelled', name: 'No', date: '2026-11-16', me: 40, tip: 10 }
  ];
  var pays = [{ id: 'p', date: '2026-11-16', amountCents: 2000, voided: false, method: 'cash' }];
  var day = YS.followMoney(rows, pays, '2026-11-16', '2026-11-16');
  assert.strictEqual(day.beforeCents, 3000);
  assert.strictEqual(day.days[0].earnedCents, 6000);
  assert.strictEqual(day.days[0].tipCents, 1500);
  assert.strictEqual(day.days[0].paidCents, 2000);
  assert.strictEqual(day.afterCents, 3000 + 6000 + 1500 - 2000);
  assert.strictEqual(day.days[0].lines.filter(function (l) { return l.kind === 'work'; }).length, 1);
});

check('csv export quotes commas and includes frozen cents', function () {
  var pay = YS.csvPayments([{ id: 'p1', date: '2026-11-16', amountCents: 1050, method: 'check', note: 'Nov, final', voided: false }], '2026-11-01', '2026-11-30');
  assert.ok(pay.indexOf('"Nov, final"') >= 0);
  assert.ok(pay.indexOf('1050') >= 0);
  var ap = YS.csvAppointments([{ id: 'a', date: '2026-11-16', name: 'Ada', status: 'done', charge: 33.33, splitPct: 50, splitFrozen: true, chargeCents: 3333, meCents: 1667, salonCents: 1666, tipCents: 0 }], '2026-11-16', '2026-11-16');
  assert.ok(ap.indexOf('1667') >= 0);
  assert.ok(ap.indexOf('1666') >= 0);
  assert.ok(ap.indexOf(',50,') >= 0);
  var outside = YS.csvPayments([{ id: 'p2', date: '2026-12-01', amountCents: 1, voided: false }], '2026-11-01', '2026-11-30');
  assert.strictEqual(outside.split('\r\n').length, 1);
});

check('a tombstone hides a deleted appointment and does not duplicate', function () {
  var tombs = [];
  var t = YS.makeTombstone('ap_appt', 'a9', 100, 'Deleted Ada');
  tombs = YS.appendAudit(tombs, t);
  tombs = YS.appendAudit(tombs, YS.makeTombstone('ap_appt', 'a9', 200, 'again'));
  assert.strictEqual(tombs.length, 1);
  assert.strictEqual(tombs[0].summary, 'Deleted Ada');
  var left = YS.filterTombstones([{ id: 'a9', name: 'Ada' }, { id: 'b', name: 'Bea' }], tombs, 'ap_appt');
  assert.strictEqual(left.length, 1);
  assert.strictEqual(left[0].id, 'b');
});

function doneRow(id, meCents, date) {
  return { id: id, name: 'Client ' + id, date: date, status: 'done', _src: 'appt', me: meCents / 100, tip: 0, charge: meCents / 50 };
}
function pay(id, cents, createdAt) {
  return { id: id, amountCents: cents, date: '2026-11-16', method: 'transfer', voided: false, createdAt: createdAt, updatedAt: createdAt };
}

check('with no settlements everything stays in the current period', function () {
  var rows = [];
  for (var i = 0; i < 10; i++) rows.push(doneRow('d' + i, 3510, '2026-11-0' + (i < 9 ? i + 1 : 9)));
  rows[9].date = '2026-11-10';
  assert.strictEqual(YS.owedCentsForRows(rows), 35100);
  var pays = [pay('old', 26800, 1000)];
  var open = YS.allocateSettlements(rows, [], pays);
  assert.strictEqual(open.settlements.length, 0);
  assert.strictEqual(open.current.owedCents, 35100);
  assert.strictEqual(open.current.paidCents, 26800);
  assert.strictEqual(open.pastRemainingCents, 0);
  assert.strictEqual(open.dueCents, 8300);
  assert.strictEqual(open.dueCents, YS.runningBalance(35100, pays).dueCents);
});

check('closing $351 with $268 paid leaves $83, then new work and a payment stay FIFO', function () {
  var rows = [];
  for (var i = 0; i < 10; i++) rows.push(doneRow('d' + i, 3510, '2026-11-' + (i < 9 ? '0' + (i + 1) : '10')));
  var pays = [pay('old', 26800, 1000)];
  var plan = YS.planCloseSettlement(rows, [], '2026-11-16', 5000);
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.settlement.owedCents, 35100);
  assert.strictEqual(plan.settlement.ids.length, 10);
  var closed = YS.allocateSettlements(rows, [plan.settlement], pays);
  assert.strictEqual(closed.pastRemainingCents, 8300);
  assert.strictEqual(closed.settlements[0].status, 'Partly paid');
  assert.strictEqual(closed.current.owedCents, 0);
  assert.strictEqual(closed.dueCents, 8300);

  rows.push(doneRow('new', 4000, '2026-11-20'));
  var withJob = YS.allocateSettlements(rows, [plan.settlement], pays);
  assert.strictEqual(withJob.pastRemainingCents, 8300);
  assert.strictEqual(withJob.current.owedCents, 4000);
  assert.strictEqual(withJob.current.paidCents, 0);
  assert.strictEqual(withJob.dueCents, 12300);
  assert.strictEqual(withJob.dueCents, YS.runningBalance(39100, pays).dueCents);

  pays = pays.concat([pay('next', 10000, 9000)]);
  var afterPay = YS.allocateSettlements(rows, [plan.settlement], pays);
  assert.strictEqual(afterPay.settlements[0].status, 'Paid');
  assert.strictEqual(afterPay.settlements[0].remainingCents, 0);
  assert.strictEqual(afterPay.current.owedCents, 4000);
  assert.strictEqual(afterPay.current.paidCents, 1700);
  assert.strictEqual(afterPay.current.remainingCents, 2300);
  assert.strictEqual(afterPay.pastRemainingCents, 0);
  assert.strictEqual(afterPay.dueCents, 2300);
  assert.strictEqual(YS.canUndoSettlement([plan.settlement], pays).ok, false);

  var dropped = pays.filter(function (p) { return p.id !== 'next'; });
  var back = YS.allocateSettlements(rows, [plan.settlement], dropped);
  assert.strictEqual(back.pastRemainingCents, 8300);
  assert.strictEqual(back.current.remainingCents, 4000);
  assert.strictEqual(back.dueCents, 12300);
  assert.strictEqual(YS.canUndoSettlement([plan.settlement], dropped).ok, true);
});

check('undo, overpayment, and a voided later payment', function () {
  var rows = [doneRow('a', 35100, '2026-11-10'), doneRow('b', 4000, '2026-11-20')];
  var plan = YS.planCloseSettlement([rows[0]], [], '2026-11-16', 5000);
  var undone = YS.undoSettlementRecord(plan.settlement, 6000);
  assert.strictEqual(undone.undone, true);
  var open = YS.allocateSettlements(rows, [undone], [pay('old', 26800, 1000)]);
  assert.strictEqual(open.settlements.length, 0);
  assert.strictEqual(open.current.owedCents, 39100);
  assert.strictEqual(open.dueCents, 12300);

  var again = YS.planCloseSettlement(rows, [], '2026-11-20', 7000);
  assert.strictEqual(again.settlement.ids.length, 2);
  assert.strictEqual(again.settlement.owedCents, 39100);
  var over = YS.allocateSettlements(rows, [again.settlement], [pay('old', 26800, 1000), pay('big', 20000, 8000)]);
  assert.strictEqual(over.settlements[0].status, 'Paid');
  assert.strictEqual(over.current.owedCents, 0);
  assert.strictEqual(over.creditCents, 7700);
  assert.strictEqual(over.dueCents, -7700);
  assert.strictEqual(over.dueCents, YS.runningBalance(39100, [pay('old', 26800, 1000), pay('big', 20000, 8000)]).dueCents);

  var later = pay('later', 100, 9000);
  later.voided = true;
  assert.strictEqual(YS.canUndoSettlement([again.settlement], [pay('old', 1000, 1000), later]).ok, true);
  var merged = YS.mergeSettlementLists([plan.settlement], [undone]);
  assert.strictEqual(merged.length, 1);
  assert.strictEqual(merged[0].undone, true);
});

check('a settlement close shows up in the day view and the csv', function () {
  var settlement = { id: 'set-1', startDate: '2026-11-01', endDate: '2026-11-16', owedCents: 35100, closedAt: new Date(2026, 10, 16, 15, 0, 0).getTime(), undone: false, ids: ['d0'] };
  var day = YS.followMoney([], [], '2026-11-16', '2026-11-16', [settlement]);
  assert.strictEqual(day.days[0].lines.filter(function (l) { return l.kind === 'settlement'; }).length, 1);
  var csv = YS.csvSettlements([settlement], [doneRow('d0', 35100, '2026-11-10')], [], '2026-11-01', '2026-11-30');
  assert.ok(csv.indexOf('set-1') >= 0);
  assert.ok(csv.indexOf('35100') >= 0);
  assert.ok(csv.indexOf('Partly paid') >= 0 || csv.indexOf('Unpaid') >= 0);
});

function doneAt(id, at) {
  return { id: 'e-' + id, type: 'status.change', entityId: id, at: at, after: { status: 'done' } };
}

check('before and new work split around the latest payment', function () {
  var rows = [];
  var events = [];
  for (var i = 0; i < 10; i++) {
    rows.push(doneRow('old' + i, 3510, '2026-11-16'));
    events.push(doneAt('old' + i, 1000 + i));
  }
  rows.push(doneRow('n1', 4000, '2026-11-16'));
  rows.push(doneRow('n2', 4000, '2026-11-16'));
  rows.push(doneRow('n3', 4000, '2026-11-16'));
  events.push(doneAt('n1', 8000));
  events.push(doneAt('n2', 8001));
  events.push(doneAt('n3', 8002));
  var pays = [pay('salon', 26800, 5000)];
  pays[0].date = '2026-11-16';
  var split = YS.splitAtLastPayment(rows, pays, { events: events });
  assert.strictEqual(split.beforeOwedCents, 35100);
  assert.strictEqual(split.newOwedCents, 12000);
  assert.strictEqual(split.beforeCents, 8300);
  assert.strictEqual(split.newCents, 12000);
  assert.strictEqual(Math.max(0, split.paidCents - split.beforeOwedCents), 0);
  assert.strictEqual(split.beforeCents + split.newCents, split.totalCents);
  assert.strictEqual(split.totalCents, 20300);
  assert.strictEqual(split.totalCents, YS.runningBalance(47100, pays).dueCents);
});

check('same calendar day without a done time counts as before', function () {
  var rows = [
    doneRow('same', 5000, '2026-11-16'),
    doneRow('later', 2000, '2026-11-17')
  ];
  var pays = [pay('p', 1000, 0)];
  pays[0].createdAt = null;
  pays[0].date = '2026-11-16';
  var split = YS.splitAtLastPayment(rows, pays, { events: [] });
  assert.strictEqual(split.beforeOwedCents, 5000);
  assert.strictEqual(split.newOwedCents, 2000);
  assert.strictEqual(split.beforeCents, 4000);
  assert.strictEqual(split.newCents, 2000);
});

check('no payments yet is a single balance', function () {
  var rows = [doneRow('a', 35100, '2026-11-10')];
  var split = YS.splitAtLastPayment(rows, [], { events: [] });
  assert.strictEqual(split.hasPayments, false);
  assert.strictEqual(split.beforeCents, 35100);
  assert.strictEqual(split.newCents, 0);
  assert.strictEqual(split.totalCents, 35100);
});

check('overpayment past the old work becomes credit on the new work', function () {
  var rows = [doneRow('old', 10000, '2026-11-01'), doneRow('neu', 4000, '2026-11-20')];
  var events = [doneAt('old', 1000), doneAt('neu', 9000)];
  var pays = [pay('p', 15000, 5000)];
  var split = YS.splitAtLastPayment(rows, pays, { events: events });
  assert.strictEqual(split.beforeCents, 0);
  assert.strictEqual(split.newCents, -1000);
  assert.strictEqual(split.totalCents, -1000);
  assert.strictEqual(split.totalCents, YS.runningBalance(14000, pays).dueCents);
});

check('a voided latest payment is ignored and closed settlements stay before', function () {
  var rows = [doneRow('old', 10000, '2026-11-01'), doneRow('held', 3000, '2026-11-20'), doneRow('neu', 4000, '2026-11-20')];
  var events = [doneAt('old', 1000), doneAt('held', 9000), doneAt('neu', 9001)];
  var pays = [pay('first', 4000, 2000), pay('voided', 9000, 8000)];
  pays[1].voided = true;
  var plan = YS.planCloseSettlement([rows[1]], [], '2026-11-20', 8500);
  var split = YS.splitAtLastPayment(rows, pays, { events: events, settlements: [plan.settlement] });
  assert.strictEqual(YS.latestLivePayment(pays).id, 'first');
  assert.strictEqual(split.beforeOwedCents, 13000);
  assert.strictEqual(split.newOwedCents, 4000);
  assert.strictEqual(split.beforeCents, 9000);
  assert.strictEqual(split.newCents, 4000);
  assert.strictEqual(split.totalCents, YS.runningBalance(17000, pays).dueCents);
});

check('each finished visit is paid, partly paid, or still owed, oldest first', function () {
  var rows = [];
  var events = [];
  for (var i = 0; i < 10; i++) {
    rows.push(doneRow('old' + i, 3510, '2026-11-16'));
    events.push(doneAt('old' + i, 1000 + i));
  }
  rows.push(doneRow('n1', 4000, '2026-11-16'));
  rows.push(doneRow('n2', 4000, '2026-11-16'));
  rows.push(doneRow('n3', 4000, '2026-11-16'));
  events.push(doneAt('n1', 8000));
  events.push(doneAt('n2', 8001));
  events.push(doneAt('n3', 8002));
  rows.push({ id: 'soon', name: 'Upcoming', date: '2026-11-20', status: 'confirmed', _src: 'appt', me: 50, tip: 0, charge: 50 });
  var pays = [pay('salon', 26800, 5000)];
  var jobs = YS.allocateJobs(rows, pays, { events: events });
  var split = YS.splitAtLastPayment(rows, pays, { events: events });
  var paid = 0, partial = null, beforeLeft = 0, newLeft = 0;
  Object.keys(jobs.byId).forEach(function (id) {
    var j = jobs.byId[id];
    if (j.state === 'paid') paid++;
    if (j.state === 'partial') partial = j;
    if (j.leftCents > 0 && j.bucket === 'before') beforeLeft += j.leftCents;
    if (j.leftCents > 0 && j.bucket === 'new') newLeft += j.leftCents;
  });
  assert.strictEqual(paid, 7);
  assert.strictEqual(partial.id, 'old7');
  assert.strictEqual(partial.leftCents, 1280);
  assert.strictEqual(beforeLeft, 8300);
  assert.strictEqual(newLeft, 12000);
  assert.strictEqual(jobs.unpaidBeforeCents, split.beforeCents);
  assert.strictEqual(jobs.unpaidNewCents, split.newCents);
  assert.strictEqual(jobs.unpaidCents, split.totalCents);
  assert.ok(!jobs.byId.soon);
});

check('payments cover the oldest job date first, even if it was marked done later', function () {
  var payAt = new Date(2026, 10, 10, 12).getTime();
  var early = new Date(2026, 10, 1, 9).getTime();
  var late = new Date(2026, 10, 9, 18).getTime();
  function job(id, name, date, meCents, doneMs, time) {
    return { id: id, name: name, date: date, time: time || '10:00', status: 'done', _src: 'appt', me: meCents / 100, tip: 0, charge: meCents / 100, doneAt: doneMs };
  }
  var rows = [
    job('kori', 'Kori', '2026-10-02', 4000, late),
    job('sam', 'Sam', '2026-10-06', 3000, late),
    job('leila', 'Leila', '2026-10-09', 4500, late),
    job('omar', 'Omar', '2026-10-14', 3500, late),
    job('priya', 'Priya', '2026-10-18', 5000, late),
    job('noah', 'Noah', '2026-10-22', 2000, late),
    job('abbas', 'Abbas', '2026-10-27', 4000, late),
    job('ronak', 'Ronak', '2026-10-30', 2100, late, '11:00'),
    job('nick', 'Nick Webb', '2026-11-03', 1500, early, '10:00'),
    job('hidi', 'Hidi', '2026-11-03', 5500, early + 60000, '15:00'),
    job('june', 'June', '2026-11-12', 8000, payAt + 86400000),
    job('camille', 'Camille', '2026-11-14', 6400, payAt + 2 * 86400000),
    job('reese', 'Reese', '2026-11-16', 6000, payAt + 3 * 86400000)
  ];
  var pays = [pay('salon', 26800, payAt)];
  var jobs = YS.allocateJobs(rows, pays);
  var split = YS.splitAtLastPayment(rows, pays);
  ['kori', 'sam', 'leila', 'omar', 'priya', 'noah', 'abbas'].forEach(function (id) {
    assert.strictEqual(jobs.byId[id].state, 'paid', id);
    assert.strictEqual(jobs.byId[id].bucket, 'before', id);
  });
  assert.strictEqual(jobs.byId.ronak.state, 'partial');
  assert.strictEqual(jobs.byId.ronak.leftCents, 1300);
  assert.strictEqual(jobs.byId.ronak.paidCents, 800);
  assert.strictEqual(jobs.byId.ronak.bucket, 'before');
  assert.strictEqual(jobs.byId.nick.state, 'unpaid');
  assert.strictEqual(jobs.byId.nick.leftCents, 1500);
  assert.strictEqual(jobs.byId.hidi.state, 'unpaid');
  assert.strictEqual(jobs.byId.hidi.leftCents, 5500);
  assert.strictEqual(jobs.byId.hidi.bucket, 'before');
  assert.strictEqual(jobs.byId.june.bucket, 'new');
  assert.strictEqual(jobs.byId.june.state, 'unpaid');
  assert.strictEqual(jobs.unpaidBeforeCents, 8300);
  assert.strictEqual(jobs.unpaidNewCents, 20400);
  assert.strictEqual(split.beforeCents, 8300);
  assert.strictEqual(split.newCents, 20400);
  assert.strictEqual(jobs.unpaidBeforeCents, split.beforeCents);
  assert.strictEqual(jobs.unpaidNewCents, split.newCents);
  var tie = [
    job('later', 'Later', '2026-10-01', 1000, early, '15:00'),
    job('sooner', 'Sooner', '2026-10-01', 1000, late, '09:00')
  ];
  var tieJobs = YS.allocateJobs(tie, [pay('tie', 1000, payAt)]);
  assert.strictEqual(tieJobs.byId.sooner.state, 'paid');
  assert.strictEqual(tieJobs.byId.later.state, 'unpaid');
  var idTie = [
    job('b', 'B', '2026-10-01', 500, early, '09:00'),
    job('a', 'A', '2026-10-01', 500, early, '09:00')
  ];
  var idJobs = YS.allocateJobs(idTie, [pay('id', 500, payAt)]);
  assert.strictEqual(idJobs.byId.a.state, 'paid');
  assert.strictEqual(idJobs.byId.b.state, 'unpaid');
});

check('the main Add button uses today, and a day cell keeps its day', function () {
  assert.strictEqual(YS.defaultAddDate(false, '2026-10-30', '2026-11-03'), '2026-11-03');
  assert.strictEqual(YS.defaultAddDate(true, '2026-10-30', '2026-11-03'), '2026-10-30');
  var wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(2026, 9, 30, 12).getDay()];
  assert.strictEqual(YS.dateSpoken('2026-10-30'), wd + ' 30 Oct');
  assert.strictEqual(YS.daysBeforeToday('2026-10-30', '2026-11-03'), 4);
  assert.strictEqual(YS.needsPastDateConfirm(true, '2026-10-30', '2026-11-03'), true);
  assert.strictEqual(YS.needsPastDateConfirm(true, '2026-11-02', '2026-11-03'), false);
  assert.strictEqual(YS.needsPastDateConfirm(false, '2026-10-30', '2026-11-03'), false);
  var appt = require('fs').readFileSync(__dirname + '/appt.html', 'utf8');
  var open = appt.slice(appt.indexOf('function openAdd()'), appt.indexOf('function fillClientList'));
  assert.ok(open.indexOf('defaultAddDate(false') >= 0, 'main Add uses today');
  assert.ok(open.indexOf('ymd(viewDate)') < 0, 'main Add does not copy the day on screen');
  var at = appt.slice(appt.indexOf('function openAddAt'), appt.indexOf('function renderWeekGrid'));
  assert.ok(at.indexOf('defaultAddDate(true') >= 0, 'a day cell still prefills that day');
  assert.ok(appt.indexOf('id="fDateNotice"') >= 0);
  assert.ok(appt.indexOf('needsPastDateConfirm') >= 0);
});

check('a done visit keeps its date change in the audit, and the date can move a day', function () {
  assert.strictEqual(YS.dateSpoken('2026-11-03', true), 'Tue 3 Nov 2026');
  assert.strictEqual(YS.nextYMD('2026-11-03'), '2026-11-04');
  assert.strictEqual(YS.prevYMD('2026-11-03'), '2026-11-02');
  var before = { id: 'hidi', name: 'Hidi', date: '2026-11-03', time: '10:00', status: 'done', service: 'Cut', price: 80, doneAt: 1, splitFrozen: true, splitPct: 60, chargeCents: 8000, meCents: 4800, tipCents: 0 };
  var after = Object.assign({}, before, { date: '2026-11-04' });
  var ev = YS.planSaveEvents(before, after);
  var edit = ev.filter(function (e) { return e.type === 'appointment.edit'; })[0];
  assert.ok(edit, 'date change plans an edit');
  assert.strictEqual(edit.before.date, '2026-11-03');
  assert.strictEqual(edit.after.date, '2026-11-04');
  assert.strictEqual(after.status, 'done');
  assert.strictEqual(after.doneAt, 1);
  var appt = require('fs').readFileSync(__dirname + '/appt.html', 'utf8');
  var app = require('fs').readFileSync(__dirname + '/app.html', 'utf8');
  var dateAt = appt.indexOf('id="whenBlock"');
  var picksAt = appt.indexOf('id="favRow"');
  assert.ok(dateAt > 0 && dateAt < picksAt, 'date sits above Quick picks');
  assert.ok(appt.indexOf('function openDatePicker') >= 0);
  assert.ok(appt.indexOf('el.showPicker') >= 0);
  assert.ok(appt.indexOf('shiftFormDate(1)') >= 0);
  assert.ok(appt.indexOf('input[type=date],input[type=time]{-webkit-appearance:auto') >= 0);
  assert.ok(appt.indexOf('Object.assign({},prevRec||{}') >= 0);
  var auditAt = app.indexOf('id="auditCard"');
  var settleAt = app.indexOf('id="settleCard"');
  assert.ok(auditAt > 0 && auditAt < settleAt, 'What happened sits above settlements');
});

check('a client booking sheet edits in place, and a row opens the status sheet', function () {
  var appt = require('fs').readFileSync(__dirname + '/appt.html', 'utf8');
  assert.ok(appt.indexOf('id="cbEdit"') >= 0);
  var edit = appt.slice(appt.indexOf('function editClientFromBookings'), appt.indexOf('function cancelClientBookingsEdit'));
  assert.ok(edit.indexOf('_cbEditing=true') >= 0, 'Edit stays on this sheet');
  assert.ok(edit.indexOf("closeSheet('clientBookingsModal')") < 0);
  assert.ok(appt.indexOf('openBookingStatus(') >= 0);
  assert.ok(appt.indexOf('function openBookingStatus') >= 0);
  var status = appt.slice(appt.indexOf('function openBookingStatus'), appt.indexOf('function editClientFromList'));
  assert.ok(status.indexOf('openSheet(id)') >= 0, 'a booking row opens the quick status sheet');
  assert.ok(status.indexOf('editFromSheet') < 0);
  assert.ok(appt.indexOf('editClientFromList(') >= 0);
  assert.ok(appt.indexOf('Jessica Miller') < 0, 'sample clients are not seeded');
  assert.ok(appt.indexOf('clearDemoData') < 0);
  var save = appt.slice(appt.indexOf('function saveClientBookings'), appt.indexOf('function openClientBookings'));
  assert.ok(save.indexOf('if(invalid.length)') >= 0);
  assert.ok(save.indexOf('persistAppt(prev,next)') > save.indexOf('if(invalid.length)'));
  assert.ok(save.indexOf('Cancelled</div>') >= 0 || appt.indexOf('>Cancelled</div>') >= 0);
});

check('only exact sample rows are removed', function () {
  var rows = [
    { id: 'da5', name: 'Lisa Park', phone: '555-0105', price: 175 },
    { id: 'da1', name: 'Jessica Miller', phone: '555-0101' },
    { id: 'real', name: 'Lisa Park', phone: '555-2222', price: 80 },
    { id: 'da5', name: 'Lisa Park', phone: '555-9999' },
    { id: 'mine', name: 'Ronak', phone: '555-1111', price: 35 }
  ];
  assert.strictEqual(YS.isSampleAppt(rows[0]), true);
  assert.strictEqual(YS.isSampleAppt(rows[2]), false);
  assert.strictEqual(YS.isSampleAppt(rows[3]), false);
  var kept = YS.dropSampleRows(rows, 'appt');
  assert.deepStrictEqual(kept.map(function (r) { return r.id; }), ['real', 'da5', 'mine']);
  var clients = [
    { id: 'dc5', name: 'Lisa Park', phone: '555-0105' },
    { id: 'c9', name: 'Lisa Park', phone: '416-555-0199' }
  ];
  assert.deepStrictEqual(YS.dropSampleRows(clients, 'client').map(function (r) { return r.id; }), ['c9']);
  var mem = {
    ap_appts: JSON.stringify(rows),
    ap_clients: JSON.stringify(clients)
  };
  var first = YS.purgeSamples(function (k) { return mem[k] == null ? null : mem[k]; }, function (k, v) { mem[k] = v; });
  assert.strictEqual(first.removedAppts, 2);
  assert.strictEqual(first.removedClients, 1);
  var left = JSON.parse(mem.ap_appts);
  assert.deepStrictEqual(left.map(function (r) { return r.id; }), ['real', 'da5', 'mine']);
  assert.strictEqual(left.filter(function (r) { return r.id === 'da5'; })[0].phone, '555-9999');
  assert.strictEqual(left.filter(function (r) { return r.id === 'real'; })[0].name, 'Lisa Park');
  var tombs = JSON.parse(mem.ys_tombstones);
  assert.ok(tombs.some(function (t) { return t.entityId === 'da1' && t.entityType === 'ap_appt'; }));
  assert.ok(tombs.some(function (t) { return t.entityId === 'dc5' && t.entityType === 'ap_client'; }));
  assert.strictEqual(mem.ys_sample_audited, '1');
  var audits = JSON.parse(mem['ys_audit_' + YS.localYMD(new Date()).slice(0, 7)]);
  assert.ok(audits.some(function (e) { return e.summary === 'Removed sample bookings'; }));
  var second = YS.purgeSamples(function (k) { return mem[k] == null ? null : mem[k]; }, function (k, v) { mem[k] = v; });
  assert.strictEqual(second.removedAppts, 0);
  var audits2 = JSON.parse(mem['ys_audit_' + YS.localYMD(new Date()).slice(0, 7)]);
  assert.strictEqual(audits2.filter(function (e) { return e.summary === 'Removed sample bookings'; }).length, 1);
  assert.strictEqual(mem._ys_demo_seen, '1');
});

check('exact sample rows in earnings are removed and a deleted client is not recreated', function () {
  var mem = {
    cp_appts: JSON.stringify([
      { id: 'da1', name: 'Jessica Miller', phone: '555-0101', charge: 285 },
      { id: 'real-earn', name: 'Hidi', phone: '555-0188', charge: 55 }
    ]),
    cp_clients: JSON.stringify([
      { id: 'dc2', name: 'Sarah Thompson', phone: '555-0102' },
      { id: 'card', name: 'Hidi', phone: '555-0188' }
    ]),
    ap_appts: JSON.stringify([
      { id: 'da3', name: 'Amanda Chen', phone: '555-0103', status: 'done', cid: 'dc3' },
      { id: 'keep', name: 'Hidi', phone: '555-0188', status: 'confirmed', cid: 'c-hidi' }
    ]),
    ap_clients: JSON.stringify([
      { id: 'dc3', name: 'Amanda Chen', phone: '555-0103' },
      { id: 'c-hidi', name: 'Hidi', phone: '555-0188' }
    ])
  };
  function getItem(k) { return mem[k] == null ? null : mem[k]; }
  function setItem(k, v) { mem[k] = v; }
  var purged = YS.purgeSamples(getItem, setItem);
  assert.strictEqual(purged.removedAppts, 2);
  assert.strictEqual(purged.removedClients, 2);
  assert.deepStrictEqual(JSON.parse(mem.cp_appts).map(function (r) { return r.id; }), ['real-earn']);
  assert.deepStrictEqual(JSON.parse(mem.cp_clients).map(function (r) { return r.id; }), ['card']);
  assert.deepStrictEqual(JSON.parse(mem.ap_clients).map(function (r) { return r.id; }), ['c-hidi']);
  var tombs = JSON.parse(mem.ys_tombstones);
  tombs.push(YS.makeTombstone('ap_client', 'c-hidi', Date.now(), 'Deleted client Hidi'));
  var reborn = YS.linkOrCreateClients([], [
    { id: 'da1', name: 'Jessica Miller', phone: '555-0101', cid: 'dc1' },
    { id: 'keep', name: 'Hidi', phone: '555-0188', cid: 'c-hidi' },
    { id: 'loose', name: 'Hidi', phone: '555-0188' },
    { id: 'new', name: 'Noah', phone: '555-2222' }
  ], tombs);
  assert.strictEqual(reborn.clients.some(function (c) { return c.name === 'Jessica Miller'; }), false);
  assert.strictEqual(reborn.clients.some(function (c) { return c.name === 'Hidi'; }), false);
  assert.strictEqual(reborn.clients.some(function (c) { return c.name === 'Noah'; }), true);
  assert.strictEqual(YS.isDeletedClientName(tombs, 'Hidi'), true);
  assert.strictEqual(YS.isDeletedClientName(tombs, 'Noah'), false);
});

check('a phone change follows the client onto their bookings', function () {
  var appts = [
    { id: 'b1', name: 'Kori', phone: '111', cid: 'k1', status: 'done' },
    { id: 'b2', name: 'Kori', phone: '111', status: 'confirmed' },
    { id: 'b3', name: 'Kori', phone: '999', status: 'done' }
  ];
  var next = YS.cascadeClientToBookings(appts, { id: 'k1', name: 'Kori', phone: '9495004779' }, 'Kori', '111');
  assert.strictEqual(next[0].phone, '9495004779');
  assert.strictEqual(next[1].phone, '9495004779');
  assert.strictEqual(next[1].cid, 'k1');
  assert.strictEqual(next[2].phone, '999');
});

check('reconcile does not invent a second client', function () {
  var clients = [{ id: 'a1', name: 'Abbas', phone: '9494497366' }];
  var bookings = [{ id: 'job', name: 'Abbas', phone: '2531425214', status: 'done' }];
  var once = YS.linkOrCreateClients(clients, bookings, []);
  assert.strictEqual(once.created, 0);
  assert.strictEqual(once.linked, 1);
  assert.strictEqual(once.clients.length, 1);
  assert.strictEqual(once.bookings[0].cid, 'a1');
  var linked = YS.linkOrCreateClients(once.clients, [{ id: 'job2', name: 'Abbas', phone: '000', cid: 'a1', status: 'done' }], []);
  assert.strictEqual(linked.created, 0);
  assert.strictEqual(linked.clients.length, 1);
});

check('a restored visit wins over an older tombstone, and a client tombstone sticks', function () {
  var oldTomb = { id: 'tomb-ap_appt-mw15tezltj5a', entityType: 'ap_appt', entityId: 'mw15tezltj5a', at: 1000 };
  var restored = { id: 'tomb-ap_appt-mw15tezltj5a', entityType: 'ap_appt', entityId: 'mw15tezltj5a', at: 5000, restored: true };
  var merged = YS.mergeTombstoneLists([oldTomb], [restored]);
  assert.strictEqual(merged[0].restored, true);
  assert.strictEqual(YS.isTombstoned(merged, 'ap_appt', 'mw15tezltj5a'), false);
  var kept = YS.filterTombstones([{ id: 'mw15tezltj5a', name: 'Abbas' }], merged, 'ap_appt');
  assert.strictEqual(kept.length, 1);
  var clientTomb = YS.makeTombstone('ap_client', 'c179528581047886446', 9, 'Deleted');
  var people = YS.filterTombstones([
    { id: 'c179528581047886446', name: 'Abbas' },
    { id: 'mw15tezlauq7', name: 'Abbas' }
  ], [clientTomb], 'ap_client');
  assert.deepStrictEqual(people.map(function (c) { return c.id; }), ['mw15tezlauq7']);
});

check('the known client repair is exact and can run twice', function () {
  var input = {
    appts: [
      { id: 'mw15ae9mlkxt', name: 'Kori', phone: '111', cid: 'mw15ae9n8a7d', status: 'done' },
      { id: 'mwqqpgzv7f6j', name: 'Kori', phone: '111', status: 'confirmed', date: '2026-11-21', time: '15:00' },
      { id: 'mw15hleo4kf8', name: 'Azita Mokhtari', phone: '0854561258', cid: 'mw15hleoew7i', service: "Women's Haircut", date: '2026-10-17', time: '10:30', price: 75, tip: 10, status: 'done' }
    ],
    clients: [
      { id: 'mw15tezlauq7', name: 'Abbas', phone: '111', savedPrice: 0 },
      { id: 'c179528581047886446', name: 'Abbas', phone: '2531425214' },
      { id: 'other-abbas', name: 'Abbas', phone: '2531425214' },
      { id: 'mw15ae9n8a7d', name: 'Kori', phone: '111' },
      { id: 'c179528576482889101', name: 'Kori', phone: '9495004779' },
      { id: 'mw15f85ogbl4', name: 'Joni', phone: '000' },
      { id: 'mwjvyy5qxjqo', name: 'Joni', phone: '999' },
      { id: 'c179503812995115368', name: 'Joni V', phone: '2213218523' },
      { id: 'mw15hleoew7i', name: 'Azita Mokhtari', phone: '111', savedPrice: 0 },
      { id: 'c179528685177351426', name: 'Azita Mokhtari', phone: '0854561258' }
    ],
    tombs: [
      { id: 'tomb-ap_appt-mw15tezltj5a', entityType: 'ap_appt', entityId: 'mw15tezltj5a', at: 1000 },
      { id: 'tomb-ap_appt-mwqqksnqmt2h', entityType: 'ap_appt', entityId: 'mwqqksnqmt2h', at: 1000 },
      { id: 'tomb-ap_appt-da1', entityType: 'ap_appt', entityId: 'da1', at: 1000 }
    ]
  };
  var once = YS.repairClientData(input);
  assert.strictEqual(once.changed, true);
  var abbasJob = once.appts.filter(function (a) { return a.id === 'mw15tezltj5a'; })[0];
  assert.strictEqual(abbasJob.name, 'Abbas');
  assert.strictEqual(abbasJob.meCents, 2400);
  assert.strictEqual(abbasJob.status, 'done');
  assert.strictEqual(YS.isTombstoned(once.tombs, 'ap_appt', 'mw15tezltj5a'), false);
  assert.strictEqual(YS.isTombstoned(once.tombs, 'ap_appt', 'mwqqksnqmt2h'), true);
  assert.strictEqual(YS.isTombstoned(once.tombs, 'ap_appt', 'da1'), true);
  assert.ok(!once.clients.some(function (c) { return c.id === 'c179528581047886446'; }));
  assert.ok(once.clients.some(function (c) { return c.id === 'other-abbas'; }));
  assert.strictEqual(once.clients.filter(function (c) { return c.name === 'Kori' && c.id === 'mw15ae9n8a7d'; })[0].phone, '9495004779');
  assert.strictEqual(once.appts.filter(function (a) { return a.id === 'mw15ae9mlkxt'; })[0].phone, '9495004779');
  assert.strictEqual(once.appts.filter(function (a) { return a.id === 'mwqqpgzv7f6j'; })[0].phone, '111');
  assert.strictEqual(once.clients.filter(function (c) { return c.id === 'mw15f85ogbl4'; })[0].name, 'Joni V');
  assert.strictEqual(once.clients.filter(function (c) { return c.id === 'mwjvyy5qxjqo'; })[0].name, 'Joni');
  assert.strictEqual(once.clients.filter(function (c) { return c.id === 'mw15tezlauq7'; })[0].savedPrice, 40);
  assert.strictEqual(once.clients.filter(function (c) { return c.id === 'mw15hleoew7i'; })[0].phone, '9492467660');
  assert.strictEqual(once.clients.filter(function (c) { return c.id === 'mw15hleoew7i'; })[0].savedPrice, 75);
  assert.strictEqual(once.appts.filter(function (a) { return a.id === 'mw15hleo4kf8'; })[0].phone, '9492467660');
  assert.strictEqual(once.appts.filter(function (a) { return a.id === 'mw15hleo4kf8'; })[0].cid, 'mw15hleoew7i');
  assert.ok(!once.clients.some(function (c) { return c.id === 'c179528685177351426'; }));
  var twice = YS.repairClientData(once);
  assert.strictEqual(twice.changed, false);
  assert.strictEqual(twice.appts.filter(function (a) { return a.id === 'mw15tezltj5a'; }).length, 1);
  var names = ['Abbas', 'Kori', 'Joni V', 'Azita Mokhtari'];
  names.forEach(function (name) {
    var real = twice.clients.filter(function (c) { return c.name === name && String(c.id).indexOf('c1795') !== 0 && c.id !== 'other-abbas' && c.id !== 'mwjvyy5qxjqo'; });
    assert.strictEqual(real.length, 1, name);
  });
  var untouched = YS.repairClientData({ appts: [{ id: 'x', name: 'Hidi', phone: '555-0188', status: 'done' }], clients: [{ id: 'c1', name: 'Hidi', phone: '555-0188' }], tombs: [] });
  assert.strictEqual(untouched.changed, false);
  assert.ok(!untouched.appts.some(function (a) { return a.id === 'mw15tezltj5a'; }));
  var mem = { ap_appts: '[]', ap_clients: '[]', ys_tombstones: JSON.stringify([{ id: 'tomb-ap_appt-mw15tezltj5a', entityType: 'ap_appt', entityId: 'mw15tezltj5a', at: 1000 }]) };
  var get = function (k) { return mem[k] == null ? null : mem[k]; };
  var set = function (k, v) { mem[k] = v; };
  YS.applyClientRepair(get, set);
  var audits = JSON.parse(mem['ys_audit_' + YS.localYMD(new Date()).slice(0, 7)]);
  assert.strictEqual(audits.filter(function (e) { return e.type === 'client.edit' || e.summary === 'Repaired duplicate clients'; }).length, 1);
  assert.strictEqual(audits[0].summary, 'Repaired duplicate clients');
  YS.applyClientRepair(get, set);
  var auditsAgain = JSON.parse(mem['ys_audit_' + YS.localYMD(new Date()).slice(0, 7)]);
  assert.strictEqual(auditsAgain.filter(function (e) { return e.summary === 'Repaired duplicate clients'; }).length, 1);
});

check('the repaired books still leave $287 owed', function () {
  var payAt = new Date(2026, 10, 10, 12).getTime();
  var beforeDone = new Date(2026, 10, 9, 12).getTime();
  var rows = [
    { id: 'older', name: 'Older', date: '2026-10-01', time: '09:00', status: 'done', me: 236, tip: 0, doneAt: beforeDone },
    { id: 'mw15tezltj5a', name: 'Abbas', date: '2026-10-29', time: '13:00', status: 'done', me: 24, tip: 0, doneAt: beforeDone },
    { id: 'ronak', name: 'Ronak', date: '2026-10-30', time: '11:00', status: 'done', me: 21, tip: 0, doneAt: beforeDone },
    { id: 'nick', name: 'Nick Webb', date: '2026-11-03', time: '10:00', status: 'done', me: 15, tip: 0, doneAt: beforeDone },
    { id: 'hidi', name: 'Hidi', date: '2026-11-03', time: '15:00', status: 'done', me: 55, tip: 0, doneAt: beforeDone },
    { id: 'new1', name: 'June', date: '2026-11-12', time: '10:00', status: 'done', me: 204, tip: 0, doneAt: payAt + 86400000 },
    { id: 'mwqqpgzv7f6j', name: 'Kori', date: '2026-11-21', time: '15:00', status: 'confirmed', me: 40, tip: 0 }
  ];
  var pays = [{ id: 'p', amountCents: 26800, date: '2026-11-10', createdAt: payAt, voided: false }];
  var jobs = YS.allocateJobs(rows, pays);
  var split = YS.splitAtLastPayment(rows, pays);
  assert.strictEqual(jobs.byId.ronak.leftCents, 1300);
  assert.strictEqual(jobs.byId.nick.state, 'unpaid');
  assert.strictEqual(jobs.byId.hidi.state, 'unpaid');
  assert.strictEqual(split.beforeCents, 8300);
  assert.strictEqual(split.newCents, 20400);
  assert.strictEqual(split.totalCents, 28700);
  assert.ok(!jobs.byId.mwqqpgzv7f6j);
});

check('an edited self-booking price beats the service preset', function () {
  var req = { _id: 'req-ronak', name: 'Ronak', phone: '555-1111', service: "Men's Haircut", date: '2026-11-29', time: '10:00', price: 0, status: 'pending' };
  var hidi = { id: 'hidi', name: 'Hidi', phone: '555-0188', service: 'Color', date: '2026-12-01', time: '11:00', price: 80, status: 'done' };
  var ronak = { id: 'ronak', name: 'Ronak', phone: '(555) 1111', service: "Men's Haircut", date: '2026-11-29', time: '10:00', price: 35, status: 'confirmed', viaBooking: true };
  var rows = [hidi, ronak];
  assert.strictEqual(YS.priceShownForRequest(req, rows, 55, null, 0), 35);
  assert.strictEqual(rows[0].price, 80);
  assert.strictEqual(rows[1].price, 35);
  assert.strictEqual(YS.bookingForRequest(req, rows).id, 'ronak');
  assert.strictEqual(YS.priceShownForRequest(req, [hidi], 55, 35, 40), 35);
  assert.strictEqual(YS.priceShownForRequest(req, [], 55, null, 40), 40);
  assert.strictEqual(YS.priceShownForRequest(req, [], 55, null, 0), 55);
  var cancelled = { id: 'old', name: 'Ronak', phone: '555-1111', date: '2026-11-29', time: '10:00', price: 35, status: 'cancelled' };
  assert.strictEqual(YS.bookingForRequest(req, [cancelled]), null);
  assert.strictEqual(YS.priceShownForRequest(req, [cancelled], 55, null, 0), 55);
  assert.strictEqual(YS.splitCharge(YS.priceShownForRequest(req, rows, 55, null, 0), 60).me, 21);
  assert.strictEqual(YS.splitCharge(hidi.price, 60).me, 48);
  assert.notStrictEqual(YS.splitCharge(55, 60).me, 21);
});

check('a payment on the 4th covers the previous month once', function () {
  function done(id, name, date, me, tip, time) {
    return { id: id, name: name, date: date, time: time || '10:00', status: 'done', _src: 'appt', service: 'Cut', me: me, tip: tip || 0, charge: me };
  }
  var rows = [
    done('kori', 'Kori', '2026-10-02', 40, 0),
    done('june', 'June', '2026-11-03', 200, 12),
    { id: 'skip', name: 'Nia', date: '2026-11-20', time: '11:00', status: 'cancelled', _src: 'appt', service: 'Color', me: 40, tip: 0, charge: 40 },
    { id: 'booked', name: 'Omar', date: '2026-11-21', time: '12:00', status: 'confirmed', _src: 'appt', service: 'Cut', me: 30, tip: 0, charge: 30 },
    { id: 'miss', name: 'Leila', date: '2026-11-22', time: '13:00', status: 'noshow', _src: 'appt', service: 'Cut', me: 25, tip: 0, charge: 25 },
    done('dana', 'Dana', '2026-12-02', 10, 0, '09:00')
  ];
  var pays = [
    { id: 'oct', amountCents: 4000, date: '2026-10-05', method: 'cash', createdAt: 1, voided: false },
    { id: 'dec', amountCents: 21200, date: '2026-12-04', method: 'check', note: 'November', createdAt: 2, voided: false }
  ];
  var report = YS.monthlyStatements(rows, pays, { today: '2026-12-08', stylist: 'Shahbaz', salon: 'The Salon' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  var oct = mo('2026-10'), nov = mo('2026-11'), dec = mo('2026-12');
  assert.strictEqual(oct.status, 'paid');
  assert.strictEqual(oct.applied[0].id, 'oct');
  assert.strictEqual(oct.appliedCents, 4000);
  assert.strictEqual(oct.stillOwedCents, 0);
  assert.strictEqual(nov.servicesCents, 20000);
  assert.strictEqual(nov.tipsCents, 1200);
  assert.strictEqual(nov.owedCents, 21200);
  assert.strictEqual(nov.applied.length, 1);
  assert.strictEqual(nov.applied[0].id, 'dec');
  assert.strictEqual(nov.applied[0].appliedCents, 21200);
  assert.strictEqual(nov.stillOwedCents, 0);
  assert.strictEqual(nov.statusLabel, 'Fully paid');
  assert.strictEqual(nov.broughtForwardCents, 0);
  assert.strictEqual(nov.reference.map(function (r) { return r.statusLabel; }).sort().join(','), 'Cancelled,No-show,Not done');
  var text = YS.statementText(nov, { stylist: report.stylist, salon: report.salon });
  assert.ok(text.indexOf('June') >= 0);
  assert.ok(text.indexOf('Tips through the salon: $12.00') >= 0);
  assert.ok(text.indexOf('Owed for this month: $212.00') >= 0);
  assert.ok(text.indexOf('This month: Fully paid') >= 0);
  assert.ok(text.indexOf('November') >= 0);
  assert.ok(text.indexOf('Nia') >= 0 && text.indexOf('not counted') >= 0);
  assert.ok(text.indexOf('Dana') < 0);
  assert.strictEqual(dec.owedCents, 1000);
  assert.strictEqual(dec.appliedCents, 0);
  assert.strictEqual(dec.statusLabel, 'Unpaid');
  assert.strictEqual(dec.receivedNote.length, 1);
  assert.strictEqual(dec.receivedNote[0].amountCents, 21200);
  assert.strictEqual(dec.carriedOutCents, 1000);
  assert.strictEqual(report.dueCents, 1000);
  var appliedSum = 0;
  report.months.forEach(function (m) { appliedSum += m.appliedCents; });
  assert.strictEqual(appliedSum, 25200);
  pays.push({ id: 'void', amountCents: 99900, date: '2026-12-04', voided: true, createdAt: 3 });
  assert.strictEqual(YS.monthlyStatements(rows, pays, { today: '2026-12-08' }).dueCents, 1000);
});

check('a check bigger than the latest open month pays the oldest unfinished month first', function () {
  var early = new Date(2026, 10, 1).getTime();
  function job(id, name, date, me) {
    return { id: id, name: name, date: date, time: '10:00', status: 'done', _src: 'appt', service: 'Cut', me: me, tip: 0, charge: me, doneAt: early };
  }
  var rows = [job('oct', 'Oct Client', '2026-10-30', 100), job('nov', 'Nov Client', '2026-11-03', 50)];
  var pays = [{ id: 'dec4', amountCents: 12000, date: '2026-12-04', method: 'transfer', createdAt: early + 86400000 * 40, voided: false }];
  var report = YS.monthlyStatements(rows, pays, { today: '2026-12-04' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(mo('2026-10').status, 'paid');
  assert.strictEqual(mo('2026-10').stillOwedCents, 0);
  assert.strictEqual(mo('2026-11').status, 'partial');
  assert.strictEqual(mo('2026-11').stillOwedCents, 3000);
  assert.strictEqual(mo('2026-11').applied[0].amountCents, 12000);
  assert.ok(YS.statementText(mo('2026-11'), {}).indexOf('$20.00 of $120.00') < 0);
  assert.ok(YS.statementText(mo('2026-10'), {}).indexOf('$120.00') >= 0);
  assert.strictEqual(report.dueCents, 3000);
  assert.strictEqual(report.months[report.months.length - 1].carriedOutCents, report.dueCents);
});

check('monthly slices follow the existing before-then-oldest-date order', function () {
  var payAt = new Date(2026, 10, 10, 12).getTime();
  var early = new Date(2026, 10, 1, 9).getTime();
  var late = new Date(2026, 10, 12, 18).getTime();
  var rows = [
    { id: 'ronak', name: 'Ronak', date: '2026-10-30', time: '11:00', status: 'done', _src: 'appt', me: 21, tip: 0, charge: 21, doneAt: late },
    { id: 'nick', name: 'Nick', date: '2026-11-03', time: '10:00', status: 'done', _src: 'appt', me: 15, tip: 0, charge: 15, doneAt: early }
  ];
  var pays = [{ id: 'p', amountCents: 1500, date: '2026-11-10', createdAt: payAt, voided: false }];
  var jobs = YS.allocateJobs(rows, pays);
  var report = YS.monthlyStatements(rows, pays, { today: '2026-11-10' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(jobs.byId.nick.state, 'paid');
  assert.strictEqual(jobs.byId.nick.bucket, 'before');
  assert.strictEqual(jobs.byId.ronak.state, 'unpaid');
  assert.strictEqual(jobs.byId.ronak.bucket, 'new');
  assert.strictEqual(mo('2026-11').appliedCents, 0);
  assert.strictEqual(mo('2026-10').appliedCents, 1500);
  assert.strictEqual(mo('2026-10').stillOwedCents, 600);
  assert.strictEqual(mo('2026-11').broughtForwardCents, 600);
  assert.strictEqual(mo('2026-11').carriedOutCents, jobs.unpaidCents);
});

check('money past the last job is credit on the month it was received', function () {
  var rows = [{ id: 'a', name: 'A', date: '2026-09-02', status: 'done', me: 50, tip: 0, charge: 50, doneAt: 1 }];
  var pays = [{ id: 'p', amountCents: 8000, date: '2026-10-04', method: 'cash', createdAt: 2, voided: false }];
  var report = YS.monthlyStatements(rows, pays, { today: '2026-10-04' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(mo('2026-09').status, 'paid');
  assert.strictEqual(mo('2026-09').carriedOutCents, 0);
  assert.strictEqual(mo('2026-10').creditCents, 3000);
  assert.strictEqual(mo('2026-10').carriedOutCents, -3000);
  assert.strictEqual(report.dueCents, -3000);
  assert.strictEqual(report.months[report.months.length - 1].carriedOutCents, report.dueCents);
  assert.ok(YS.statementText(mo('2026-10'), {}).indexOf('Credit through this month: $30.00') >= 0);
});

check('a date span uses the same pay-toward figures as the month statement', function () {
  function done(id, name, date, me, tip) {
    return { id: id, name: name, date: date, time: '10:00', status: 'done', _src: 'appt', service: 'Cut', me: me, tip: tip || 0, charge: me, price: me };
  }
  var rows = [
    done('kori', 'Kori', '2026-10-02', 40, 0),
    done('june', 'June', '2026-11-03', 200, 12),
    { id: 'skip', name: 'Nia', date: '2026-11-20', time: '11:00', status: 'cancelled', _src: 'appt', service: 'Color', me: 40, tip: 0, charge: 40 },
    { id: 'booked', name: 'Omar', date: '2026-11-21', time: '12:00', status: 'confirmed', _src: 'appt', service: 'Cut', me: 30, tip: 0, charge: 30 },
    done('dana', 'Dana', '2026-12-02', 10, 0)
  ];
  var pays = [
    { id: 'oct', amountCents: 4000, date: '2026-10-05', method: 'cash', createdAt: 1, voided: false },
    { id: 'dec', amountCents: 21200, date: '2026-12-04', method: 'check', createdAt: 2, voided: false }
  ];
  var report = YS.monthlyStatements(rows, pays, { today: '2026-12-08' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  var nov = YS.periodTotals(rows, pays, '2026-11-01', '2026-11-30');
  assert.strictEqual(nov.jobs, 1);
  assert.strictEqual(nov.earnedCents, mo('2026-11').owedCents);
  assert.strictEqual(nov.paidTowardCents, mo('2026-11').appliedCents);
  assert.strictEqual(nov.stillOwedCents, mo('2026-11').stillOwedCents);
  assert.strictEqual(nov.receivedCents, 0);
  assert.strictEqual(nov.skipped, 2);
  assert.strictEqual(nov.shareCents, 20000);
  assert.strictEqual(nov.tipCents, 1200);
  var dec = YS.periodTotals(rows, pays, '2026-12-01', '2026-12-31');
  assert.strictEqual(dec.earnedCents, 1000);
  assert.strictEqual(dec.paidTowardCents, mo('2026-12').appliedCents);
  assert.strictEqual(dec.receivedCents, 21200);
  assert.strictEqual(dec.stillOwedCents, mo('2026-12').stillOwedCents);
  var all = YS.periodBreakdown(rows, pays, '', '');
  assert.strictEqual(all.totals.earnedCents, 4000 + 21200 + 1000);
  assert.strictEqual(all.totals.receivedCents, 4000 + 21200);
  assert.strictEqual(all.totals.stillOwedCents, all.months.reduce(function (s, m) { return s + m.totals.stillOwedCents; }, 0));
  var slice = YS.periodTotals(rows, pays, '2026-11-03', '2026-11-03');
  assert.strictEqual(slice.jobs, 1);
  assert.strictEqual(slice.earnedCents, 21200);
  assert.strictEqual(slice.paidTowardCents, 21200);
});

check('a month shows its own work, the unpaid part from before, and the full check', function () {
  function done(id, name, date, me, tip) {
    return { id: id, name: name, date: date, time: '10:00', status: 'done', _src: 'appt', service: 'Cut', me: me, tip: tip || 0, charge: me };
  }
  var rows = [
    done('sep', 'September', '2026-09-10', 461, 0),
    done('oct', 'October', '2026-10-08', 281, 0),
    done('nov', 'November', '2026-11-12', 316, 5),
    done('dec', 'December', '2026-12-02', 27, 0)
  ];
  var pays = [
    { id: 'base', amountCents: 46100, date: '2026-09-19', method: 'check', createdAt: 1, voided: false },
    { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 2, voided: false },
    { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', createdAt: 3, voided: false }
  ];
  var report = YS.monthlyStatements(rows, pays, { today: '2026-12-09' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(mo('2026-10').status, 'partial');
  assert.strictEqual(mo('2026-10').statusLabel, 'Partly paid');
  assert.strictEqual(mo('2026-10').appliedCents, 26800);
  assert.strictEqual(mo('2026-10').stillOwedCents, 1300);
  assert.strictEqual(mo('2026-11').appliedCents, 21200);
  assert.strictEqual(mo('2026-11').applied[0].amountCents, 21200);
  assert.strictEqual(mo('2026-11').applied[0].earlierCents, 0);
  assert.strictEqual(mo('2026-11').stillOwedCents, 10900);
  assert.strictEqual(mo('2026-12').stillOwedCents, 2700);
  assert.strictEqual(report.dueCents, 14900);
  var sheet = YS.payCycles(rows, pays, { today: '2026-12-09', report: report });
  function cy(ym) { return sheet.months.filter(function (m) { return m.ym === ym; })[0]; }
  var oct = cy('2026-10'), nov = cy('2026-11'), dec = cy('2026-12');
  assert.strictEqual(oct.workCents, 28100);
  assert.strictEqual(oct.carryInCents, 0);
  assert.strictEqual(oct.payments.length, 1);
  assert.strictEqual(oct.payments[0].amountCents, 26800);
  assert.strictEqual(oct.payments[0].date, '2026-11-03');
  assert.strictEqual(oct.stillOwedCents, 1300);
  assert.strictEqual(oct.clearedLaterCents, 0);
  assert.strictEqual(nov.workCents, 32100);
  assert.strictEqual(nov.carryInCents, 1300);
  assert.strictEqual(nov.carryFrom, 'October 2026');
  assert.strictEqual(nov.payments.length, 1);
  assert.strictEqual(nov.payments[0].amountCents, 21200);
  assert.strictEqual(nov.payments[0].date, '2026-12-04');
  assert.strictEqual(nov.stillOwedCents, 10900);
  assert.strictEqual(dec.inProgress, true);
  assert.strictEqual(dec.workCents, 2700);
  assert.strictEqual(dec.carryInCents, 0);
  assert.strictEqual(sheet.dueNowCents, 12200);
  assert.strictEqual(nov.jobs[0].tipCents, 500);
  var plain = YS.finishedMonthsDue(rows, pays, { today: '2026-12-09' });
  assert.strictEqual(plain.dueCents, 12200);
  var noTip = rows.map(function (r) { return r.id === 'nov' ? Object.assign({}, r, { tip: 0 }) : r; });
  var sent = YS.finishedMonthsDue(noTip, pays, { today: '2026-12-09' });
  assert.strictEqual(sent.earnedCents, 46100 + 28100 + 31600);
  assert.strictEqual(sent.paidCents, 46100 + 26800 + 21200);
  assert.strictEqual(sent.dueCents, 11700);
  var plainSheet = YS.monthlyStatements(noTip, pays, { today: '2026-12-09' });
  function plainMo(ym) { return plainSheet.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(plainMo('2026-10').statusLabel, 'Partly paid');
  assert.strictEqual(plainMo('2026-10').stillOwedCents, 1300);
  assert.strictEqual(plainMo('2026-11').appliedCents, 21200);
  assert.strictEqual(plainMo('2026-11').stillOwedCents, 10400);
  assert.ok(YS.statementText(plainMo('2026-11'), {}).indexOf('$199.00') < 0);
  assert.strictEqual(plainMo('2026-10').stillOwedCents + plainMo('2026-11').stillOwedCents, sent.dueCents);
});

check('a tip he left off the salon statement is not owed, and the $117 payment clears October and November', function () {
  function done(id, name, date, me, tip, extra) {
    return Object.assign({ id: id, name: name, date: date, time: '10:00', status: 'done', _src: 'appt', service: 'Cut', me: me, tip: tip || 0, charge: me }, extra || {});
  }
  var rows = [
    done('sep', 'September', '2026-09-10', 461, 0),
    done('oct', 'October', '2026-10-08', 281, 0),
    done('nov', 'Ronak', '2026-11-29', 316, 5, { tipLeftOffStatement: true }),
    done('dec', 'December', '2026-12-02', 27, 0)
  ];
  var pays = [
    { id: 'base', amountCents: 46100, date: '2026-09-19', method: 'check', createdAt: 1, voided: false },
    { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 2, voided: false },
    { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', createdAt: 3, voided: false }
  ];
  assert.strictEqual(YS.salonOwedTipCents(rows[2]), 0);
  assert.strictEqual(YS.centsOf(rows[2].tip), 500);
  var due = YS.finishedMonthsDue(rows, pays, { today: '2026-12-11' });
  assert.strictEqual(due.dueCents, 11700);
  var report = YS.monthlyStatements(rows, pays, { today: '2026-12-11' });
  function mo(ym) { return report.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(mo('2026-10').stillOwedCents, 1300);
  assert.strictEqual(mo('2026-11').stillOwedCents, 10400);
  assert.strictEqual(mo('2026-11').confirmed[0].tipCents, 0);
  var counted = rows.map(function (r) { return r.id === 'nov' ? Object.assign({}, r, { tipLeftOffStatement: false }) : r; });
  assert.strictEqual(YS.finishedMonthsDue(counted, pays, { today: '2026-12-11' }).dueCents, 12200);
  var paid = pays.concat([{ id: 'dec11', amountCents: 11700, date: '2026-12-11', method: 'check', createdAt: 4, voided: false }]);
  assert.strictEqual(YS.finishedMonthsDue(rows, paid, { today: '2026-12-11' }).dueCents, 0);
  var after = YS.monthlyStatements(rows, paid, { today: '2026-12-11' });
  function afterMo(ym) { return after.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(afterMo('2026-10').stillOwedCents, 0);
  assert.strictEqual(afterMo('2026-11').stillOwedCents, 0);
  assert.strictEqual(afterMo('2026-11').statusLabel, 'Fully paid');
  assert.ok(afterMo('2026-10').applied.every(function (p) { return p.date !== '2026-12-04'; }));
  assert.ok(afterMo('2026-11').applied.some(function (p) { return p.date === '2026-12-04' && p.amountCents === 21200; }));
  assert.ok(afterMo('2026-10').applied.some(function (p) { return p.date === '2026-12-11' && p.amountCents === 11700; }));
  assert.ok(afterMo('2026-11').applied.some(function (p) { return p.date === '2026-12-11' && p.amountCents === 11700; }));
  assert.ok(YS.statementText(afterMo('2026-11'), {}).indexOf('$104.00 of $117.00') < 0);
  assert.ok(YS.statementText(afterMo('2026-10'), {}).indexOf('$13.00 of $117.00') < 0);
  var countedAfter = YS.monthlyStatements(counted, paid, { today: '2026-12-11' });
  assert.strictEqual(countedAfter.months.filter(function (m) { return m.ym === '2026-10'; })[0].stillOwedCents, 0);
  assert.strictEqual(countedAfter.months.filter(function (m) { return m.ym === '2026-11'; })[0].stillOwedCents, 500);
});

check('an old earnings copy does not put a tip back on a visit he already cleared', function () {
  var appt = { id: 'ronak', name: 'Ronak', date: '2026-11-29', time: '10:00', tip: 0, me: 21, status: 'done', _src: 'appt' };
  var staleSameId = { id: 'ronak', name: 'Ronak', date: '2026-11-29', time: '10:00', tip: 5, me: 21 };
  var staleOtherId = { id: 'earn-ronak', name: 'Ronak', date: '2026-11-29', time: '10:00', tip: 5, me: 21 };
  var other = { id: 'kori', name: 'Kori', date: '2026-11-21', time: '11:00', tip: 0, me: 21, status: 'done', _src: 'appt' };
  var earnOnly = { id: 'log', name: 'Nick', date: '2026-11-03', time: '09:00', tip: 5, me: 15 };
  function tips(rows) { return rows.map(function (r) { return r.name + ':' + r.tip; }).sort(); }
  assert.deepStrictEqual(tips(YS.mergeVisitLists([staleSameId, earnOnly], [appt, other])), ['Kori:0', 'Nick:5', 'Ronak:0']);
  assert.deepStrictEqual(tips(YS.mergeVisitLists([staleOtherId], [appt])), ['Ronak:0']);
  var noTime = { id: 'old', name: 'Ronak', date: '2026-10-30', tip: 5, me: 21 };
  var oct = { id: 'oct', name: 'Ronak', date: '2026-10-30', time: '14:00', tip: 0, me: 21, status: 'done', _src: 'appt' };
  assert.deepStrictEqual(tips(YS.mergeVisitLists([noTime], [oct])), ['Ronak:0']);
  var morning = { id: 'am', name: 'Ronak', date: '2026-11-29', time: '09:00', tip: 0, me: 21, status: 'done', _src: 'appt' };
  var afternoon = { id: 'pm', name: 'Ronak', date: '2026-11-29', time: '15:00', tip: 0, me: 21, status: 'done', _src: 'appt' };
  var extra = { id: 'extra', name: 'Ronak', date: '2026-11-29', tip: 5, me: 21 };
  assert.strictEqual(YS.mergeVisitLists([extra], [morning, afternoon]).length, 3);
  var kept = YS.mergeVisitLists([staleOtherId], [appt]);
  assert.strictEqual(YS.salonOwedTipCents(kept[0]), 0);
  assert.strictEqual(YS.finishedMonthsDue(kept, [], { today: '2026-12-11' }).dueCents, 2100);
});

check('each month card still owes what is left after oldest-first payments', function () {
  function done(id, name, date, me) {
    return { id: id, name: name, date: date, time: '10:00', status: 'done', _src: 'appt', me: me, tip: 0, charge: me };
  }
  var rows = [
    done('oct', 'October', '2026-10-08', 281),
    done('nov', 'November', '2026-11-09', 316),
    done('dec', 'December', '2026-12-02', 27)
  ];
  var pays = [
    { id: 'nov3', amountCents: 26800, date: '2026-11-03', method: 'check', createdAt: 1, voided: false },
    { id: 'dec4', amountCents: 21200, date: '2026-12-04', method: 'check', createdAt: 2, voided: false },
    { id: 'dec11', amountCents: 11700, date: '2026-12-11', method: 'cash', createdAt: 3, voided: false }
  ];
  var sheet = YS.payCycles(rows, pays, { today: '2026-12-12' });
  function mo(ym) { return sheet.months.filter(function (m) { return m.ym === ym; })[0]; }
  assert.strictEqual(mo('2026-12').workCents, 2700);
  assert.strictEqual(mo('2026-12').stillOwedCents, 2700);
  assert.strictEqual(mo('2026-11').workCents, 31600);
  assert.strictEqual(mo('2026-11').stillOwedCents, 0);
  assert.strictEqual(mo('2026-10').workCents, 28100);
  assert.strictEqual(mo('2026-10').stillOwedCents, 0);
  var tipped = done('novtip', 'Ronak', '2026-11-29', 0);
  tipped.tip = 5;
  tipped.tipLeftOffStatement = true;
  var withOff = rows.concat([tipped]);
  var off = YS.payCycles(withOff, pays, { today: '2026-12-12' });
  assert.strictEqual(off.months.filter(function (m) { return m.ym === '2026-11'; })[0].stillOwedCents, 0);
});

if (failed) {
  console.error('\n' + failed + ' failed');
  process.exit(1);
}
console.log('\nall checks passed' + (process.env.TZ ? ' (TZ=' + process.env.TZ + ')' : ''));
