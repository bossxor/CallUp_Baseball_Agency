import test from "node:test";
import assert from "node:assert/strict";
import {discardArchivedSave} from "../dist/save-recovery.js";
test("cancel leaves broken bytes; confirm clears only archived bytes", () => {
  const storage = new Map([["save", "broken"]]);
  const adapter = {getItem: key => storage.get(key) ?? null, removeItem: key => storage.delete(key)};
  assert.equal(discardArchivedSave(adapter, "save", "broken", () => false), false);
  assert.equal(storage.get("save"), "broken");
  assert.throws(() => discardArchivedSave(adapter, "save", "old", () => true), /바뀌었습니다/);
  assert.equal(storage.get("save"), "broken");
  assert.equal(discardArchivedSave(adapter, "save", "broken", () => true), true);
  assert.equal(storage.has("save"), false);
});
