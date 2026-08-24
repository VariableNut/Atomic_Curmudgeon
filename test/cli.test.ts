import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "../src/args.ts";
import { runCli, type CliIo } from "../src/cli.ts";
import { ConfigError, UsageError } from "../src/errors.ts";

function io(overrides: Partial<CliIo> = {}): CliIo & { out: string; err: string } {
  const cli: CliIo & { out: string; err: string } = {
    env: overrides.env ?? {},
    cwd: overrides.cwd ?? process.cwd(),
    fetch: overrides.fetch ?? (async () => new Response("{}", { status: 500 })),
    stdin: overrides.stdin ?? "",
    out: "",
    err: "",
    stdout: (text) => {
      cli.out += text;
    },
    stderr: (text) => {
      cli.err += text;
    },
  };
  return cli;
}

test("parseArgs accepts flags in any order", () => {
  const parsed = parseArgs(["--json", "grok", "chat", "--effort", "low", "hello", "world"]);
  assert.equal(parsed.json, true);
  assert.equal(parsed.effort, "low");
  assert.deepEqual(parsed.positionals, ["grok", "chat", "hello", "world"]);
});

test("help prints usage and examples", async () => {
  const cli = io();
  const code = await runCli(["--help"], cli);
  assert.equal(code, 0);
  assert.match(cli.out, /ac grok chat/);
  assert.match(cli.out, /CURSOR_API_KEY/);
  assert.match(cli.out, /Exit codes/);
});

test("status with no keys exits 2 and names both apps", async () => {
  const cli = io({ env: {} });
  const code = await runCli(["status"], cli);
  assert.equal(code, 2);
  assert.match(cli.out, /grok\s+skipped/);
  assert.match(cli.out, /cursor\s+skipped/);
});

test("grok chat without a key throws ConfigError", async () => {
  const cli = io({ env: {} });
  await assert.rejects(() => runCli(["grok", "chat", "hi"], cli), ConfigError);
});

test("unknown command is a usage error", async () => {
  const cli = io();
  await assert.rejects(() => runCli(["teleport"], cli), UsageError);
});

test("status --json reports a live grok connection", async () => {
  const cli = io({
    env: { XAI_API_KEY: "xai-test" },
    fetch: async (input) => {
      assert.equal(String(input), "https://api.x.ai/v1/models");
      return new Response(JSON.stringify({ data: [{ id: "grok-4.6" }] }), { status: 200 });
    },
  });
  const code = await runCli(["status", "--json"], cli);
  assert.equal(code, 0);
  const payload = JSON.parse(cli.out);
  assert.deepEqual(payload.grok, { ok: true, models: ["grok-4.6"] });
  assert.equal(payload.cursor.ok, false);
});

test("cursor launch --dry-run prints the agent create request", async () => {
  let called = false;
  const cli = io({
    env: { CURSOR_API_KEY: "crsr_test" },
    fetch: async () => {
      called = true;
      return new Response("{}", { status: 500 });
    },
  });
  const code = await runCli(
    ["cursor", "launch", "--dry-run", "--prompt", "Add tests", "--repo", "https://github.com/VariableNut/Atomic_Curmudgeon"],
    cli,
  );
  assert.equal(code, 0);
  assert.equal(called, false);
  const payload = JSON.parse(cli.out);
  assert.equal(payload.dryRun, true);
  assert.equal(payload.method, "POST");
  assert.equal(payload.url, "https://api.cursor.com/v1/agents");
  assert.equal(payload.body.prompt.text, "Add tests");
});
