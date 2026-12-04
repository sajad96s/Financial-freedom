import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withApp } from './helpers.mjs';
import { buildMessage } from '../push/message.mjs';

const FIXTURE = [
  'Demo Market | 200 | 35 | 6 | 2026-03-09',
  'Demo Supplies | 100 | 20 | 5 | 2026-03-12',
  'Demo Later | 71 | 10 | 8 | 2026-03-13',
  'Demo Final | 12.39 | 12.50 | 1',
].join('\n');

test('Affirm uses the Friday through Thursday cutoff, full payments and per-loan destinations', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-03-06T12:00:00'));
  await page.evaluate(text => {
    importAffirmSeed(text);
    state.affirm[1].account='business';
    state.funds.family.weekly=40;
    state.funds.truck.weekly=60;
    acct('personal').balance=-15;
    ui.deposit='300'; render();
  }, FIXTURE);
  assert.match(await page.locator('#split').textContent(), /Affirm due this week: \$55\.00/);
  assert.match(await page.locator('#split').textContent(), /Cover negative balance: \$15\.00/);
  assert.equal(await page.evaluate(() => computeSplit().personal),130);
  await page.getByRole('button',{name:'Affirm due this week: $55.00'}).click();
  assert.match(await page.locator('#sheetBody').textContent(), /Demo MarketMar 9 · Payments only/);
  assert.match(await page.locator('#sheetBody').textContent(), /Demo SuppliesMar 12 · Business checking/);
  assert.doesNotMatch(await page.locator('#sheetBody').textContent(), /Demo Later|Demo Final/);
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.locator('[data-act="log-week"]').click();
  const balances=()=>page.evaluate(()=>['payments','business','personal'].map(k=>acct(k).balance));
  assert.deepEqual(await balances(),[35,20,130]);
  page.once('dialog',d=>d.accept());
  await page.locator('[data-act="log-week"]').click();
  assert.deepEqual(await balances(),[35,20,130]);
}));

