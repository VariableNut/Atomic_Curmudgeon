import assert from "node:assert/strict";
import test from "node:test";
import { createGrokClient, extractGrokText } from "../src/providers/grok.ts";

test("extractGrokText reads Responses API output blocks", () => {
  const text = extractGrokText({
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: "hello from grok" }],
      },
    ],
  });
  assert.equal(text, "hello from grok");
});

test("extractGrokText prefers output_text", () => {
  assert.equal(extractGrokText({ output_text: "shortcut" }), "shortcut");
});

test("grok status lists model ids from GET /models", async () => {
  const requests: string[] = [];
  const grok = createGrokClient({
    apiKey: "xai-test",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-4.6",
    promptCacheKey: "atomic-curmudgeon",
    fetch: async (input) => {
      requests.push(String(input));
      return new Response(
        JSON.stringify({ data: [{ id: "grok-4.6" }, { id: "grok-4.5" }] }),
        { status: 200 },
      );
    },
  });

  const result = await grok.status();
  assert.deepEqual(result, { ok: true, models: ["grok-4.6", "grok-4.5"] });
  assert.deepEqual(requests, ["https://api.x.ai/v1/models"]);
});

test("grok chat posts to /responses with cache key and effort", async () => {
  let body = "";
  const grok = createGrokClient({
    apiKey: "xai-test",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-4.6",
    promptCacheKey: "atomic-curmudgeon",
    fetch: async (input, init) => {
      assert.equal(String(input), "https://api.x.ai/v1/responses");
      assert.equal(init?.method, "POST");
      body = String(init?.body);
      return new Response(
        JSON.stringify({
          id: "resp-1",
          model: "grok-4.6",
          status: "completed",
          output: [{ content: [{ type: "output_text", text: "pong" }] }],
        }),
        { status: 200 },
      );
    },
  });

  const result = await grok.chat({ prompt: "ping", effort: "low" });
  assert.deepEqual(JSON.parse(body), {
    model: "grok-4.6",
    input: "ping",
    prompt_cache_key: "atomic-curmudgeon",
    reasoning: { effort: "low" },
  });
  assert.ok(!("dryRun" in result));
  assert.equal("text" in result && result.text, "pong");
});
