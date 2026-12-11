/* Shared settlement rules for Your Salon (Earnings + Appointments).
   No secrets, no network. Loaded by app.html and appt.html; tested by yoursalon-settle.test.js.

   Data compatibility:
   - Appointments (ap_appts, tagged _src:'appt' once Earnings merges them) count toward
     what the salon owes only when status is exactly 'done'. Confirmed, cancelled,
     no-show, and a missing status (the Appointments room treats that as confirmed)
     do not count.
   - Earnings' own log (cp_appts) has no scheduling status. Those rows were typed in
     as finished charges, so a blank status still counts. An explicit status, if one
     is ever stored, is honored the same way.
*/
(function (root) {
  'use strict';

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function localYMD(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* "Thu 30 Oct", or "Tue 3 Nov 2026" when withYear is set. Local noon, not UTC. */
  function dateSpoken(ymdStr, withYear) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymdStr || ''))) return '';
    var p = String(ymdStr).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
    var wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
    var mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    var s = wd + ' ' + d.getDate() + ' ' + mo;
    return withYear ? (s + ' ' + d.getFullYear()) : s;
  }

  function daysBeforeToday(ymdStr, todayYmd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymdStr || ''))) return 0;
    todayYmd = todayYmd || localYMD(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(todayYmd))) return 0;
    var a = String(ymdStr).split('-');
    var b = String(todayYmd).split('-');
    var da = new Date(+a[0], +a[1] - 1, +a[2], 12, 0, 0);
    var db = new Date(+b[0], +b[1] - 1, +b[2], 12, 0, 0);
    return Math.round((db.getTime() - da.getTime()) / 86400000);
  }

  /* Main Add uses today. A day-cell tap keeps that day. */
  function defaultAddDate(fromCell, cellDay, todayYmd) {
    if (fromCell && /^\d{4}-\d{2}-\d{2}$/.test(String(cellDay || ''))) return cellDay;
    return todayYmd;
  }

  function needsPastDateConfirm(isNew, ymdStr, todayYmd) {
    return !!isNew && daysBeforeToday(ymdStr, todayYmd) > 1;
  }

  function localYM(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }

  /* Sunday 00:00:00 local. Earnings' week filter used to keep the current clock time,
     so Sunday bookings fell out of "this week" after noon. */
  function startOfLocalWeek(d) {
    d = d || new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay(), 0, 0, 0, 0);
  }

  function centsOf(dollars) {
    var n = +dollars;
    if (!isFinite(n)) n = 0;
    return Math.round(n * 100);
  }

  /* He marks this himself. The tip stays on the visit. It is not part of
     what the salon owes on a statement, a proof, or an invoice. */
  function tipLeftOffStatement(rec) {
    if (!rec) return false;
    var v = rec.tipLeftOffStatement;
    return v === true || v === 1 || v === 'yes';
  }

  function salonOwedTipCents(rec) {
    if (tipLeftOffStatement(rec)) return 0;
    return centsOf(rec && rec.tip);
  }

  function visitNameKey(rec) {
    return String(rec && rec.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }
  function visitTimeKey(rec) {
    var hm = String(rec && rec.time || '').match(/^(\d{1,2}):(\d{2})/);
    if (!hm) return '';
    return ('0' + hm[1]).slice(-2) + ':' + hm[2];
  }
  /* Appointments is the visit he edits. Earnings also keeps its own log.
     When both describe the same visit, the appointment tip is the one that
     counts. The earnings copy is left in storage and is not added again. */
  function mergeVisitLists(earnRows, apptRows) {
    var earn = earnRows || [];
    var appts = apptRows || [];
    var byId = {};
    var byWhen = {};
    var byDay = {};
    appts.forEach(function (r) {
      if (!r) return;
      if (r.id != null && r.id !== '') byId[String(r.id)] = r;
      var name = visitNameKey(r);
      var date = String(r.date || '');
      if (!name || !date) return;
      var day = name + '|' + date;
      byDay[day] = (byDay[day] || 0) + 1;
      var time = visitTimeKey(r);
      if (time) byWhen[day + '|' + time] = r;
    });
    var out = [];
    earn.forEach(function (r) {
      if (!r) return;
      var id = r.id != null && r.id !== '' ? String(r.id) : '';
      if (id && byId[id]) return;
      var name = visitNameKey(r);
      var date = String(r.date || '');
      var day = name && date ? name + '|' + date : '';
      var time = visitTimeKey(r);
      if (day && time && byWhen[day + '|' + time]) return;
      if (day && !time && byDay[day] === 1) return;
      out.push(r);
    });
    appts.forEach(function (r) { if (r) out.push(r); });
    return out;
  }

  function addMoney(a, b) {
    return (centsOf(a) + centsOf(b)) / 100;
  }

  /* Stylist share is rounded to the cent. Salon share is the remainder,
     so the two always add up to the charge. mePct is 0–100 (60 means 60%). */
  function splitCharge(chargeDollars, mePct) {
    var chargeC = centsOf(chargeDollars);
    var pct = +mePct;
    if (!isFinite(pct)) pct = 60;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    var meC = Math.round(chargeC * pct / 100);
    var salonC = chargeC - meC;
    return {
      chargeC: chargeC,
      meC: meC,
      salonC: salonC,
      charge: chargeC / 100,
      me: meC / 100,
      salon: salonC / 100
    };
  }

  function isSchedulingRecord(rec) {
    if (!rec || typeof rec !== 'object') return false;
    if (rec._src === 'appt') return true;
    if (rec._src) return false;
    var st = rec.status == null ? '' : String(rec.status);
    var hasCharge = rec.charge != null && rec.charge !== '';
    var hasPrice = rec.price != null && rec.price !== '';
    if (!st && hasCharge && !hasPrice) return false;
    if (st) return true;
    if (hasPrice && !hasCharge) return true;
    return false;
  }

  function countsTowardOwed(rec) {
    if (!rec) return false;
    var st = rec.status == null ? '' : String(rec.status).toLowerCase();
    if (isSchedulingRecord(rec)) return st === 'done';
    if (!st) return true;
    return st === 'done';
  }

  /* Local instant when a booking is "over".
     No clock time: the calendar day has to finish.
     A duration: the booked window has to finish, so a client still in the chair
     is not listed as forgotten. No duration: the start time is enough. */
  function visitEndMs(rec) {
    if (!rec || !rec.date) return null;
    var p = String(rec.date).split('-');
    if (p.length < 3) return null;
    var y = +p[0], mo = +p[1], da = +p[2];
    if (!isFinite(y) || !isFinite(mo) || !isFinite(da) || mo < 1 || mo > 12 || da < 1 || da > 31) return null;
    var hm = String(rec.time || '').match(/^(\d{1,2}):(\d{2})/);
    if (!hm) return new Date(y, mo - 1, da + 1, 0, 0, 0, 0).getTime();
    var hh = +hm[1], mm = +hm[2];
    if (hh > 23 || mm > 59) return null;
    var start = new Date(y, mo - 1, da, hh, mm, 0, 0).getTime();
    var dur = +rec.dur;
    if (isFinite(dur) && dur > 0) return start + Math.round(dur) * 60000;
    return start;
  }

  function needsClosing(rec, now) {
    if (!isSchedulingRecord(rec)) return false;
    var st = rec.status == null || rec.status === '' ? 'confirmed' : String(rec.status).toLowerCase();
    if (st !== 'confirmed') return false;
    var endMs = visitEndMs(rec);
    if (endMs == null) return false;
    now = now || new Date();
    return now.getTime() >= endMs;
  }

  /* Freeze the split that applies to this charge. A record that already has
     splitFrozen keeps that percent; the cents are refreshed from the current
     charge so a price correction stays on the old rate. */
  function applyFrozenSplit(rec, currentPct, chargeKey) {
    if (!rec || typeof rec !== 'object') return rec;
    var charge = chargeKey ? +rec[chargeKey] : NaN;
    if (!isFinite(charge)) charge = +rec.charge;
    if (!isFinite(charge)) charge = +rec.price;
    if (!isFinite(charge)) charge = 0;
    var sticky = rec.splitFrozen && rec.splitPct != null && isFinite(+rec.splitPct);
    var pct = sticky ? +rec.splitPct : +currentPct;
    if (!isFinite(pct)) pct = 60;
    var parts = splitCharge(charge, pct);
    var out = {};
    var k;
    for (k in rec) if (Object.prototype.hasOwnProperty.call(rec, k)) out[k] = rec[k];
    out.splitPct = pct;
    out.splitFrozen = true;
    out.chargeCents = parts.chargeC;
    out.meCents = parts.meC;
    out.salonCents = parts.salonC;
    out.tipCents = centsOf(rec.tip);
    return out;
  }

  function owedCentsForRows(rows) {
    var c = 0;
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a)) return;
      c += centsOf(a.me) + salonOwedTipCents(a);
    });
    return c;
  }

  function sumPaymentCents(payments, opts) {
    opts = opts || {};
    var c = 0;
    (payments || []).forEach(function (p) {
      if (!p) return;
      if (!opts.includeVoid && p.voided) return;
      var ds = String(p.date || '');
      if (opts.from && ds < opts.from) return;
      if (opts.to && ds > opts.to) return;
      var n = Math.round(+p.amountCents);
      if (!isFinite(n)) return;
      c += n;
    });
    return c;
  }

  function runningBalance(owedC, payments) {
    var owed = Math.round(+owedC);
    if (!isFinite(owed)) owed = 0;
    var paid = sumPaymentCents(payments);
    return { owedCents: owed, paidCents: paid, dueCents: owed - paid };
  }

  /* Settlements group finished work so an old unpaid balance is not mixed
     with new visits. Membership is the id list saved at close. Appointments
     and payments are not rewritten. Allocation is recomputed from those lists. */
  function activeSettlements(settlements) {
    return (settlements || []).filter(function (s) { return s && !s.undone; }).slice().sort(function (a, b) {
      var d = String(a.endDate || '').localeCompare(String(b.endDate || ''));
      if (d) return d;
      var c = (+a.closedAt || 0) - (+b.closedAt || 0);
      if (c) return c;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
  }

  function claimedSettlementIds(settlements) {
    var map = {};
    activeSettlements(settlements).forEach(function (s) {
      (s.ids || []).forEach(function (id) { map[String(id)] = String(s.id); });
    });
    return map;
  }

  function planCloseSettlement(rows, settlements, endDate, now) {
    now = now || Date.now();
    endDate = endDate || localYMD(new Date(now));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(endDate))) return { ok: false, reason: 'date' };
    var claimed = claimedSettlementIds(settlements);
    var picked = [];
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a) || a.id == null || a.id === '') return;
      if (claimed[String(a.id)]) return;
      var ds = String(a.date || '');
      if (ds && ds > endDate) return;
      picked.push(a);
    });
    if (!picked.length) return { ok: false, reason: 'empty' };
    var dates = picked.map(function (a) { return String(a.date || ''); }).filter(Boolean).sort();
    var owed = owedCentsForRows(picked);
    return {
      ok: true,
      settlement: {
        id: 'set-' + String(endDate).replace(/-/g, '') + '-' + now.toString(36),
        startDate: dates.length ? dates[0] : endDate,
        endDate: endDate,
        owedCents: owed,
        closedAt: now,
        createdAt: now,
        updatedAt: now,
        undone: false,
        undoneAt: null,
        ids: picked.map(function (a) { return String(a.id); })
      }
    };
  }

  function latestSettlement(settlements) {
    var list = activeSettlements(settlements);
    return list.length ? list[list.length - 1] : null;
  }

  function paymentBlocksUndo(payment, settlement) {
    if (!payment || payment.voided || !settlement) return false;
    var closed = +settlement.closedAt || 0;
    var created = +payment.createdAt;
    if (isFinite(created) && created > 0) return created > closed;
    return String(payment.date || '') > localYMD(new Date(closed));
  }

  function canUndoSettlement(settlements, payments) {
    var last = latestSettlement(settlements);
    if (!last) return { ok: false, reason: 'none', settlement: null };
    var blocked = (payments || []).some(function (p) { return paymentBlocksUndo(p, last); });
    if (blocked) return { ok: false, reason: 'payment', settlement: last };
    return { ok: true, reason: '', settlement: last };
  }

  function undoSettlementRecord(settlement, now) {
    now = now || Date.now();
    var out = {};
    var k;
    for (k in settlement) if (Object.prototype.hasOwnProperty.call(settlement, k)) out[k] = settlement[k];
    out.undone = true;
    out.undoneAt = now;
    out.updatedAt = now;
    return out;
  }

  function settlementStatus(paid, remaining) {
    if (remaining <= 0) return 'Paid';
    if (paid > 0) return 'Partly paid';
    return 'Unpaid';
  }

  /* Oldest settlement is filled first. Leftover pays the open period.
     Anything beyond that is credit. Nothing is written back onto payments. */
  function allocateSettlements(rows, settlements, payments) {
    var claimed = claimedSettlementIds(settlements);
    var pool = sumPaymentCents(payments);
    var lines = activeSettlements(settlements).map(function (s) {
      var members = (rows || []).filter(function (a) {
        return countsTowardOwed(a) && a.id != null && claimed[String(a.id)] === String(s.id);
      });
      var owed = owedCentsForRows(members);
      return {
        id: s.id,
        startDate: s.startDate || '',
        endDate: s.endDate || '',
        closedAt: s.closedAt || 0,
        owedCents: owed,
        snapshotCents: Math.round(+s.owedCents) || 0,
        paidCents: 0,
        remainingCents: owed,
        status: 'Unpaid'
      };
    });
    lines.forEach(function (line) {
      var take = Math.min(Math.max(pool, 0), line.owedCents);
      line.paidCents = take;
      line.remainingCents = line.owedCents - take;
      line.status = settlementStatus(line.paidCents, line.remainingCents);
      pool -= take;
    });
    var currentRows = (rows || []).filter(function (a) {
      return countsTowardOwed(a) && (a.id == null || a.id === '' || !claimed[String(a.id)]);
    });
    var currentOwed = owedCentsForRows(currentRows);
    if (pool < 0) pool = 0;
    var applied = Math.min(pool, currentOwed);
    var credit = pool - currentOwed;
    if (credit < 0) credit = 0;
    var pastRemaining = 0;
    var pastOwed = 0;
    lines.forEach(function (line) {
      pastRemaining += line.remainingCents;
      pastOwed += line.owedCents;
    });
    var totalOwed = pastOwed + currentOwed;
    var paid = sumPaymentCents(payments);
    return {
      settlements: lines,
      pastRemainingCents: pastRemaining,
      current: {
        owedCents: currentOwed,
        paidCents: applied,
        remainingCents: currentOwed - applied
      },
      creditCents: credit,
      dueCents: totalOwed - paid,
      owedCents: totalOwed,
      paidCents: paid
    };
  }

  function mergeSettlementLists(a, b) {
    var byId = {};
    function take(list) {
      (list || []).forEach(function (r) {
        if (!r || r.id == null) return;
        var id = String(r.id);
        var prev = byId[id];
        if (!prev) { byId[id] = r; return; }
        var pt = +prev.updatedAt || +prev.closedAt || 0;
        var rt = +r.updatedAt || +r.closedAt || 0;
        if (rt > pt) byId[id] = r;
        else if (rt === pt && r.undone && !prev.undone) byId[id] = r;
      });
    }
    take(a);
    take(b);
    return Object.keys(byId).map(function (id) { return byId[id]; }).sort(function (x, y) {
      var d = String(x.endDate || '').localeCompare(String(y.endDate || ''));
      if (d) return d;
      return (+x.closedAt || 0) - (+y.closedAt || 0);
    });
  }

  /* Latest payment the salon actually made. Voided rows do not count.
     A payment with no clock time sorts as the end of its calendar day. */
  function paymentMoment(p) {
    if (!p) return 0;
    var created = +p.createdAt;
    if (isFinite(created) && created > 0) return created;
    var pds = String(p.date || '').split('-');
    if (pds.length >= 3 && +pds[0] && +pds[1] && +pds[2]) {
      return new Date(+pds[0], +pds[1] - 1, +pds[2], 23, 59, 59).getTime();
    }
    return 0;
  }

  function latestLivePayment(payments) {
    var best = null;
    (payments || []).forEach(function (p) {
      if (!p || p.voided) return;
      if (!best || paymentMoment(p) > paymentMoment(best) || (paymentMoment(p) === paymentMoment(best) && String(p.id || '') > String(best.id || ''))) best = p;
    });
    return best;
  }

  /* Latest time a visit was marked Done, from status-change events. */
  function doneMillisFromEvents(events) {
    var map = {};
    (events || []).forEach(function (e) {
      if (!e || e.entityId == null || e.entityId === '') return;
      if (e.type !== 'status.change' || !e.after || String(e.after.status || '').toLowerCase() !== 'done') return;
      var at = +e.at;
      if (!isFinite(at) || at <= 0) return;
      var id = String(e.entityId);
      if (!map[id] || at >= map[id]) map[id] = at;
    });
    return map;
  }

  function doneMillisForRow(row, map) {
    if (row && row.doneAt != null && isFinite(+row.doneAt) && +row.doneAt > 0) return +row.doneAt;
    if (row && row.id != null && map && map[String(row.id)]) return map[String(row.id)];
    return null;
  }

  /* A visit is new work when it was marked Done after the latest payment.
     No clock time: compare calendar dates, and the payment's own day counts as before.
     Visits already inside a closed settlement stay in the before pile. */
  function isNewSinceLastPayment(row, payment, doneMs, inSettlement) {
    if (inSettlement || !payment) return false;
    var payAt = +payment.createdAt;
    var payDate = String(payment.date || '');
    if (doneMs != null) {
      if (isFinite(payAt) && payAt > 0) return doneMs > payAt;
      return localYMD(new Date(doneMs)) > payDate;
    }
    var ds = String(row && row.date || '');
    if (!ds || !payDate) return false;
    return ds > payDate;
  }

  function splitAtLastPayment(rows, payments, opts) {
    opts = opts || {};
    var doneMap = doneMillisFromEvents(opts.events);
    var latest = latestLivePayment(payments);
    var claimed = claimedSettlementIds(opts.settlements || []);
    var beforeOwed = 0;
    var newOwed = 0;
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a)) return;
      var cents = centsOf(a.me) + salonOwedTipCents(a);
      var inSettlement = a && a.id != null && !!claimed[String(a.id)];
      var doneMs = doneMillisForRow(a, doneMap);
      if (isNewSinceLastPayment(a, latest, doneMs, inSettlement)) newOwed += cents;
      else beforeOwed += cents;
    });
    var paid = sumPaymentCents(payments);
    var beforeRem = Math.max(0, beforeOwed - paid);
    var over = Math.max(0, paid - beforeOwed);
    var newRem = newOwed - over;
    return {
      hasPayments: !!latest,
      beforeCents: beforeRem,
      newCents: newRem,
      beforeOwedCents: beforeOwed,
      newOwedCents: newOwed,
      totalCents: beforeRem + newRem,
      paidCents: paid
    };
  }

  /* Same order allocateJobs pays in. Before the last payment, then after it.
     Inside a group: job date, start time, Done time, id. */
  function owedJobsInPayOrder(rows, payments, opts) {
    opts = opts || {};
    var doneMap = doneMillisFromEvents(opts.events);
    var latest = latestLivePayment(payments);
    var claimed = claimedSettlementIds(opts.settlements || []);
    var jobs = [];
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a) || !a || a.id == null || a.id === '') return;
      var inSettlement = !!claimed[String(a.id)];
      var doneMs = doneMillisForRow(a, doneMap);
      jobs.push({
        id: String(a.id),
        owedCents: centsOf(a.me) + salonOwedTipCents(a),
        isNew: isNewSinceLastPayment(a, latest, doneMs, inSettlement),
        inSettlement: inSettlement,
        doneMs: doneMs,
        date: String(a.date || ''),
        time: String(a.time || '')
      });
    });
    jobs.sort(function (a, b) {
      if (a.isNew !== b.isNew) return a.isNew ? 1 : -1;
      var d = a.date.localeCompare(b.date);
      if (d) return d;
      var t = a.time.localeCompare(b.time);
      if (t) return t;
      if (a.doneMs != null && b.doneMs != null && a.doneMs !== b.doneMs) return a.doneMs - b.doneMs;
      if (a.doneMs != null && b.doneMs == null) return -1;
      if (a.doneMs == null && b.doneMs != null) return 1;
      return a.id.localeCompare(b.id);
    });
    return jobs;
  }

  /* Payments cover finished visits oldest job date first, inside each group:
     work from before the last payment, then work from after it. Inside a
     group the order is job date, then start time, then when it was marked
     Done, then id. Which group a visit is in still follows when it was marked
     Done, not the job date. A visit the payment only partly covers stays
     unpaid, with the remainder on that visit. Nothing is stored. */
  function allocateJobs(rows, payments, opts) {
    var jobs = owedJobsInPayOrder(rows, payments, opts);
    var pool = sumPaymentCents(payments);
    var byId = {};
    var unpaidBefore = 0;
    var unpaidNew = 0;
    jobs.forEach(function (job) {
      var cover = Math.min(Math.max(pool, 0), job.owedCents);
      var left = job.owedCents - cover;
      pool -= cover;
      var state = left === 0 ? 'paid' : (cover > 0 ? 'partial' : 'unpaid');
      byId[job.id] = {
        id: job.id,
        owedCents: job.owedCents,
        paidCents: cover,
        leftCents: left,
        state: state,
        bucket: job.isNew ? 'new' : 'before'
      };
      if (left > 0) {
        if (job.isNew) unpaidNew += left;
        else unpaidBefore += left;
      }
    });
    return {
      byId: byId,
      unpaidBeforeCents: unpaidBefore,
      unpaidNewCents: unpaidNew,
      unpaidCents: unpaidBefore + unpaidNew
    };
  }

  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function monthKeyOf(dateStr) {
    var s = String(dateStr || '');
    return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : '';
  }

  function monthTitle(ym) {
    if (ym === 'undated') return 'Undated';
    if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return String(ym || '');
    var p = String(ym).split('-');
    return MONTH_NAMES[+p[1] - 1] + ' ' + p[0];
  }

  function shiftMonth(ym, n) {
    var p = String(ym || '').split('-');
    if (p.length < 2) return '';
    var d = new Date(+p[0], (+p[1] - 1) + n, 1);
    if (!isFinite(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }

  function methodName(m) {
    var key = String(m || '').toLowerCase();
    if (key === 'cash') return 'Cash';
    if (key === 'check') return 'Check';
    if (key === 'transfer') return 'Transfer';
    if (key === 'other') return 'Other';
    return m ? String(m) : 'Payment';
  }

  function refStatusLabel(rec) {
    var st = String(rec && rec.status || '').toLowerCase();
    if (st === 'cancelled') return 'Cancelled';
    if (st === 'noshow' || st === 'no-show') return 'No-show';
    return 'Not done';
  }

  function monthPayStatus(owed, applied, left) {
    if (owed <= 0) return 'none';
    if (left <= 0) return 'paid';
    if (applied > 0) return 'partial';
    return 'unpaid';
  }

  function monthStatusLabel(status) {
    if (status === 'paid') return 'Fully paid';
    if (status === 'partial') return 'Partly paid';
    if (status === 'unpaid') return 'Unpaid';
    return 'No confirmed work';
  }

  function moneyPlain(cents) {
    var n = Math.round(+cents || 0);
    var sign = n < 0 ? '-' : '';
    var abs = Math.abs(n);
    return sign + '$' + (Math.floor(abs / 100)) + '.' + pad2(abs % 100);
  }

  /* A check that fits in the latest earlier month pays only that month, so the
     Dec 4 check stays on November and does not close October. A later check
     that is larger than what that latest month still owes is a catch-up: it
     pays the oldest unfinished work first. A check dated in the same month as
     the only open work pays that month. Anything still left is credit. */
  function payLatestMonth(rows, payments) {
    var jobs = [];
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a)) return;
      var id = a.id == null || a.id === '' ? '' : String(a.id);
      if (!id || jobs.some(function (j) { return j.id === id; })) return;
      jobs.push({
        id: id,
        date: String(a.date || ''),
        time: String(a.time || ''),
        ym: monthKeyOf(a.date) || 'undated',
        owed: centsOf(a.me) + salonOwedTipCents(a),
        paid: 0
      });
    });
    jobs.sort(function (a, b) {
      var d = a.date.localeCompare(b.date);
      if (d) return d;
      var t = a.time.localeCompare(b.time);
      if (t) return t;
      return a.id.localeCompare(b.id);
    });
    var byMonth = {};
    jobs.forEach(function (j) {
      if (!byMonth[j.ym]) byMonth[j.ym] = [];
      byMonth[j.ym].push(j);
    });
    function openLeft(ym) {
      var n = 0;
      (byMonth[ym] || []).forEach(function (j) { n += j.owed - j.paid; });
      return n;
    }
    var live = (payments || []).filter(function (p) {
      if (!p || p.voided) return false;
      var n = Math.round(+p.amountCents);
      return isFinite(n) && n > 0;
    }).slice().sort(function (a, b) {
      var d = String(a.date || '9999-99-99').localeCompare(String(b.date || '9999-99-99'));
      if (d) return d;
      var c = (+a.createdAt || 0) - (+b.createdAt || 0);
      if (c) return c;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });
    var slices = [];
    var credits = [];
    function pour(ym, pay, remain) {
      (byMonth[ym] || []).forEach(function (j) {
        if (remain.left <= 0) return;
        var room = j.owed - j.paid;
        if (room <= 0) return;
        var use = Math.min(room, remain.left);
        j.paid += use;
        remain.left -= use;
        slices.push({ pay: pay, ym: ym, cents: use, jobId: j.id });
      });
    }
    live.forEach(function (pay) {
      var amount = Math.round(+pay.amountCents) || 0;
      var payMonth = monthKeyOf(pay.date) || 'undated';
      var earlier = [];
      if (payMonth !== 'undated') {
        Object.keys(byMonth).forEach(function (ym) {
          if (ym !== 'undated' && ym < payMonth && openLeft(ym) > 0) earlier.push(ym);
        });
        earlier.sort();
      }
      var latest = earlier.length ? earlier[earlier.length - 1] : '';
      var latestLeft = latest ? openLeft(latest) : 0;
      var order = [];
      if (latest && amount > latestLeft && earlier.length > 1) order = earlier;
      else if (latest) order = [latest];
      var remain = { left: amount };
      order.forEach(function (ym) { pour(ym, pay, remain); });
      if (remain.left > 0 && openLeft(payMonth) > 0) pour(payMonth, pay, remain);
      if (remain.left > 0) credits.push({ pay: pay, cents: remain.left });
    });
    var byId = {};
    jobs.forEach(function (j) {
      var left = j.owed - j.paid;
      byId[j.id] = {
        owedCents: j.owed,
        paidCents: j.paid,
        leftCents: left,
        state: left <= 0 ? 'paid' : (j.paid > 0 ? 'partial' : 'unpaid')
      };
    });
    return { byId: byId, slices: slices, credits: credits };
  }

  /* Read-only month sheets. A job belongs to the calendar month of its date.
     A check is counted on the latest earlier month that still has unfinished
     work, at the full amount that fits there. It does not close an older
     month on the way. Nothing is written back. */
  function monthlyStatements(rows, payments, opts) {
    opts = opts || {};
    var covered = payLatestMonth(rows, payments);
    var ordered = owedJobsInPayOrder(rows, payments, opts);
    var slicesById = {};
    covered.slices.forEach(function (slice) {
      if (!slicesById[slice.jobId]) slicesById[slice.jobId] = [];
      slicesById[slice.jobId].push({ pay: slice.pay, cents: slice.cents });
    });
    var creditParts = covered.credits.map(function (c) { return { pay: c.pay, cents: c.cents }; });
    var rowById = {};
    (rows || []).forEach(function (a) {
      if (!a || a.id == null || a.id === '') return;
      var id = String(a.id);
      if (!rowById[id]) rowById[id] = a;
    });
    var buckets = {};
    function bucket(ym) {
      var key = ym || 'undated';
      if (!buckets[key]) {
        buckets[key] = {
          ym: key,
          title: monthTitle(key),
          confirmed: [],
          reference: [],
          servicesCents: 0,
          tipsCents: 0,
          owedCents: 0,
          appliedCents: 0,
          stillOwedCents: 0,
          creditCents: 0
        };
      }
      return buckets[key];
    }
    function visitSort(a, b) {
      var d = String(a.date || '').localeCompare(String(b.date || ''));
      if (d) return d;
      var t = String(a.time || '').localeCompare(String(b.time || ''));
      if (t) return t;
      return String(a.id || '').localeCompare(String(b.id || ''));
    }
    (rows || []).forEach(function (a) {
      if (!a) return;
      var ym = monthKeyOf(a.date) || 'undated';
      if (countsTowardOwed(a)) {
        var id = a.id == null || a.id === '' ? '' : String(a.id);
        var info = id && covered.byId[id] ? covered.byId[id] : null;
        var share = centsOf(a.me);
        var tip = salonOwedTipCents(a);
        var owed = info ? info.owedCents : (share + tip);
        var paid = info ? info.paidCents : 0;
        var left = info ? info.leftCents : owed;
        var line = {
          id: id,
          date: String(a.date || ''),
          time: String(a.time || ''),
          name: a.name || '',
          service: a.service || a.cat || '',
          chargeCents: centsOf(a.charge != null ? a.charge : a.price),
          shareCents: share,
          tipCents: tip,
          owedCents: owed,
          paidCents: paid,
          leftCents: left,
          state: info ? info.state : (owed > 0 ? 'unpaid' : 'paid'),
          inSettlement: !!(id && ordered.some(function (j) { return j.id === id && j.inSettlement; }))
        };
        var box = bucket(ym === 'undated' ? '' : ym);
        if (id && box.confirmed.some(function (x) { return x.id === id; })) return;
        box.confirmed.push(line);
        box.servicesCents += share;
        box.tipsCents += tip;
        box.owedCents += owed;
        box.appliedCents += paid;
        box.stillOwedCents += left;
        return;
      }
      if (!a.name && !a.date && !a.service && !a.cat) return;
      bucket(ym === 'undated' ? '' : ym).reference.push({
        id: a.id == null ? '' : String(a.id),
        date: String(a.date || ''),
        time: String(a.time || ''),
        name: a.name || '',
        service: a.service || a.cat || '',
        status: String(a.status || ''),
        statusLabel: refStatusLabel(a),
        chargeCents: centsOf(a.charge != null ? a.charge : a.price)
      });
    });
    var payUse = {};
    function noteUse(pay, ym, cents, kind) {
      var id = String(pay.id || '');
      if (!payUse[id]) {
        payUse[id] = {
          id: id,
          date: String(pay.date || ''),
          method: pay.method || '',
          note: pay.note || '',
          amountCents: Math.round(+pay.amountCents) || 0,
          byMonth: {},
          creditCents: 0
        };
      }
      if (kind === 'credit') payUse[id].creditCents += cents;
      else payUse[id].byMonth[ym] = (payUse[id].byMonth[ym] || 0) + cents;
    }
    Object.keys(slicesById).forEach(function (id) {
      var row = rowById[id];
      var ym = monthKeyOf(row && row.date) || 'undated';
      (slicesById[id] || []).forEach(function (slice) { noteUse(slice.pay, ym, slice.cents, 'job'); });
    });
    creditParts.forEach(function (slice) { noteUse(slice.pay, '', slice.cents, 'credit'); });
    Object.keys(payUse).forEach(function (id) {
      var use = payUse[id];
      var dated = monthKeyOf(use.date);
      if (dated) bucket(dated);
      if (use.creditCents > 0) bucket(dated).creditCents += use.creditCents;
    });
    var keys = Object.keys(buckets);
    var datedKeys = keys.filter(function (k) { return k !== 'undated'; }).sort();
    var todayKey = monthKeyOf(opts.today);
    if (datedKeys.length && todayKey && todayKey >= datedKeys[0]) {
      var end = datedKeys[datedKeys.length - 1];
      if (todayKey > end) end = todayKey;
      var span = 0;
      var walk = datedKeys[0];
      while (walk && walk <= end && span < 36) {
        bucket(walk);
        walk = shiftMonth(walk, 1);
        span++;
      }
    } else if (!datedKeys.length && todayKey) {
      bucket(todayKey);
    }
    keys = Object.keys(buckets);
    datedKeys = keys.filter(function (k) { return k !== 'undated'; }).sort();
    if (keys.indexOf('undated') >= 0) datedKeys.push('undated');
    var unpaidBefore = 0;
    var creditBefore = 0;
    var months = datedKeys.map(function (key) {
      var m = buckets[key];
      m.confirmed.sort(visitSort);
      m.reference.sort(visitSort);
      m.status = monthPayStatus(m.owedCents, m.appliedCents, m.stillOwedCents);
      m.statusLabel = monthStatusLabel(m.status);
      m.broughtForwardCents = unpaidBefore - creditBefore;
      m.carriedOutCents = m.broughtForwardCents + m.stillOwedCents - m.creditCents;
      m.applied = [];
      m.receivedNote = [];
      Object.keys(payUse).forEach(function (id) {
        var use = payUse[id];
        var here = use.byMonth[key] || 0;
        var earlier = 0;
        var later = 0;
        Object.keys(use.byMonth).forEach(function (ym) {
          if (ym === key) return;
          if (key !== 'undated' && ym !== 'undated' && ym < key) earlier += use.byMonth[ym];
          else if (key !== 'undated' && ym !== 'undated' && ym > key) later += use.byMonth[ym];
          else if (ym !== key) later += use.byMonth[ym];
        });
        if (here > 0) {
          m.applied.push({
            id: use.id,
            date: use.date,
            method: use.method,
            note: use.note,
            amountCents: use.amountCents,
            appliedCents: here,
            earlierCents: earlier,
            laterCents: later,
            creditCents: use.creditCents
          });
        }
        var payMonth = monthKeyOf(use.date) || 'undated';
        if (payMonth === key) {
          var other = earlier + later + use.creditCents;
          var onlyHere = here > 0 && other === 0;
          if (!onlyHere && (here > 0 || other > 0)) {
            var parts = [];
            Object.keys(use.byMonth).sort().forEach(function (ym) {
              parts.push({ ym: ym, title: monthTitle(ym), cents: use.byMonth[ym] });
            });
            m.receivedNote.push({
              id: use.id,
              date: use.date,
              method: use.method,
              note: use.note,
              amountCents: use.amountCents,
              parts: parts,
              creditCents: use.creditCents
            });
          }
        }
      });
      m.applied.sort(function (a, b) {
        var d = String(a.date || '').localeCompare(String(b.date || ''));
        return d || String(a.id).localeCompare(String(b.id));
      });
      unpaidBefore += m.stillOwedCents;
      creditBefore += m.creditCents;
      return m;
    });
    var owedAll = owedCentsForRows(rows);
    var bal = runningBalance(owedAll, payments);
    return {
      months: months,
      stylist: opts.stylist || '',
      salon: opts.salon || '',
      owedCents: bal.owedCents,
      paidCents: bal.paidCents,
      dueCents: bal.dueCents,
      creditCents: Math.max(0, -bal.dueCents)
    };
  }

  /* Display only. Allocation is unchanged. A check is shown at the full
     amount the salon paid, on the month it was paying for: the latest job
     month it touched when that month is earlier than the check's own month.
     A check that lands in its own month stays on that month. The open
     calendar month is in progress and is not part of the amount due now. */
  function payCycles(rows, payments, opts) {
    opts = opts || {};
    var report = opts.report || monthlyStatements(rows, payments, opts);
    var openKey = monthKeyOf(opts.today || '');
    var live = (payments || []).filter(function (p) {
      if (!p || p.voided) return false;
      var n = Math.round(+p.amountCents);
      return isFinite(n) && n > 0;
    });
    var touch = {};
    (report.months || []).forEach(function (m) {
      if (!m || !m.ym || m.ym === 'undated') return;
      (m.applied || []).forEach(function (p) {
        var id = String(p.id || '');
        if (!touch[id]) {
          touch[id] = {
            id: id,
            date: String(p.date || ''),
            method: p.method || '',
            note: p.note || '',
            amountCents: Math.round(+p.amountCents) || 0,
            latest: ''
          };
        }
        if (!touch[id].latest || m.ym > touch[id].latest) touch[id].latest = m.ym;
      });
    });
    live.forEach(function (p) {
      var id = String(p.id || '');
      if (touch[id]) return;
      touch[id] = {
        id: id,
        date: String(p.date || ''),
        method: p.method || '',
        note: p.note || '',
        amountCents: Math.round(+p.amountCents) || 0,
        latest: monthKeyOf(p.date) || ''
      };
    });
    var shown = {};
    Object.keys(touch).forEach(function (id) {
      var t = touch[id];
      var payMonth = monthKeyOf(t.date);
      var latest = t.latest || '';
      var display = latest || payMonth || 'undated';
      if (latest && payMonth && latest < payMonth) display = latest;
      if (!shown[display]) shown[display] = [];
      shown[display].push({
        id: t.id,
        date: t.date,
        method: t.method,
        note: t.note,
        amountCents: t.amountCents
      });
    });
    Object.keys(shown).forEach(function (ym) {
      shown[ym].sort(function (a, b) {
        return String(a.date || '').localeCompare(String(b.date || '')) || String(a.id).localeCompare(String(b.id));
      });
    });
    var carry = 0;
    var prevTitle = '';
    var dueNow = 0;
    var cycles = (report.months || []).filter(function (m) { return m && m.ym && m.ym !== 'undated'; }).map(function (m) {
      var pays = shown[m.ym] || [];
      var paidFull = 0;
      pays.forEach(function (p) { paidFull += p.amountCents; });
      var inProgress = !!(openKey && m.ym === openKey);
      var work = m.owedCents || 0;
      var carryIn = inProgress ? 0 : carry;
      var leftAfter = carryIn + work - paidFull;
      var still = m.stillOwedCents || 0;
      var clearedLater = 0;
      if (!inProgress) {
        clearedLater = leftAfter - still;
        if (clearedLater < 0) clearedLater = 0;
      }
      var cycle = {
        ym: m.ym,
        title: m.title || monthTitle(m.ym),
        inProgress: inProgress,
        workCents: work,
        carryInCents: carryIn,
        carryFrom: prevTitle,
        payments: pays,
        paidFullCents: paidFull,
        leftAfterCents: leftAfter,
        clearedLaterCents: clearedLater,
        stillOwedCents: still,
        jobs: m.confirmed || [],
        status: m.status,
        statusLabel: m.statusLabel
      };
      if (!inProgress) {
        dueNow += still;
        carry = leftAfter;
      }
      prevTitle = cycle.title;
      return cycle;
    });
    return { months: cycles, dueNowCents: dueNow, openKey: openKey || '' };
  }

  /* What he shows the salon. Finished months only: every Done job before
     the current calendar month, minus every live payment at its full amount.
     The open month is paid next time, so its jobs are not in this number.
     Nothing is written, and a tip that is stored is still counted. */
  function finishedMonthsDue(rows, payments, opts) {
    opts = opts || {};
    var openKey = monthKeyOf(opts.today || '');
    var earned = 0;
    (rows || []).forEach(function (a) {
      if (!countsTowardOwed(a)) return;
      var ym = monthKeyOf(a.date);
      if (!ym) return;
      if (openKey && ym >= openKey) return;
      earned += centsOf(a.me) + salonOwedTipCents(a);
    });
    var paid = sumPaymentCents(payments);
    return { earnedCents: earned, paidCents: paid, dueCents: earned - paid, openKey: openKey || '' };
  }

  function statementText(month, meta) {
    if (!month) return '';
    meta = meta || {};
    var lines = [];
    lines.push(String(month.title || 'Statement').toUpperCase());
    lines.push('Your Salon Pro · monthly statement');
    if (meta.stylist) lines.push('Stylist: ' + meta.stylist);
    if (meta.salon) lines.push('Salon: ' + meta.salon);
    lines.push('Month of the job date. Payments cover the oldest unpaid job first.');
    lines.push('');
    lines.push('Brought forward (still unpaid from earlier months): ' + moneyPlain(month.broughtForwardCents));
    lines.push('');
    lines.push('Confirmed work');
    if (!month.confirmed.length) lines.push('No finished jobs this month.');
    month.confirmed.forEach(function (job) {
      var when = dateSpoken(job.date, true) || job.date || 'No date';
      var bit = when + ' · ' + (job.name || 'Client') + ' · ' + (job.service || 'Service');
      bit += ' · share ' + moneyPlain(job.shareCents) + ' · tip ' + moneyPlain(job.tipCents) + ' · owed ' + moneyPlain(job.owedCents);
      if (job.state === 'partial') bit += ' · paid ' + moneyPlain(job.paidCents) + ' · left ' + moneyPlain(job.leftCents);
      if (job.inSettlement) bit += ' · in a closed settlement';
      lines.push(bit);
    });
    lines.push('');
    lines.push('Service total (your share): ' + moneyPlain(month.servicesCents));
    lines.push('Tips through the salon: ' + moneyPlain(month.tipsCents));
    lines.push('Owed for this month: ' + moneyPlain(month.owedCents));
    lines.push('');
    lines.push('Payments applied to this month');
    if (!month.applied.length) lines.push('None.');
    month.applied.forEach(function (p) {
      var when = dateSpoken(p.date, true) || p.date || 'No date';
      lines.push('Payment received: ' + when + ' · ' + methodName(p.method) + ' · ' + moneyPlain(p.amountCents));
      if (p.appliedCents === p.amountCents) {
        var bit = when + ' · ' + methodName(p.method) + ' · ' + moneyPlain(p.amountCents) + ' of ' + moneyPlain(p.amountCents) + ' applied here';
        if (p.note) bit += ' · ' + p.note;
        lines.push(bit);
      } else if (p.note) {
        lines.push(when + ' · ' + methodName(p.method) + ' · ' + p.note);
      }
    });
    lines.push('Applied: ' + moneyPlain(month.appliedCents));
    lines.push('Still owed for this month: ' + moneyPlain(month.stillOwedCents));
    lines.push('This month: ' + (month.statusLabel || monthStatusLabel(month.status)));
    if (month.creditCents > 0) lines.push('Credit from money received this month: ' + moneyPlain(month.creditCents));
    lines.push('');
    if (month.carriedOutCents < 0) lines.push('Credit through this month: ' + moneyPlain(-month.carriedOutCents));
    else lines.push('Balance through this month: ' + moneyPlain(month.carriedOutCents));
    if (month.receivedNote && month.receivedNote.length) {
      lines.push('');
      lines.push('Received this month (already counted on the months it covered, not added again)');
      month.receivedNote.forEach(function (p) {
        var when = dateSpoken(p.date, true) || p.date || 'No date';
        var bit = when + ' · ' + methodName(p.method) + ' · ' + moneyPlain(p.amountCents) + ' received';
        if (p.note) bit += ' · ' + p.note;
        if ((p.parts || []).length === 1) {
          bit += '. ' + moneyPlain(p.parts[0].cents) + ' counted on ' + p.parts[0].title;
        } else if ((p.parts || []).length > 1) {
          bit += '. Counted on ' + p.parts.map(function (part) { return part.title; }).join(' and ');
        }
        if (p.creditCents > 0) bit += '. ' + moneyPlain(p.creditCents) + ' is credit';
        lines.push(bit);
      });
    }
    lines.push('');
    lines.push('Not counted — not finished, cancelled, or no-show');
    if (!month.reference.length) lines.push('None.');
    month.reference.forEach(function (job) {
      var when = dateSpoken(job.date, true) || job.date || 'No date';
      lines.push(when + ' · ' + (job.name || 'Client') + ' · ' + (job.service || 'Service') + ' · ' + job.statusLabel + ' · not counted');
    });
    lines.push('');
    lines.push('These reference rows are not in the totals.');
    return lines.join('\n');
  }

  function dateInSpan(ds, from, to) {
    ds = String(ds || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return !from && !to;
    if (from && ds < from) return false;
    if (to && ds > to) return false;
    return true;
  }

  function orderedSpan(from, to) {
    from = from || '';
    to = to || '';
    if (from && to && to < from) { var swap = from; from = to; to = swap; }
    return { from: from, to: to };
  }

  /* One set of figures for any date span. Still owed uses the same
     one-month check rule as the month sheet. Received is money whose own
     date falls in the span. A full calendar month matches that month's
     statement. Nothing is written. */
  function periodTotals(rows, payments, from, to, opts) {
    opts = opts || {};
    var span = orderedSpan(from, to);
    from = span.from;
    to = span.to;
    var alloc = payLatestMonth(rows, payments);
    var seen = {};
    var jobs = 0, charge = 0, share = 0, salon = 0, tips = 0, toward = 0, left = 0, skipped = 0;
    (rows || []).forEach(function (a) {
      if (!a || !dateInSpan(a.date, from, to)) return;
      var id = a.id == null || a.id === '' ? '' : String(a.id);
      if (id && seen[id]) return;
      if (id) seen[id] = 1;
      if (!countsTowardOwed(a)) { skipped++; return; }
      jobs++;
      var ch = centsOf(a.charge != null && a.charge !== '' ? a.charge : a.price);
      var me = centsOf(a.me);
      var sal = (a.salon != null && a.salon !== '') ? centsOf(a.salon) : Math.max(0, ch - me);
      var tip = salonOwedTipCents(a);
      charge += ch;
      share += me;
      salon += sal;
      tips += tip;
      var info = id && alloc.byId[id];
      if (info) { toward += info.paidCents; left += info.leftCents; }
      else left += me + tip;
    });
    return {
      from: from,
      to: to,
      jobs: jobs,
      chargeCents: charge,
      shareCents: share,
      salonCents: salon,
      tipCents: tips,
      earnedCents: share + tips,
      paidTowardCents: toward,
      receivedCents: sumPaymentCents(payments, (from || to) ? { from: from, to: to } : {}),
      stillOwedCents: left,
      skipped: skipped
    };
  }

  function monthLastDay(ym) {
    var p = String(ym || '').split('-');
    if (p.length < 2) return '';
    return ym + '-' + pad2(new Date(+p[0], +p[1], 0).getDate());
  }

  /* Months inside a span, each clipped to that span, using one allocation. */
  function periodBreakdown(rows, payments, from, to, opts) {
    opts = opts || {};
    var span = orderedSpan(from, to);
    from = span.from;
    to = span.to;
    var alloc = allocateJobs(rows, payments, opts);
    var passed = { alloc: alloc };
    var key;
    for (key in opts) if (Object.prototype.hasOwnProperty.call(opts, key)) passed[key] = opts[key];
    passed.alloc = alloc;
    var keys = {};
    function consider(ds) {
      if (!dateInSpan(ds, from, to)) return;
      var ym = String(ds || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) keys[ym] = 1;
    }
    (rows || []).forEach(function (a) { if (a) consider(a.date); });
    (payments || []).forEach(function (p) { if (p && !p.voided) consider(p.date); });
    var months = Object.keys(keys).sort().map(function (ym) {
      var start = ym + '-01';
      var end = monthLastDay(ym);
      if (from && from > start) start = from;
      if (to && to < end) end = to;
      return { ym: ym, from: start, to: end, totals: periodTotals(rows, payments, start, end, passed) };
    });
    return { from: from, to: to, totals: periodTotals(rows, payments, from, to, passed), months: months };
  }

  function migratedPaymentId(ym) { return 'mig-cp_paid-' + ym; }

  /* Each old "this month is paid" flag becomes one payment. The id is the
     month, so a second run or another device does not add a copy. */
  function migratePaidMonths(paidMap, rows, payments) {
    var out = [];
    var have = {};
    (payments || []).forEach(function (p) {
      if (!p || p.id == null) return;
      out.push(p);
      have[String(p.id)] = 1;
    });
    var added = [];
    if (!paidMap || typeof paidMap !== 'object') return { payments: out, added: added };
    Object.keys(paidMap).sort().forEach(function (ym) {
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      var id = migratedPaymentId(ym);
      if (have[id]) return;
      var ts = +paidMap[ym];
      if (!isFinite(ts) || ts <= 0) return;
      var amount = owedCentsForRows((rows || []).filter(function (a) {
        return String(a && a.date || '').slice(0, 7) === ym;
      }));
      var rec = {
        id: id,
        amountCents: amount,
        date: localYMD(new Date(ts)),
        method: 'other',
        note: 'Migrated from Mark paid',
        createdAt: ts,
        updatedAt: ts,
        voided: false,
        voidReason: '',
        voidedAt: null
      };
      out.push(rec);
      added.push(rec);
      have[id] = 1;
    });
    return { payments: out, added: added };
  }

  /* Union by id. The record with the later updatedAt wins, including a void. */
  function mergePaymentLists(a, b) {
    var byId = {};
    function take(list) {
      (list || []).forEach(function (r) {
        if (!r || r.id == null) return;
        var id = String(r.id);
        var prev = byId[id];
        if (!prev) { byId[id] = r; return; }
        var pt = +prev.updatedAt || +prev.createdAt || 0;
        var rt = +r.updatedAt || +r.createdAt || 0;
        if (rt > pt) byId[id] = r;
        else if (rt === pt && r.voided && !prev.voided) byId[id] = r;
      });
    }
    take(a);
    take(b);
    return Object.keys(byId).map(function (id) { return byId[id]; }).sort(function (x, y) {
      var d = String(y.date || '').localeCompare(String(x.date || ''));
      if (d) return d;
      return String(x.id).localeCompare(String(y.id));
    });
  }

  function periodBounds(period, now) {
    now = now || new Date();
    var today = localYMD(now);
    if (period === 'today') return { from: today, to: today, label: 'Today' };
    if (period === 'week') {
      var sow = startOfLocalWeek(now);
      var eow = new Date(sow.getFullYear(), sow.getMonth(), sow.getDate() + 6);
      return { from: localYMD(sow), to: localYMD(eow), label: 'This week' };
    }
    if (period === 'month') {
      var start = new Date(now.getFullYear(), now.getMonth(), 1);
      var end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: localYMD(start), to: localYMD(end), label: 'This month' };
    }
    return { from: '', to: '', label: 'All' };
  }

  function auditMonthKey(localDate) { return 'ys_audit_' + String(localDate || '').slice(0, 7); }

  function makeAuditEvent(partial) {
    partial = partial || {};
    var at = +partial.at;
    if (!isFinite(at) || at <= 0) at = Date.now();
    var d = new Date(at);
    var localDate = partial.localDate || localYMD(d);
    var localTime = partial.localTime || (pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()));
    return {
      id: partial.id || ('aud-' + at.toString(36) + '-' + Math.random().toString(36).slice(2, 8)),
      at: at,
      localDate: localDate,
      localTime: localTime,
      type: partial.type || 'note',
      entityType: partial.entityType || '',
      entityId: partial.entityId == null ? '' : String(partial.entityId),
      summary: partial.summary || '',
      before: partial.before == null ? null : partial.before,
      after: partial.after == null ? null : partial.after,
      source: partial.source || 'earn',
      actor: partial.actor || 'this device'
    };
  }

  /* Append only. An id that already exists is left untouched. */
  function appendAudit(list, event) {
    var id = String(event && event.id);
    var src = Array.isArray(list) ? list : [];
    for (var i = 0; i < src.length; i++) if (src[i] && String(src[i].id) === id) return src;
    var copy = src.slice();
    copy.push(event);
    return copy;
  }

  /* Union by id. The earlier event wins whole, so a later sync cannot rewrite history. */
  function mergeAuditLists(a, b) {
    var byId = {};
    var order = [];
    function take(list) {
      (list || []).forEach(function (r) {
        if (!r || r.id == null) return;
        var id = String(r.id);
        var prev = byId[id];
        if (!prev) { byId[id] = r; order.push(id); return; }
        var pt = +prev.at || 0;
        var rt = +r.at || 0;
        if (rt < pt) byId[id] = r;
      });
    }
    take(a);
    take(b);
    return order.map(function (id) { return byId[id]; }).sort(function (x, y) { return (+x.at || 0) - (+y.at || 0); });
  }

  function mergeMonthIndex(a, b) {
    var set = {};
    function take(list) {
      (list || []).forEach(function (m) { if (/^\d{4}-\d{2}$/.test(String(m))) set[String(m)] = 1; });
    }
    take(a);
    take(b);
    return Object.keys(set).sort();
  }

  function storeAudit(getItem, setItem, partial) {
    var event = makeAuditEvent(partial);
    var key = auditMonthKey(event.localDate);
    var list = [];
    try { list = JSON.parse(getItem(key) || '[]'); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    var next = appendAudit(list, event);
    if (next !== list) setItem(key, JSON.stringify(next));
    var months = [];
    try { months = JSON.parse(getItem('ys_audit_months') || '[]'); } catch (e) { months = []; }
    if (!Array.isArray(months)) months = [];
    var ym = String(event.localDate).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym) && months.indexOf(ym) < 0) {
      months.push(ym);
      months.sort();
      setItem('ys_audit_months', JSON.stringify(months));
    }
    return { event: event, stored: next !== list };
  }

  function readAudit(getItem, from, to) {
    var months = [];
    try { months = JSON.parse(getItem('ys_audit_months') || '[]'); } catch (e) { months = []; }
    if (!Array.isArray(months)) months = [];
    var all = [];
    months.forEach(function (m) {
      if (from && m < String(from).slice(0, 7)) return;
      if (to && m > String(to).slice(0, 7)) return;
      var chunk = [];
      try { chunk = JSON.parse(getItem(auditMonthKey(m + '-01')) || '[]'); } catch (e) { chunk = []; }
      if (Array.isArray(chunk)) all = all.concat(chunk);
    });
    return all.filter(function (e) {
      var ds = e && e.localDate || '';
      if (from && ds < from) return false;
      if (to && ds > to) return false;
      return true;
    }).sort(function (x, y) { return (+x.at || 0) - (+y.at || 0); });
  }

  function moneySnap(rec) {
    if (!rec) return null;
    var charge = rec.charge != null ? +rec.charge : +rec.price || 0;
    var pct = rec.splitPct != null && isFinite(+rec.splitPct) ? +rec.splitPct : null;
    var parts = pct == null ? null : splitCharge(charge, pct);
    return {
      name: rec.name || '',
      date: rec.date || '',
      status: rec.status || '',
      chargeCents: rec.chargeCents != null ? rec.chargeCents : (parts ? parts.chargeC : centsOf(charge)),
      meCents: rec.meCents != null ? rec.meCents : (parts ? parts.meC : centsOf(rec.me)),
      salonCents: rec.salonCents != null ? rec.salonCents : (parts ? parts.salonC : null),
      tipCents: rec.tipCents != null ? rec.tipCents : centsOf(rec.tip),
      splitPct: pct
    };
  }

  function planSaveEvents(before, after) {
    var events = [];
    if (!after) return events;
    var kind = after._src === 'appt' ? 'ap_appt' : 'cp_appt';
    var name = after.name || 'Appointment';
    if (!before) {
      var snap = moneySnap(after);
      events.push({
        type: 'appointment.create',
        entityType: kind,
        entityId: after.id,
        summary: 'Added ' + name + (after.date ? (' on ' + after.date) : ''),
        before: null,
        after: snap
      });
      return events;
    }
    var b = moneySnap(before), a = moneySnap(after);
    if (b.chargeCents !== a.chargeCents) {
      events.push({
        type: 'price.change',
        entityType: kind,
        entityId: after.id,
        summary: name + ' price changed',
        before: { chargeCents: b.chargeCents, meCents: b.meCents, salonCents: b.salonCents, splitPct: b.splitPct },
        after: { chargeCents: a.chargeCents, meCents: a.meCents, salonCents: a.salonCents, splitPct: a.splitPct }
      });
    }
    if (b.tipCents !== a.tipCents) {
      events.push({
        type: 'tip.change',
        entityType: kind,
        entityId: after.id,
        summary: name + ' tip changed',
        before: { tipCents: b.tipCents },
        after: { tipCents: a.tipCents }
      });
    }
    var bits = [];
    if ((before.name || '') !== (after.name || '')) bits.push('name');
    if ((before.date || '') !== (after.date || '')) bits.push('date');
    if ((before.time || '') !== (after.time || '')) bits.push('time');
    var bs = before.service || before.cat || '';
    var as = after.service || after.cat || '';
    if (bs !== as) bits.push('service');
    if (bits.length) {
      events.push({
        type: 'appointment.edit',
        entityType: kind,
        entityId: after.id,
        summary: 'Edited ' + name + ' (' + bits.join(', ') + ')',
        before: { name: before.name || '', date: before.date || '', time: before.time || '', service: bs },
        after: { name: after.name || '', date: after.date || '', time: after.time || '', service: as }
      });
    }
    return events;
  }

  /* A client name or phone edit. Email and saved price are not audited here. */
  function planClientEdit(before, after) {
    if (!before || !after) return null;
    var bn = before.name || '';
    var an = after.name || '';
    var bp = before.phone || '';
    var ap = after.phone || '';
    if (bn === an && bp === ap) return null;
    return {
      type: 'client.edit',
      entityType: 'ap_client',
      entityId: after.id,
      summary: 'Edited ' + (an || 'client'),
      before: { name: bn, phone: bp },
      after: { name: an, phone: ap }
    };
  }

  function planStatusEvent(rec, fromStatus, toStatus) {
    var name = (rec && rec.name) || 'Appointment';
    return {
      type: 'status.change',
      entityType: rec && rec._src === 'appt' ? 'ap_appt' : (rec && rec.price != null && rec.charge == null ? 'ap_appt' : 'ap_appt'),
      entityId: rec && rec.id,
      summary: name + ' ' + (fromStatus || 'confirmed') + ' → ' + toStatus,
      before: { status: fromStatus || 'confirmed' },
      after: { status: toStatus, splitPct: rec && rec.splitPct != null ? rec.splitPct : null, meCents: rec && rec.meCents != null ? rec.meCents : null, tipCents: rec && rec.tipCents != null ? rec.tipCents : centsOf(rec && rec.tip) }
    };
  }

  function prevYMD(ymd) {
    var p = String(ymd || '').split('-');
    if (p.length < 3) return '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() - 1);
    return localYMD(d);
  }

  function nextYMD(ymd) {
    var p = String(ymd || '').split('-');
    if (p.length < 3) return '';
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + 1);
    return localYMD(d);
  }

  function followMoney(rows, payments, from, to, settlements) {
    if (!from) return { beforeCents: 0, afterCents: 0, days: [] };
    if (!to || to < from) to = from;
    function owedAsOf(date, inclusive) {
      var list = (rows || []).filter(function (a) {
        if (!countsTowardOwed(a)) return false;
        var ds = String(a.date || '');
        if (!ds) return false;
        return inclusive ? ds <= date : ds < date;
      });
      return owedCentsForRows(list);
    }
    var beforeDate = prevYMD(from);
    var beforeCents = owedAsOf(from, false) - sumPaymentCents(payments, { to: beforeDate });
    var afterCents = owedAsOf(to, true) - sumPaymentCents(payments, { to: to });
    var days = [];
    var cursor = from;
    var guard = 0;
    while (cursor && cursor <= to && guard < 400) {
      var earned = 0, tips = 0, lines = [];
      (rows || []).forEach(function (a) {
        if (!countsTowardOwed(a) || String(a.date || '') !== cursor) return;
        var me = centsOf(a.me), tip = centsOf(a.tip), salonTip = salonOwedTipCents(a);
        earned += me;
        tips += tip;
        lines.push({ kind: 'work', name: a.name || '', meCents: me, tipCents: tip, tipLeftOff: tip > 0 && salonTip === 0, splitPct: a.splitPct != null ? a.splitPct : null });
      });
      var paid = 0;
      (payments || []).forEach(function (p) {
        if (!p || p.voided || String(p.date || '') !== cursor) return;
        var n = Math.round(+p.amountCents);
        if (!isFinite(n)) n = 0;
        paid += n;
        lines.push({ kind: 'payment', method: p.method || '', amountCents: n, note: p.note || '' });
      });
      (settlements || []).forEach(function (s) {
        if (!s || s.undone || !s.closedAt) return;
        if (localYMD(new Date(+s.closedAt)) !== cursor) return;
        lines.push({ kind: 'settlement', endDate: s.endDate || '', owedCents: Math.round(+s.owedCents) || 0, id: s.id || '' });
      });
      var due = owedAsOf(cursor, true) - sumPaymentCents(payments, { to: cursor });
      if (lines.length || cursor === from || cursor === to) {
        days.push({ date: cursor, earnedCents: earned, tipCents: tips, paidCents: paid, dueCents: due, lines: lines });
      }
      cursor = nextYMD(cursor);
      guard++;
    }
    return { beforeCents: beforeCents, afterCents: afterCents, days: days };
  }

  function csvEscape(v) {
    var s = v == null ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(headers, rows) {
    var lines = [headers.map(csvEscape).join(',')];
    (rows || []).forEach(function (r) { lines.push((r || []).map(csvEscape).join(',')); });
    return lines.join('\r\n');
  }

  function inDateRange(ds, from, to) {
    ds = String(ds || '');
    if (!ds) return !from && !to;
    if (from && ds < from) return false;
    if (to && ds > to) return false;
    return true;
  }

  function csvPayments(payments, from, to) {
    var headers = ['date', 'amountCents', 'method', 'note', 'voided', 'voidReason', 'id'];
    var rows = (payments || []).filter(function (p) { return p && inDateRange(p.date, from, to); }).map(function (p) {
      return [p.date || '', Math.round(+p.amountCents) || 0, p.method || '', p.note || '', p.voided ? 'yes' : 'no', p.voidReason || '', p.id || ''];
    });
    return toCsv(headers, rows);
  }

  function csvAppointments(rows, from, to) {
    var headers = ['date', 'name', 'status', 'chargeCents', 'meCents', 'salonCents', 'tipCents', 'splitPct', 'splitFrozen', 'id'];
    var out = (rows || []).filter(function (a) { return a && inDateRange(a.date, from, to); }).map(function (a) {
      var snap = moneySnap(a);
      return [a.date || '', a.name || '', a.status || '', snap.chargeCents, snap.meCents, snap.salonCents == null ? '' : snap.salonCents, snap.tipCents, snap.splitPct == null ? '' : snap.splitPct, a.splitFrozen ? 'yes' : 'no', a.id || ''];
    });
    return toCsv(headers, out);
  }

  function csvSettlements(settlements, rows, payments, from, to) {
    var alloc = allocateSettlements(rows || [], settlements || [], payments || []);
    var byId = {};
    (alloc.settlements || []).forEach(function (line) { byId[String(line.id)] = line; });
    var headers = ['id', 'startDate', 'endDate', 'closedAt', 'owedCents', 'paidCents', 'remainingCents', 'status', 'undone'];
    var out = (settlements || []).filter(function (s) {
      if (!s) return false;
      var ds = s.closedAt ? localYMD(new Date(+s.closedAt)) : (s.endDate || '');
      return inDateRange(ds, from, to);
    }).map(function (s) {
      var line = byId[String(s.id)];
      return [
        s.id || '',
        s.startDate || '',
        s.endDate || '',
        s.closedAt || '',
        line ? line.owedCents : (Math.round(+s.owedCents) || 0),
        line ? line.paidCents : '',
        line ? line.remainingCents : '',
        line ? line.status : (s.undone ? 'Undone' : ''),
        s.undone ? 'yes' : 'no'
      ];
    });
    return toCsv(headers, out);
  }

  function csvAudit(events, from, to) {
    var headers = ['localDate', 'localTime', 'type', 'summary', 'entityType', 'entityId', 'actor', 'source', 'before', 'after'];
    var rows = (events || []).filter(function (e) { return e && inDateRange(e.localDate, from, to); }).map(function (e) {
      return [e.localDate || '', e.localTime || '', e.type || '', e.summary || '', e.entityType || '', e.entityId || '', e.actor || '', e.source || '', e.before ? JSON.stringify(e.before) : '', e.after ? JSON.stringify(e.after) : ''];
    });
    return toCsv(headers, rows);
  }

  /* The six first-run sample bookings. A row is a sample only when the id,
     name, and phone all match. A real client who shares a sample name is kept. */
  var SAMPLE_APPTS = [
    { id: 'da1', name: 'Jessica Miller', phone: '555-0101' },
    { id: 'da2', name: 'Sarah Thompson', phone: '555-0102' },
    { id: 'da3', name: 'Amanda Chen', phone: '555-0103' },
    { id: 'da4', name: 'Rachel Torres', phone: '555-0104' },
    { id: 'da5', name: 'Lisa Park', phone: '555-0105' },
    { id: 'da6', name: 'Emma Wilson', phone: '555-0106' }
  ];
  var SAMPLE_CLIENTS = [
    { id: 'dc1', name: 'Jessica Miller', phone: '555-0101' },
    { id: 'dc2', name: 'Sarah Thompson', phone: '555-0102' },
    { id: 'dc3', name: 'Amanda Chen', phone: '555-0103' },
    { id: 'dc4', name: 'Rachel Torres', phone: '555-0104' },
    { id: 'dc5', name: 'Lisa Park', phone: '555-0105' },
    { id: 'dc6', name: 'Emma Wilson', phone: '555-0106' }
  ];

  function sampleDigits(p) { return String(p || '').replace(/\D/g, ''); }

  function matchesSample(row, samples) {
    if (!row || row.id == null) return false;
    var id = String(row.id);
    var name = String(row.name || '').trim();
    var phone = sampleDigits(row.phone);
    for (var i = 0; i < samples.length; i++) {
      var s = samples[i];
      if (id === s.id && name === s.name && phone === sampleDigits(s.phone)) return true;
    }
    return false;
  }

  function isSampleAppt(row) { return matchesSample(row, SAMPLE_APPTS); }
  function isSampleClient(row) { return matchesSample(row, SAMPLE_CLIENTS); }

  function dropSampleRows(records, kind) {
    var pred = kind === 'client' ? isSampleClient : isSampleAppt;
    return (records || []).filter(function (r) { return !pred(r); });
  }

  function readJsonArray(getItem, key) {
    try {
      var v = JSON.parse(getItem(key) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  /* Remove exact sample rows, tombstone those ids, and write one audit line.
     Any other row is left alone. Safe to run on every load. Nothing here
     creates sample rows. */
  function purgeList(getItem, setItem, key, pred) {
    var rows = readJsonArray(getItem, key);
    var removed = rows.filter(pred);
    if (removed.length) setItem(key, JSON.stringify(rows.filter(function (r) { return !pred(r); })));
    return removed;
  }

  function purgeSamples(getItem, setItem) {
    var removedAppts = purgeList(getItem, setItem, 'ap_appts', isSampleAppt);
    var removedEarn = purgeList(getItem, setItem, 'cp_appts', isSampleAppt);
    var removedClients = purgeList(getItem, setItem, 'ap_clients', isSampleClient);
    var removedCards = purgeList(getItem, setItem, 'cp_clients', isSampleClient);
    var tombs = readJsonArray(getItem, 'ys_tombstones');
    var nextTombs = tombs;
    function bury(list, entityType) {
      list.forEach(function (r) {
        nextTombs = appendAudit(nextTombs, makeTombstone(entityType, r.id, Date.now(), 'Removed sample bookings'));
      });
    }
    bury(removedAppts, 'ap_appt');
    bury(removedEarn, 'cp_appt');
    bury(removedClients, 'ap_client');
    bury(removedCards, 'ap_client');
    if (nextTombs !== tombs) setItem('ys_tombstones', JSON.stringify(nextTombs));
    var removedA = removedAppts.length + removedEarn.length;
    var removedC = removedClients.length + removedCards.length;
    if (removedA || removedC) {
      if (getItem('ys_sample_audited') !== '1') {
        storeAudit(getItem, setItem, {
          type: 'data.cleanup',
          entityType: 'ap_appt',
          entityId: 'samples',
          summary: 'Removed sample bookings',
          source: 'appt',
          actor: 'this device'
        });
        setItem('ys_sample_audited', '1');
      }
    }
    setItem('_ys_demo_seen', '1');
    return { removedAppts: removedA, removedClients: removedC };
  }

  /* A deleted client card stays deleted. The summary is the one Delete client writes. */
  function isDeletedClientName(tombs, name) {
    var n = personName(name);
    if (!n) return false;
    var prefix = 'deleted client ';
    for (var i = 0; i < (tombs || []).length; i++) {
      var t = tombs[i];
      if (!t || t.restored || t.entityType !== 'ap_client') continue;
      var summary = personName(t.summary);
      if (summary.indexOf(prefix) === 0 && summary.slice(prefix.length) === n) return true;
    }
    return false;
  }

  function tombstoneId(entityType, entityId) { return 'tomb-' + entityType + '-' + String(entityId); }

  function makeTombstone(entityType, entityId, at, summary) {
    return { id: tombstoneId(entityType, entityId), entityType: entityType, entityId: String(entityId), at: at || Date.now(), summary: summary || '' };
  }

  function findTombstone(list, entityType, entityId) {
    var id = tombstoneId(entityType, entityId);
    for (var i = 0; i < (list || []).length; i++) {
      if (list[i] && String(list[i].id) === id) return list[i];
    }
    return null;
  }

  function isTombstoned(list, entityType, entityId) {
    var t = findTombstone(list, entityType, entityId);
    return !!(t && !t.restored);
  }

  /* A restored marker wins over an older tombstone, so a booking put back
     on one device is not deleted again when the cloud still has the old tomb. */
  function mergeTombstoneLists(a, b) {
    var byId = {};
    var order = [];
    function take(list) {
      (list || []).forEach(function (r) {
        if (!r || r.id == null) return;
        var id = String(r.id);
        var prev = byId[id];
        if (!prev) { byId[id] = r; order.push(id); return; }
        if (r.restored && !prev.restored) { byId[id] = r; return; }
        if (prev.restored && !r.restored) return;
        var pt = +prev.at || 0;
        var rt = +r.at || 0;
        if (r.restored && prev.restored) { if (rt >= pt) byId[id] = r; return; }
        if (rt < pt) byId[id] = r;
      });
    }
    take(a);
    take(b);
    return order.map(function (id) { return byId[id]; });
  }

  function personDigits(p) { return String(p || '').replace(/\D/g, ''); }
  function personName(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }

  /* The appointment a pending self-booking belongs to.
     requestId wins. Otherwise the same phone, day, and start time.
     Cancelled and no-show rows are not this booking. */
  function bookingForRequest(request, appointments) {
    var list = appointments || [];
    var reqId = request && (request._id || request.id);
    var i, byId = null, bySlot = null;
    for (i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a || !request) continue;
      var st = String(a.status || '').toLowerCase();
      if (st === 'cancelled' || st === 'noshow') continue;
      if (reqId && a.requestId && String(a.requestId) === String(reqId)) { byId = a; continue; }
      if (a.requestId && reqId && String(a.requestId) !== String(reqId)) continue;
      var ap = personDigits(a.phone), rp = personDigits(request.phone);
      if (!ap || !rp || ap !== rp) continue;
      if ((a.date || '') !== (request.date || '')) continue;
      if (String(a.time || '') !== String(request.time || '')) continue;
      bySlot = a;
    }
    return byId || bySlot;
  }

  /* Price for a self-booked request. The saved appointment wins over a
     typed override, which wins over the service preset. A request stored
     at 0 (the booking page always writes 0) is not a price. */
  function priceShownForRequest(request, appointments, preset, override, saved) {
    var appt = bookingForRequest(request, appointments);
    if (appt && appt.price != null && appt.price !== '' && isFinite(+appt.price)) return +appt.price;
    if (override != null && override !== '' && isFinite(+override)) return +override;
    if (request && isFinite(+request.price) && +request.price > 0) return +request.price;
    if (isFinite(+saved) && +saved > 0) return +saved;
    if (isFinite(+preset)) return +preset;
    return 0;
  }

  /* Copy a client's new name and phone onto that client's bookings. */
  function cascadeClientToBookings(appts, client, oldName, oldPhone) {
    if (!client || client.id == null) return appts || [];
    var id = String(client.id);
    var oldN = personName(oldName);
    var oldP = personDigits(oldPhone);
    return (appts || []).map(function (a) {
      if (!a) return a;
      var byCid = a.cid && String(a.cid) === id;
      var byPair = !a.cid && oldN && personName(a.name) === oldN && personDigits(a.phone) === oldP;
      if (!byCid && !byPair) return a;
      if (a.name === client.name && personDigits(a.phone) === personDigits(client.phone) && String(a.cid || '') === id) return a;
      return Object.assign({}, a, { name: client.name, phone: client.phone || '', cid: id });
    });
  }

  /* Never invent a second client when the booking already points at one,
     or when the name is already on the list under a different phone. */
  function linkOrCreateClients(clients, bookings, tombs) {
    var list = (clients || []).map(function (c) { return Object.assign({}, c); });
    var rows = (bookings || []).map(function (a) { return a ? Object.assign({}, a) : a; });
    var created = 0;
    var linked = 0;
    rows.forEach(function (a, i) {
      if (!a || !String(a.name || '').trim()) return;
      if (isSampleAppt(a)) return;
      if (a.cid && isTombstoned(tombs, 'ap_client', a.cid)) return;
      if (a.cid && list.some(function (c) { return String(c.id) === String(a.cid); })) return;
      var an = personName(a.name);
      var match = null;
      for (var j = 0; j < list.length; j++) {
        if (personName(list[j].name) === an) { match = list[j]; break; }
      }
      if (match) {
        if (String(a.cid || '') !== String(match.id)) {
          rows[i] = Object.assign({}, a, { cid: match.id });
          linked++;
        }
        return;
      }
      if (isDeletedClientName(tombs, a.name)) return;
      var id = 'c' + Date.now() + '-' + i + '-' + Math.floor(Math.random() * 1000);
      list.push({ id: id, name: String(a.name).trim(), phone: a.phone || '', email: '', notes: '' });
      rows[i] = Object.assign({}, a, { cid: id });
      created++;
    });
    return { clients: list, bookings: rows, created: created, linked: linked };
  }

  var REPAIR_DUPES = [
    { id: 'c179528581047886446', name: 'Abbas', phone: '2531425214' },
    { id: 'c179528576482889101', name: 'Kori', phone: '9495004779' },
    { id: 'c179503812995115368', name: 'Joni V', phone: '2213218523' },
    { id: 'c179528685177351426', name: 'Azita Mokhtari', phone: '0854561258' }
  ];

  function exactPerson(row, spec) {
    return !!(row && String(row.id) === spec.id && String(row.name || '').trim() === spec.name && personDigits(row.phone) === personDigits(spec.phone));
  }

  function repairClientData(input) {
    var appts = (input && input.appts || []).map(function (a) { return Object.assign({}, a); });
    var clients = (input && input.clients || []).map(function (c) { return Object.assign({}, c); });
    var tombs = (input && input.tombs || []).map(function (t) { return Object.assign({}, t); });
    var changed = false;
    function addTomb(entityType, entityId, summary) {
      if (findTombstone(tombs, entityType, entityId)) return;
      tombs.push(makeTombstone(entityType, entityId, Date.now(), summary || 'Repaired duplicate clients'));
      changed = true;
    }
    var abbasAppt = 'mw15tezltj5a';
    var abbasTomb = findTombstone(tombs, 'ap_appt', abbasAppt);
    if (abbasTomb && !abbasTomb.restored) {
      if (!appts.some(function (a) { return a && String(a.id) === abbasAppt; })) {
        appts.push({
          id: abbasAppt,
          name: 'Abbas',
          service: "Men's Haircut",
          date: '2026-10-29',
          time: '13:00',
          price: 40,
          tip: 0,
          status: 'done',
          cid: 'mw15tezlauq7',
          phone: '9494497366',
          splitPct: 60,
          splitFrozen: true,
          meCents: 2400,
          salonCents: 1600,
          chargeCents: 4000,
          tipCents: 0
        });
      }
      abbasTomb.restored = true;
      changed = true;
    }
    REPAIR_DUPES.forEach(function (spec) {
      var idx = -1;
      for (var i = 0; i < clients.length; i++) if (exactPerson(clients[i], spec)) idx = i;
      if (idx < 0) return;
      clients.splice(idx, 1);
      changed = true;
      addTomb('ap_client', spec.id, 'Repaired duplicate clients');
    });
    clients.forEach(function (c) {
      if (!c) return;
      if (String(c.id) === 'mw15ae9n8a7d' && String(c.name || '').trim() === 'Kori' && personDigits(c.phone) !== '9495004779') {
        c.phone = '9495004779'; changed = true;
      }
      if (String(c.id) === 'mw15f85ogbl4' && (String(c.name || '').trim() !== 'Joni V' || personDigits(c.phone) !== '2213218523')) {
        c.name = 'Joni V'; c.phone = '2213218523'; changed = true;
      }
      if (String(c.id) === 'mw15tezlauq7' && String(c.name || '').trim() === 'Abbas' && (personDigits(c.phone) !== '9494497366' || +c.savedPrice !== 40)) {
        c.phone = '9494497366'; c.savedPrice = 40; changed = true;
      }
      if (String(c.id) === 'mw15hleoew7i' && String(c.name || '').trim() === 'Azita Mokhtari' && (personDigits(c.phone) !== '9492467660' || +c.savedPrice !== 75)) {
        c.phone = '9492467660'; c.savedPrice = 75; changed = true;
      }
    });
    appts.forEach(function (a) {
      if (!a) return;
      if (String(a.id) === 'mw15ae9mlkxt' && (personDigits(a.phone) !== '9495004779' || String(a.cid || '') !== 'mw15ae9n8a7d')) {
        a.phone = '9495004779'; a.cid = 'mw15ae9n8a7d'; changed = true;
      }
      if (String(a.id) === 'mw15hleo4kf8' && personDigits(a.phone) === '0854561258') {
        a.phone = '9492467660';
        if (!a.cid) a.cid = 'mw15hleoew7i';
        changed = true;
      }
    });
    return { appts: appts, clients: clients, tombs: tombs, changed: changed };
  }

  function applyClientRepair(getItem, setItem) {
    var result = repairClientData({
      appts: readJsonArray(getItem, 'ap_appts'),
      clients: readJsonArray(getItem, 'ap_clients'),
      tombs: readJsonArray(getItem, 'ys_tombstones')
    });
    if (!result.changed) return result;
    setItem('ap_appts', JSON.stringify(result.appts));
    setItem('ap_clients', JSON.stringify(result.clients));
    setItem('ys_tombstones', JSON.stringify(result.tombs));
    if (getItem('ys_client_repair_v1') !== '1') {
      storeAudit(getItem, setItem, {
        type: 'data.cleanup',
        entityType: 'ap_client',
        entityId: 'repair',
        summary: 'Repaired duplicate clients',
        source: 'appt',
        actor: 'this device'
      });
      setItem('ys_client_repair_v1', '1');
    }
    return result;
  }

  function filterTombstones(records, tombs, entityType) {
    return (records || []).filter(function (r) { return r && !isTombstoned(tombs, entityType, r.id); });
  }

  var api = {
    localYMD: localYMD,
    dateSpoken: dateSpoken,
    prevYMD: prevYMD,
    nextYMD: nextYMD,
    daysBeforeToday: daysBeforeToday,
    defaultAddDate: defaultAddDate,
    needsPastDateConfirm: needsPastDateConfirm,
    localYM: localYM,
    startOfLocalWeek: startOfLocalWeek,
    centsOf: centsOf,
    addMoney: addMoney,
    splitCharge: splitCharge,
    isSchedulingRecord: isSchedulingRecord,
    countsTowardOwed: countsTowardOwed,
    visitEndMs: visitEndMs,
    needsClosing: needsClosing,
    applyFrozenSplit: applyFrozenSplit,
    owedCentsForRows: owedCentsForRows,
    sumPaymentCents: sumPaymentCents,
    runningBalance: runningBalance,
    activeSettlements: activeSettlements,
    planCloseSettlement: planCloseSettlement,
    canUndoSettlement: canUndoSettlement,
    undoSettlementRecord: undoSettlementRecord,
    allocateSettlements: allocateSettlements,
    mergeSettlementLists: mergeSettlementLists,
    latestLivePayment: latestLivePayment,
    doneMillisFromEvents: doneMillisFromEvents,
    splitAtLastPayment: splitAtLastPayment,
    allocateJobs: allocateJobs,
    tipLeftOffStatement: tipLeftOffStatement,
    salonOwedTipCents: salonOwedTipCents,
    mergeVisitLists: mergeVisitLists,
    monthlyStatements: monthlyStatements,
    payCycles: payCycles,
    finishedMonthsDue: finishedMonthsDue,
    statementText: statementText,
    periodTotals: periodTotals,
    periodBreakdown: periodBreakdown,
    migratedPaymentId: migratedPaymentId,
    migratePaidMonths: migratePaidMonths,
    mergePaymentLists: mergePaymentLists,
    periodBounds: periodBounds,
    auditMonthKey: auditMonthKey,
    makeAuditEvent: makeAuditEvent,
    appendAudit: appendAudit,
    mergeAuditLists: mergeAuditLists,
    mergeMonthIndex: mergeMonthIndex,
    storeAudit: storeAudit,
    readAudit: readAudit,
    moneySnap: moneySnap,
    planSaveEvents: planSaveEvents,
    planClientEdit: planClientEdit,
    planStatusEvent: planStatusEvent,
    followMoney: followMoney,
    csvEscape: csvEscape,
    toCsv: toCsv,
    csvPayments: csvPayments,
    csvSettlements: csvSettlements,
    csvAppointments: csvAppointments,
    csvAudit: csvAudit,
    tombstoneId: tombstoneId,
    makeTombstone: makeTombstone,
    isTombstoned: isTombstoned,
    mergeTombstoneLists: mergeTombstoneLists,
    filterTombstones: filterTombstones,
    bookingForRequest: bookingForRequest,
    priceShownForRequest: priceShownForRequest,
    cascadeClientToBookings: cascadeClientToBookings,
    linkOrCreateClients: linkOrCreateClients,
    repairClientData: repairClientData,
    applyClientRepair: applyClientRepair,
    isSampleAppt: isSampleAppt,
    isSampleClient: isSampleClient,
    isDeletedClientName: isDeletedClientName,
    dropSampleRows: dropSampleRows,
    purgeSamples: purgeSamples
  };

  root.YS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
