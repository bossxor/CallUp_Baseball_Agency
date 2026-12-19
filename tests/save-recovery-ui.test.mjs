import test from "node:test";
import assert from "node:assert/strict";

test("damaged save: request exact backup, cancel safely, then open a new office", async () => {
  const key = "callup-save-v1";
  const raw = "{unreadable";
  const values = new Map([[key, raw]]);
  const handlers = new Map();
  const focused = [];
  const root = {
    innerHTML: "",
    addEventListener(type, listener) { handlers.set(type, listener); },
    querySelector(selector) {
      if (selector === '#agency' && !this.innerHTML.includes('id="agency"')) return null;
      const action = selector.match(/^\[data-action="([^"]+)"\]$/);
      if (action && !this.innerHTML.includes('data-action="' + action[1] + '"')) return null;
      return {focus() {focused.push(selector);}};
    }
  };
  const downloads = [];
  let confirm = false, exported;
  Object.defineProperty(globalThis, "localStorage", {configurable: true, value: {
    getItem: k => values.get(k) ?? null,
    setItem: (k, value) => values.set(k, value),
    removeItem: k => values.delete(k)
  }});
  globalThis.document = {
    querySelector: () => root,
    createElement: () => ({click() { downloads.push(this.download); }})
  };
  globalThis.window = {
    clearTimeout() {}, setTimeout() {}, addEventListener() {}, confirm: () => confirm
  };
  URL.createObjectURL = blob => {exported = blob; return "blob:test";};
  URL.revokeObjectURL = () => {};
  const click = action => handlers.get("click")({target: {closest: () => ({dataset: {action}})}});
  const disabled = /class="primary full" disabled>사무실 열기/;
  await import("../dist/main.js");
  assert.match(root.innerHTML, disabled);
  await click("backup");
  assert.deepEqual(downloads, ["callup-save-recovery.json"]);
  assert.equal(await exported.text(), raw);
  assert.match(root.innerHTML, /data-action="discard-recovery"/);
  assert.equal(focused.at(-1), '[data-action="discard-recovery"]');
  await click("discard-recovery");
  assert.equal(focused.at(-1), '[data-action="discard-recovery"]');
  assert.equal(values.get(key), raw);
  assert.match(root.innerHTML, disabled);
  confirm = true;
  await click("discard-recovery");
  assert.equal(values.has(key), false);
  assert.equal(focused.at(-1), "#agency");
  assert.doesNotMatch(root.innerHTML, disabled);
  await import("../dist/main.js?reload=1");
  assert.doesNotMatch(root.innerHTML, disabled);
});
