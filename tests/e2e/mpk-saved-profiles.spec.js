const {test, expect} = require('@playwright/test');
const fs = require('node:fs');
const plus = require('../../web/profiles/mpk-mini-plus.json');
const iv = require('../../web/profiles/mpk-mini-iv.json');

// Recorded read of the saved slot. The simulated keyboard rejects any flash write.
test('restores both saved setups and browses original Plus titles in RAM only', async ({page}) => {
  await page.addInitScript(
    saved => {
      const port = name =>
        Object.assign(new EventTarget(), {
          id: name,
          name,
          manufacturer: 'Akai',
          state: 'connected',
          open: async () => {},
        });
      const input = port('MPK mini Plus Port 1'),
        output = port(input.name),
        keys = port('MPK mini IV MIDI Port');
      window.slot8 = saved;
      window.ram = saved.slice();
      ram[7] = 0;
      window.writes = [];
      output.send = bytes => {
        if (bytes[4] === 100) {
          writes.push(Array.from(bytes));
          if (bytes[7] !== 0) throw new Error('Flash write attempted');
          ram = Array.from(bytes);
          ram[4] = 103;
        } else if (bytes[4] === 102) {
          const data = Uint8Array.from(bytes[7] === 8 ? saved : ram);
          if (bytes[7] === 0) window.lastReadTitle = String.fromCharCode(...data.slice(8, 24)).replace(/\0+$/, '');
          queueMicrotask(() => input.dispatchEvent(Object.assign(new Event('midimessage'), {data})));
        }
      };
      const access = {
        inputs: new Map([
          [input.id, input],
          [keys.id, keys],
        ]),
        outputs: new Map([[output.id, output]]),
      };
      Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => access});
      window.nextSong = () => {
        input.onmidimessage({data: [176, 116, 127]});
        input.onmidimessage({data: [176, 116, 0]});
      };
    },
    Array.from(fs.readFileSync('tests/fixtures/mpk-mini-plus-slot-8.syx')),
  );
  await page.goto('/');
  await page.locator('#performance-toggle').click();
  await page.locator('#perf-midi summary').click();
  const restore = page.locator('#performance-midi-restore');
  const status = page.locator('#performance-midi-status');
  const titleSwitch = page.locator('#performance-midi-song-titles');
  await restore.click();
  await expect(status).toHaveText('Restored mappings and sound');
  const state = () =>
    page.evaluate(() => ({
      patch: AfterhoursSynth.snapshot().id,
      device: JSON.parse(localStorage.getItem('afterhours-midi-device-v1')),
    }));
  expect(await page.evaluate(() => AfterhoursSynth.snapshot())).toMatchObject(plus.synth);
  expect((await state()).device.mappings).toEqual(
    plus.device.mappings.map(m => ({...m, device: 'Akai MPK mini Plus Port 1'})),
  );
  await page.evaluate(() => {
    slot8[24] ^= 1;
  });
  await titleSwitch.click();
  await expect(page.locator('#performance-midi-display-status')).toContainText('Install the AFTERHOURS program');
  await expect(titleSwitch).not.toBeChecked();
  expect(await page.evaluate(() => window.writes.length)).toBe(0);
  await page.evaluate(() => {
    slot8[24] ^= 1;
  });
  await titleSwitch.check();
  await expect(page.locator('#performance-midi-display-status')).toContainText('Song titles enabled');
  await page.evaluate(() => nextSong());
  await expect
    .poll(() => page.evaluate(() => window.lastReadTitle))
    .toBe(
      await page.evaluate(() => AfterhoursMPKProtocol.ascii(AfterhoursSongWorkflow.pending).slice(0, 16).trimEnd()),
    );
  const writes = await page.evaluate(() => window.writes);
  expect(writes.length).toBeGreaterThan(0);
  const reference = Array.from(fs.readFileSync('tests/fixtures/mpk-mini-plus-slot-8.syx'));
  for (const packet of writes) {
    expect(packet.slice(0, 8)).toEqual([240, 71, 127, 84, 100, 22, 78, 0]);
    expect(packet.slice(24)).toEqual(reference.slice(24));
  }
  await page.evaluate(() => {
    ram[100] ^= 1;
    nextSong();
  });
  await expect(page.locator('#performance-midi-display-status')).toContainText('RAM edits');
  expect(await page.evaluate(() => window.writes.length)).toBe(writes.length);
  await expect(titleSwitch).not.toBeChecked();
  await page.locator('#performance-midi-saved').selectOption('mpk-mini-iv');
  await restore.click();
  await expect.poll(async () => (await state()).patch).toBe(iv.synth.id);
  expect((await state()).device).toEqual(iv.device);
  await page.reload();
  expect((await state()).device).toEqual(iv.device);
  expect((await state()).patch).toBe(iv.synth.id);
});
