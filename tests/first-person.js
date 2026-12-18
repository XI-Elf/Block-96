// From the project root, start npm start, then run node tests/first-person.js.
// Use B96_SERVE=dist to check the bundled client. The browser profile is disposable.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function check() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: {width: 960, height: 540} });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 500));
    });
    const base = process.env.B96_SERVE === 'dist' ? '/dist/' : '/';
    await page.goto('http://127.0.0.1:8080' + base + '?seed=31337');
    await page.waitForFunction(() => window.B96_READY);
    await page.click('#start');
    await page.evaluate(() => WL_CLIENT_INTERNAL.startRaid());
    await page.click('.gp-row[data-id="vyshka"]');
    await page.click('#gangGo');
    await page.waitForFunction(() => B96_VIEW.fp && WL_CLIENT_INTERNAL.G.s.tick > 2 && WL_CLIENT_INTERNAL.G.mode === 'raid');
    const state = await page.evaluate(() => {
      const a = WL_AUDIO._state;
      const client = WL_CLIENT_INTERNAL;
      return [WL_START.gang(), WL_START.heritage(WL_START.gang()).kind, !!a.wind, a.ac.state,
        client.FPR.renderer.getContext().getError(), !!client.FPR.plate];
    });
    assert.deepEqual(state, ['vyshka','elf',true,'running',0,true]);
    await page.keyboard.press('Shift+m');
    await page.waitForFunction(() => WL_AUDIO._state.muted);
    await page.keyboard.press('Shift+m');
    await page.waitForFunction(() => !WL_AUDIO._state.muted);
    await page.keyboard.press('m');
    await page.waitForFunction(() => WL_MAP.isOpen());
    await page.keyboard.press('m');
    const result = await page.evaluate(() => {
      const client = WL_CLIENT_INTERNAL, s = client.G.s;
      s.terr.gangs.vyshka.reserve = 7;
      s.terr.gangs.vyshka.supplies = 0;
      s.players[client.LOCAL].looted = 3;
      client.finishRaid(true);
      const save = JSON.parse(localStorage.getItem('wastland.save.v1'));
      const g = save.terr.gangs.vyshka;
      return [save.raids.out, g.reserve, g.supplies, !!WL_AUDIO._state.wind];
    });
    assert.deepEqual(result, [1,7,3,false]);
    assert.deepEqual(errors, []);
    console.log('PASS first-person rendering, faction, sound, city map and extraction settlement');
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode=1; });
