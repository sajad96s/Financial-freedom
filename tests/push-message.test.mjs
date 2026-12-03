import test from 'node:test';
import assert from 'node:assert/strict';
import { localParts, buildMessage, LEAD_DAYS } from '../push/message.mjs';

const bill = (o) => ({ id: 'b', name: 'Car loan', kind: 'loan', payment: 412, freq: 'monthly', dueDay: 15, history: [], ...o });
const T = '2026-12-10';
const msg = (debts, subs = [], today = T) => buildMessage({ debts, subs }, today);

test('lead days is 3', () => assert.equal(LEAD_DAYS, 3));

test('nothing due -> null', () => assert.equal(msg([bill({ dueDay: 20 })]), null));

test('due today / tomorrow / in 3 days', () => {
  assert.deepEqual(msg([bill({ dueDay: 10 })]), { title: 'Financial Freedom', body: 'Car loan $412.00 due today' });
  assert.equal(msg([bill({ dueDay: 11 })]).body, 'Car loan $412.00 due tomorrow');
  assert.equal(msg([bill({ dueDay: 13 })]).body, 'Car loan $412.00 due in 3 days');
});

test('4 days out excluded', () => assert.equal(msg([bill({ dueDay: 14 })]), null));

test('paid this month excluded', () => {
  assert.equal(msg([bill({ dueDay: 11, history: [{ date: '2026-12-02', amount: 412 }] })]), null);
  assert.ok(msg([bill({ dueDay: 11, history: [{ date: '2026-11-11', amount: 412 }] })]));
});

test('weekly, varies, no due day excluded', () => {
  assert.equal(msg([bill({ freq: 'weekly', dueDay: 11 })]), null);
  assert.equal(msg([bill({ freq: 'varies', dueDay: 11 })]), null);
  assert.equal(msg([bill({ dueDay: null })]), null);
});

test('short month clamp', () => {
  assert.equal(msg([bill({ dueDay: 31 })], [], '2027-02-26').body, 'Car loan $412.00 due in 2 days');
});

test('month-end wrap', () => {
  assert.equal(msg([bill({ dueDay: 1 })], [], '2026-12-30').body, 'Car loan $412.00 due in 2 days');
  assert.ok(msg([bill({ dueDay: 1, history: [{ date: '2026-12-01' }] })], [], '2026-12-30'));
  assert.equal(msg([bill({ dueDay: 1, history: [{ date: '2027-01-01' }] })], [], '2026-12-30'), null);
});

test('sorted soonest first, amounts formatted', () => {
  const r = msg([bill({ name: 'Rent', dueDay: 13, payment: 1234.5 }), bill({ id: 'c', name: 'Phone', dueDay: 10, payment: 85 })]);
  assert.equal(r.body, 'Phone $85.00 due today\nRent $1,234.50 due in 3 days');
});

test('subscription tomorrow only', () => {
  const s = (day) => [{ id: 's', name: 'Netflix', amount: 15.49, day }];
  assert.equal(msg([], s(11)).body, 'Netflix $15.49 renews tomorrow');
  assert.equal(msg([], s(12)), null);
  assert.equal(msg([], s(10)), null);
});

test('junk input does not throw', () => {
  assert.equal(buildMessage(null, T), null);
  assert.equal(buildMessage({ debts: 'x' }, T), null);
  assert.equal(msg([bill({ dueDay: 10, payment: 'abc' })]).body, 'Car loan $0.00 due today');
  assert.equal(buildMessage({ debts: [null, 3], subs: [null] }, T), null);
});

test('localParts', () => {
  assert.deepEqual(localParts(new Date('2026-12-04T06:30:00Z'), 'America/Los_Angeles'), { ymd: '2026-12-03', hour: 22 });
});
