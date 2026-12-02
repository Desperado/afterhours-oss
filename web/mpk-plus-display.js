'use strict';
// The original Plus shows its RAM program name on Home. Program dumps also contain the sequencer.
async function startPlusSongDisplay({input, output}, selectedTitle, active, onError) {
  const header = [240, 71, 127, 84, 103, 22, 78];
  function read(slot) {
    return new Promise((resolve, reject) => {
      function finish() {
        clearTimeout(timer);
        input.removeEventListener('midimessage', receive);
      }
      function receive({data}) {
        if (data.length !== 2902 || !header.every((b, i) => data[i] === b) || data[7] !== slot || data.at(-1) !== 247)
          return;
        finish();
        resolve(Uint8Array.from(data));
      }
      const timer = setTimeout(() => {
        finish();
        reject(new Error('MPK mini Plus read timed out'));
      }, 1200);
      input.addEventListener('midimessage', receive);
      try {
        output.send([240, 71, 127, 84, 102, 0, 1, slot, 247]);
      } catch (error) {
        finish();
        reject(error);
      }
    });
  }
  await input.open();
  await output.open();
  const saved = await read(8);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', saved));
  // Fingerprint of the hardware readback of the distributed AFTERHOURS editor program in slot 8.
  if (
    Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !==
    '55a73dded07f1f962389413cedc238d881b68ed26cca52387c1bffe99fc4ede0'
  )
    throw new Error('Install the AFTERHOURS program in slot 8 first');
  let lastTitle = 'AFTERHOURS',
    busy = false,
    queued = false,
    timer;
  async function update() {
    if (!active()) return;
    if (busy) {
      queued = true;
      return;
    }
    busy = true;
    try {
      const current = await read(0);
      if (!active()) return;
      const name = String.fromCharCode(...current.slice(8, 24)).replace(/\0+$/, '');
      if (!current.subarray(24).every((b, i) => b === saved[i + 24]) || !['AFTERHOURS', lastTitle].includes(name))
        throw new Error('Save any RAM edits, then reselect AFTERHOURS in slot 8');
      const title = AfterhoursMPKProtocol.ascii(selectedTitle() || '')
        .slice(0, 16)
        .trimEnd();
      if (!title || title === name) return;
      const expected = current.slice();
      for (let i = 0; i < 16; i++) expected[8 + i] = title.charCodeAt(i) || 0;
      const write = expected.slice();
      write[4] = 100; // Program write. read(0) above guarantees the destination byte is RAM.
      output.send(write);
      await new Promise(resolve => setTimeout(resolve, 200));
      if (!active()) return;
      const actual = await read(0);
      if (!expected.every((b, i) => b === actual[i])) throw new Error('Song title RAM readback differed');
      lastTitle = title;
    } finally {
      busy = false;
      if (queued && active()) {
        queued = false;
        schedule();
      }
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => update().catch(onError), 250);
  }
  await update();
  return schedule;
}
