import assert from "node:assert/strict";
import test from "node:test";

import { parsePage } from "./pagination.ts";

test("parsePage accepts positive safe integers", () => {
  assert.equal(parsePage("1"), 1);
  assert.equal(parsePage("42"), 42);
});

test("parsePage falls back to page one for malformed values", () => {
  assert.equal(parsePage(null), 1);
  assert.equal(parsePage(undefined), 1);
  assert.equal(parsePage("0"), 1);
  assert.equal(parsePage("-2"), 1);
  assert.equal(parsePage("1.5"), 1);
  assert.equal(parsePage("abc"), 1);
});
