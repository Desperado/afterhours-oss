'use strict';
// MPK mini IV and Plus II DAW protocol. Reference: Bitwig's official akai/mpkmk4 driver.
(function (root) {
  const uk = Object.fromEntries(
    Array.from('абвгґдеєжзиіїйклмнопрстуфхцчшщьюя').map((c, i) => [
      c,
      [
        'a',
        'b',
        'v',
        'h',
        'g',
        'd',
        'e',
        'ye',
        'zh',
        'z',
        'y',
        'i',
        'yi',
        'y',
        'k',
        'l',
        'm',
        'n',
        'o',
        'p',
        'r',
        's',
        't',
        'u',
        'f',
        'kh',
        'ts',
        'ch',
        'sh',
        'shch',
        '',
        'yu',
        'ya',
      ][i],
    ]),
  );
  const ascii = text =>
    String(text)
      .replace(/[А-Яа-яІіЇїЄєҐґ]/g, c => {
        const v = uk[c.toLowerCase()] || '';
        return c === c.toUpperCase() ? v.toUpperCase() : v;
      })
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 20);
  function protocol(product) {
    const command = (id, payload = []) => [
      0xf0,
      0x47,
      0,
      product,
      id,
      payload.length >> 7,
      payload.length & 127,
      ...payload,
      0xf7,
    ];
    return {
      command,
      inquiry: [0xf0, 0x7e, 0x7f, 6, 1, 0xf7],
      identity: b =>
        b.length >= 10 &&
        b[0] === 0xf0 &&
        b[1] === 0x7e &&
        b[3] === 6 &&
        b[4] === 2 &&
        b[5] === 0x47 &&
        b[6] === product &&
        b[7] === 0 &&
        b[8] === 0x19 &&
        b.at(-1) === 0xf7,
      parse: b =>
        b.length >= 8 &&
        b[0] === 0xf0 &&
        b[1] === 0x47 &&
        b[3] === product &&
        b.at(-1) === 0xf7 &&
        b[5] * 128 + b[6] === b.length - 8
          ? {id: b[4], payload: Array.from(b).slice(7, -1)}
          : null,
      // Three 24-point rows use the display height; 16-point rows crowd the top.
      row: line => command(0x14, [2, line, 0, 31, 63, line === 1 ? 0 : 31, 0, 0, 0]),
      text: (line, text) => command(0x10, [2, line, ...Array.from(ascii(text), c => c.charCodeAt(0)), 0]),
      light: (id, color, animation = 6) => [0x90 | animation, id, color],
      daw: port => /\bdaw\b/i.test(port?.name || '') && model(port.name) === (product === 0x5d ? miniIV : plusII),
      bankButton: product === 0x5d ? 12 : 83,
      relative: v => (v === 64 || v === 0 ? 0 : v < 64 ? v : v - 128),
    };
  }
  const miniIV = 'mpk-mini-iv',
    plusII = 'mpk-mini-plus-ii';
  function model(name) {
    if (/mpk[\s_-]*mini[\s_-]*iv\b/i.test(name)) return miniIV;
    if (/mpk[\s_-]*mini[\s_-]*plus[\s_-]*(ii|2)\b/i.test(name)) return plusII;
    return null;
  }
  const api = protocol(3),
    iv = protocol(0x5d);
  api.forProfile = profile => (profile === miniIV ? iv : api);
  api.ascii = ascii;
  api.inputModel = name => (/plugin|software|\bdin\b/i.test(name) ? null : model(name));
  if (typeof module === 'object') module.exports = api;
  else root.AfterhoursMPKProtocol = api;
})(typeof window === 'object' ? window : globalThis);
