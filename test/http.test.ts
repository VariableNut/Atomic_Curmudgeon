import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/errors.ts";
import { describeDryRun, isDryRun, requestJson } from "../src/http.ts";

test("requestJson returns a dry-run payload without calling fetch", async () => {
  let called = false;
  const result = await requestJson(
    {
      method: "POST",
      url: "https://api.x.ai/v1/responses",
      headers: { authorization: "Bearer secret" },
      body: { model: "grok-4.6", input: "hi" },
    },
    {
      dryRun: true,
      fetch: async () => {
        called = true;
        return new Response("{}");
      },
    },
  );
  assert.equal(called, false);
  assert.ok(isDryRun(result));
  assert.equal(result.method, "POST");
  assert.equal(result.url, "https://api.x.ai/v1/responses");
  assert.deepEqual(describeDryRun(result).headers, {
    authorization: "Bearer <redacted>",
    "content-type": "application/json",
  });
});

test("requestJson throws ApiError with status and server message", async () => {
  await assert.rejects(
    () =>
      requestJson(
        { url: "https://api.cursor.com/v1/me" },
        {
          fetch: async () =>
            new Response(JSON.stringify({ message: "Invalid API key" }), { status: 401 }),
        },
      ),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      assert.match(error.message, /HTTP 401/);
      assert.match(error.message, /Invalid API key/);
      return true;
    },
  );
});

test("requestJson parses JSON success bodies", async () => {
  const result = await requestJson<{ ok: boolean }>(
    { url: "https://example.test/ok" },
    {
      fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    },
  );
  assert.deepEqual(result, { ok: true });
});