test('Affirm final payment hides the card, retains history and supports undo', () => withApp({}, async page => {
  await page.clock.setFixedTime(new Date('2026-03-06T12:00:00'));
  await page.evaluate(text=>{ importAffirmSeed(text); ui.tab='debts'; render(); },FIXTURE);
  await page.locator('#affirm .card.debt').filter({hasText:'Demo Final'}).getByRole('button',{name:'Mark paid',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Demo Final'}).count(),0);
  assert.match(await page.locator('#toast').textContent(), /Demo Final paid off/);
  assert.deepEqual(await page.evaluate(()=>{
    const x=state.affirm.find(x=>x.name==='Demo Final');
    return [x.remaining,x.status,x.payoffDate,billsIn(monthStart(),nextMonthStart())];
  }),[0,'paidOff','2026-03-06',12.39]);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Demo Final'}).count(),1);
  assert.equal(await page.evaluate(()=>billsIn(monthStart(),nextMonthStart())),0);
}));

test('Affirm keeps the original due day after a short month and expires undo after five seconds', () => withApp({}, async page => {
  await page.clock.install({time:new Date('2026-01-31T12:00:00')});
  await page.evaluate(()=>{
    importAffirmSeed('Example | 90 | 30 | 3 | 2026-01-31');
    affirmPaid(state.affirm[0].id);
  });
  assert.equal(await page.evaluate(()=>state.affirm[0].nextDue),'2026-02-28');
  await page.clock.fastForward(5001);
  assert.equal(await page.getByRole('button',{name:'Undo',exact:true}).count(),0);
  await page.evaluate(()=>affirmPaid(state.affirm[0].id));
  assert.equal(await page.evaluate(()=>state.affirm[0].nextDue),'2026-03-31');
}));

test('Affirm seed is repeatable after balance changes and state merges by item', () => withApp({}, async page => {
  const result=await page.evaluate(text=>{
    const first=importAffirmSeed(text), id=state.affirm[0].id;
    affirmPaid(id);
    const second=importAffirmSeed(text);
    const other=seed();
    other.affirm=state.affirm.slice(0,1).map(x=>({...x, _u:x._u+1, remaining:100}));
    const merged=mergeStates(state,other);
    return [first,second,merged.affirm.length,merged.affirm.find(x=>x.id===id).remaining,
      state.affirm.filter(x=>x.estimated && !x.dueDay).length];
  },FIXTURE);
  assert.deepEqual(result,[4,0,4,100,1]);
}));

test('Affirm screenshot data is reviewed before updating an existing loan', () => withApp({}, async page => {
  await page.evaluate(()=>{
    importAffirmSeed('Example Market | 120 | 30 | 4 | 2026-03-09');
    const extracts=['Overview\nMerchant: Example Market\nRemaining balance $120.00\n4 payments left',
      'Plan timeline\nMonthly payment $31.00\nNext payment Mar 9, 2026'];
    window.__FF_TEST__.ocr=async ()=>extracts.shift();
  });
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nZ4AAAAASUVORK5CYII=','base64');
  await page.locator('#affirmFile').setInputFiles(['overview.png','timeline.png'].map(name=>({name,mimeType:'image/png',buffer:png})));
  assert.equal(await page.locator('#afDate').inputValue(),'2026-03-09');
  assert.equal(await page.locator('#afPayment').inputValue(),'31');
  assert.equal(await page.evaluate(()=>state.affirm[0].payment),30);
  await page.getByRole('button',{name:'Save',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>state.affirm.map(x=>x.payment)),[31]);
}));

test('Affirm reminder shares the existing timing and excludes paid-off or undated plans', () => {
  const loan={name:'Example',remaining:12.39,payment:12.50,paymentsLeft:1,nextDue:'2026-03-09',dueDay:9};
  const state={affirm:[loan,{...loan,name:'Paid off',status:'paidOff'},{...loan,name:'Unknown',dueDay:null},{...loan,name:'Later',nextDue:'2026-03-10'}]};
  assert.equal(buildMessage(state,'2026-03-06').body,'Example (Affirm) $12.39 due in 3 days');
  assert.equal(buildMessage(state,'2026-03-05'),null);
});

for (const width of [375, 1440]){
  test(`Affirm cards fit at ${width}px and show progress, the Friday window and the last payoff month`, () => withApp({width}, async page => {
    await page.clock.setFixedTime(new Date('2026-03-06T12:00:00'));
    await page.evaluate(text => {
      importAffirmSeed(text + '\nExample Restaurant and Dessert Delivery via DoorDash (4 of 12) | 90 | 10 | 9');
      state.affirm.find(x => x.name === 'Demo Market').originalTotal = 400;
      ui.tab = 'debts';
      render();
    }, FIXTURE);
    const section = page.locator('#affirm');
    assert.match(await section.textContent(), /Debt-free: October 2026/);
    assert.equal(await section.getByText('Due this week', {exact:true}).count(), 2);
    const later = section.locator('.debt').filter({hasText:'Demo Later'});
    assert.equal(await later.getByText('Due this week').count(), 0);
    assert.equal(await section.getByRole('progressbar', {name:'Demo Market payoff progress'}).getAttribute('aria-valuenow'), '50');
    const restaurant = section.locator('.debt').filter({hasText:'Example Restaurant'});
    assert.equal(await restaurant.getByRole('progressbar').getAttribute('aria-valuenow'), '25');
    assert.equal(await restaurant.getByText('Add due day').isVisible(), true);
    assert.match(await restaurant.locator('.bar > i').evaluate(el => getComputedStyle(el).backgroundImage), /linear-gradient/);
    assert.equal(await restaurant.locator('.affirm-name').evaluate(el => getComputedStyle(el).textOverflow), 'ellipsis');
    const dimensions = await section.locator('.debt').evaluateAll(cards => cards.map(card => card.scrollWidth <= card.clientWidth));
    assert.ok(dimensions.every(Boolean));
  }));
}
