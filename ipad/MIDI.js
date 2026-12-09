'use strict';
// Adapt the studio's Web MIDI calls to the iPad's CoreMIDI endpoints.
(() => {
  if (location.origin !== 'http://127.0.0.1:38765') return;
  const native = window.webkit.messageHandlers.studioMIDI;
  const access = {inputs: new Map(), outputs: new Map(), onstatechange: null};
  const report = error => window.dispatchEvent(new CustomEvent('afterhours:midistatus', {detail: String(error)}));

  class Port extends EventTarget {
    constructor(info) {
      super();
      Object.assign(this, info);
      this.state = 'connected';
      this.pending = [];
      this.running = 0;
    }
    async open() {
      if (this.state !== 'connected') throw new Error('MIDI device disconnected');
      return this;
    }
    send(data, time = 0) {
      if (this.state === 'connected')
        native
          .postMessage({op: 'send', id: this.id, bytes: Array.from(data), delay: Math.max(0, time - performance.now())})
          .catch(report);
    }
    clear() {
      if (this.state === 'connected') native.postMessage({op: 'clear', id: this.id}).catch(report);
    }
    emit(bytes) {
      const event = Object.assign(new Event('midimessage'), {data: Uint8Array.from(bytes)});
      this.onmidimessage?.(event);
      this.dispatchEvent(event);
    }
    receive(bytes) {
      // CoreMIDI packets may contain several events or just part of a SysEx dump.
      for (const byte of bytes) {
        if (byte >= 0xf8) {
          this.emit([byte]);
          continue;
        }
        if (byte === 0xf7 && this.pending[0] === 0xf0) {
          this.pending.push(byte);
          this.emit(this.pending);
          this.pending = [];
        } else if (byte >= 0x80) {
          this.running = byte < 0xf0 ? byte : 0;
          this.pending = [byte];
          if (byte >= 0xf4) {
            if (byte === 0xf6) this.emit(this.pending);
            this.pending = [];
          }
        } else {
          if (!this.pending.length) {
            if (!this.running) continue;
            this.pending.push(this.running);
          }
          this.pending.push(byte);
          const status = this.pending[0];
          if (status === 0xf0) {
            if (this.pending.length >= 65535) this.pending = [];
          } else if (this.pending.length === ((status & 0xe0) === 0xc0 || status === 0xf1 || status === 0xf3 ? 2 : 3)) {
            this.emit(this.pending);
            this.pending = [];
          }
        }
      }
    }
  }

  function ports(list) {
    for (const [type, map] of [
      ['input', access.inputs],
      ['output', access.outputs],
    ]) {
      const next = new Set();
      for (const info of list.filter(port => port.type === type)) {
        next.add(info.id);
        const port = map.get(info.id);
        if (port) Object.assign(port, info);
        else map.set(info.id, new Port(info));
      }
      for (const [id, port] of map) {
        if (next.has(id)) continue;
        port.state = 'disconnected';
        map.delete(id);
      }
    }
    access.onstatechange?.();
  }
  window.afterhoursCoreMIDI = {ports, receive: (id, bytes) => access.inputs.get(id)?.receive(bytes)};
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    value: async () => {
      ports(await native.postMessage({op: 'connect'}));
      return access;
    },
  });
})();
