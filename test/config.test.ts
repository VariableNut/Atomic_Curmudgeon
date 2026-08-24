import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadConfig, loadDotEnv, requireCursorKey, requireXaiKey } from "../src/config.ts";
import { ConfigError } from "../src/errors.ts";

test("loadConfig uses defaults and trims keys", () => {
  const config = loadConfig({
    XAI_API_KEY: "  xai-test  ",
    CURSOR_API_KEY: "crsr_test",
  });
  assert.equal(config.xaiApiKey, "xai-test");
  assert.equal(config.cursorApiKey, "crsr_test");
  assert.equal(config.xaiBaseUrl, "https://api.x.ai/v1");
  assert.equal(config.cursorBaseUrl, "https://api.cursor.com");
  assert.equal(config.xaiModel, "grok-4.6");
});

test("loadConfig strips trailing slashes from base URLs", () => {
  const config = loadConfig({
    XAI_BASE_URL: "https://api.x.ai/v1/",
    CURSOR_BASE_URL: "https://api.cursor.com/",
  });
  assert.equal(config.xaiBaseUrl, "https://api.x.ai/v1");
  assert.equal(config.cursorBaseUrl, "https://api.cursor.com");
});

test("requireXaiKey explains how to get a key", () => {
  assert.throws(() => requireXaiKey(loadConfig({})), (error: unknown) => {
    assert.ok(error instanceof ConfigError);
    assert.match(error.message, /console\.x\.ai/);
    assert.equal(error.exitCode, 2);
    return true;
  });
});

test("requireCursorKey explains how to get a key", () => {
  assert.throws(() => requireCursorKey(loadConfig({})), (error: unknown) => {
    assert.ok(error instanceof ConfigError);
    assert.match(error.message, /cursor\.com\/dashboard\/api/);
    return true;
  });
});

test("loadDotEnv fills missing values without clobbering process env", () => {
  const dir = mkdtempSync(join(tmpdir(), "ac-env-"));
  writeFileSync(join(dir, ".env"), 'XAI_API_KEY="from-file"\nCURSOR_API_KEY=from-file\n');
  const env: Record<string, string | undefined> = { XAI_API_KEY: "already-set" };
  loadDotEnv(dir, env);
  assert.equal(env.XAI_API_KEY, "already-set");
  assert.equal(env.CURSOR_API_KEY, "from-file");
});
