// Shared by the page and the two workers. Only dense integer indices enter Wasm.
(() => {
  const kernel = (globalThis.Lignees = {});
  kernel.ready = fetch("/layout.wasm")
    .then(async (r) => {
      if (!r.ok) throw Error("Moteur indisponible");
      const { instance } = await WebAssembly.instantiate(await r.arrayBuffer());
      const api = instance.exports;
      kernel.space = (items, position, spacing) => {
        const ptr = api.reserve(4 * items.length);
        const input = new Float64Array(
          api.memory.buffer,
          ptr,
          2 * items.length,
        );
        for (let i = 0; i < items.length; i++) {
          input[i * 2] = position(items[i], i);
          input[i * 2 + 1] = spacing(items[i], i);
        }
        api.space(items.length);
        return new Float64Array(api.memory.buffer, ptr, 2 * items.length);
      };
      kernel.descent = (order, starts, children, side) => {
        const n = side.length,
          count = order.length;
        const ptr = api.reserve(2 * count + 4 * n);
        const input = new Int32Array(api.memory.buffer, ptr, 2 * count + 2 * n);
        input.set(order);
        input.set(starts, count);
        input.set(children, count + n + 1);
        input.set(side, 2 * count + n);
        const width = api.descent(n, count);
        const x = new Float64Array(
          api.memory.buffer,
          ptr + 8 * (count + n),
          n,
        ).slice();
        return { width, x };
      };
      kernel.network = (n, links) => {
        const m = links.length / 3,
          ptr = api.reserve(4 * m + 2 * n);
        new Uint32Array(api.memory.buffer, ptr, 3 * m).set(links);
        const groups = api.solve(n, m);
        const flags = new Uint8Array(
          new Uint32Array(api.memory.buffer, ptr + 12 * m, m),
        );
        const xy = new Float32Array(
          api.memory.buffer,
          ptr + 16 * m,
          n * 2,
        ).slice();
        return { flags, xy, groups };
      };
      return true;
    })
    .catch(() => false);
  if (
    typeof document === "undefined" &&
    self.location.pathname === "/kernel.js"
  ) {
    self.onmessage = async ({ data: { n, links } }) => {
      if (!(await kernel.ready)) return self.postMessage(null);
      try {
        const result = kernel.network(n, links);
        self.postMessage(result, [result.flags.buffer, result.xy.buffer]);
      } catch {
        self.postMessage(null);
      }
    };
  }
})();
