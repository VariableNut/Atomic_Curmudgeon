import assert from "node:assert/strict";
import test from "node:test";
import { createCursorClient, formatCursorIdentity } from "../src/providers/cursor.ts";

test("formatCursorIdentity uses email when present", () => {
  assert.equal(
    formatCursorIdentity({
      apiKeyName: "Chief of Staff",
      userEmail: "john@example.com",
      userFirstName: "John",
    }),
    "Chief of Staff (john@example.com)",
  );
});

test("cursor status hits /v1/me with a bearer token", async () => {
  const cursor = createCursorClient({
    apiKey: "crsr_test",
    baseUrl: "https://api.cursor.com",
    defaultRepo: "https://github.com/VariableNut/Atomic_Curmudgeon",
    fetch: async (input, init) => {
      assert.equal(String(input), "https://api.cursor.com/v1/me");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer crsr_test");
      return new Response(
        JSON.stringify({ apiKeyName: "Chief of Staff", userEmail: "john@example.com" }),
        { status: 200 },
      );
    },
  });

  const me = await cursor.status();
  assert.ok(!("dryRun" in me));
  assert.equal("apiKeyName" in me && me.apiKeyName, "Chief of Staff");
});

test("cursor launch posts prompt and default repo", async () => {
  let body = "";
  const cursor = createCursorClient({
    apiKey: "crsr_test",
    baseUrl: "https://api.cursor.com",
    defaultRepo: "https://github.com/VariableNut/Atomic_Curmudgeon",
    fetch: async (input, init) => {
      assert.equal(String(input), "https://api.cursor.com/v1/agents");
      assert.equal(init?.method, "POST");
      body = String(init?.body);
      return new Response(
        JSON.stringify({
          agent: {
            id: "bc-123",
            url: "https://cursor.com/agents/bc-123",
            name: "Document the connector",
          },
          run: { id: "run-1", status: "CREATING" },
        }),
        { status: 200 },
      );
    },
  });

  const result = await cursor.launch({
    prompt: "Document the connector",
    ref: "main",
    autoCreatePR: true,
    name: "Document the connector",
  });

  assert.deepEqual(JSON.parse(body), {
    prompt: { text: "Document the connector" },
    repos: [
      {
        url: "https://github.com/VariableNut/Atomic_Curmudgeon",
        startingRef: "main",
      },
    ],
    name: "Document the connector",
    autoCreatePR: true,
  });
  assert.ok(!("dryRun" in result));
  assert.equal("agent" in result && result.agent.id, "bc-123");
});
