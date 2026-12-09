'use strict';
/* Loads the Rust/WebAssembly ladder filter into an audio context's worklet scope.
   Voices fall back to the Biquad filter until it is ready, or if it cannot load. */
(() => {
  // Worklet module maps remember rejected URLs. Retry only the failed module with a
  // fresh URL, keeping successful processor registrations and concurrent loads shared.
  const modules = new WeakMap(),
    ready = new WeakSet();
  function loadModule(ctx, path) {
    if (!modules.has(ctx)) modules.set(ctx, new Map());
    const cache = modules.get(ctx);
    const previous = cache.get(path);
    if (previous && (!previous.retryAt || Date.now() < previous.retryAt)) return previous.task;
    const attempt = previous ? previous.attempt + 1 : 0;
    const entry = {attempt, retryAt: 0};
    entry.task = ctx.audioWorklet.addModule(attempt ? path + '?retry=' + attempt : path).catch(error => {
      entry.retryAt = Date.now() + 1000;
      throw error;
    });
    cache.set(path, entry);
    return entry.task;
  }
  window.AfterhoursLadder = {
    loadModule,
    async prepare(ctx) {
      if (ready.has(ctx)) return true;
      if (!ctx.audioWorklet || typeof WebAssembly !== 'object') {
        window.AfterhoursLadder.failure = 'AudioWorklet or WebAssembly is not supported';
        return false;
      }
      try {
        await loadModule(ctx, '/ladder-wasm.js');
        // Load the shared dependency explicitly so a failed fetch gets its own retry URL.
        await loadModule(ctx, '/dsp-worklet.js');
        await loadModule(ctx, '/ladder-worklet.js');
        ready.add(ctx);
        return true;
      } catch (error) {
        window.AfterhoursLadder.failure = `${error?.name || 'Error'}: ${error?.message || error}`;
        return false;
      }
    },
    ready: ctx => ready.has(ctx),
    // `start` is the note's scheduled time; the processor stays alive at least until then.
    create(ctx, start = ctx.currentTime) {
      const node = new AudioWorkletNode(ctx, 'afterhours-ladder', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: {start},
      });
      const param = name => node.parameters.get(name);
      return {node, cutoff: param('cutoff'), detune: param('detune'), resonance: param('resonance')};
    },
  };
})();
