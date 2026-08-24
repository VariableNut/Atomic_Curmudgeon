import { pathToFileURL } from "node:url";
import { joinPrompt, parseArgs, type ParsedArgs } from "./args.ts";
import {
  loadConfig,
  loadDotEnv,
  requireCursorKey,
  requireXaiKey,
  type AppConfig,
} from "./config.ts";
import { CliError, UsageError } from "./errors.ts";
import { describeDryRun, isDryRun, type FetchLike } from "./http.ts";
import { createCursorClient, formatCursorIdentity } from "./providers/cursor.ts";
import { createGrokClient } from "./providers/grok.ts";

export const VERSION = "0.1.0";

export type CliIo = {
  env: NodeJS.ProcessEnv;
  cwd: string;
  fetch: FetchLike;
  stdin: string;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

const HELP = `Atomic Curmudgeon connection CLI

Talk to the Grok app via the xAI API, and to the Cursor app via Cloud Agents.

Usage:
  ac status [--json]
  ac grok status [--json] [--dry-run]
  ac grok models [--json] [--dry-run]
  ac grok chat [--model ID] [--effort low|medium|high|xhigh] [--json] [--dry-run] PROMPT
  ac cursor status [--json] [--dry-run]
  ac cursor models [--json] [--dry-run]
  ac cursor agents [--limit N] [--json] [--dry-run]
  ac cursor launch --prompt TEXT [--repo URL] [--ref BRANCH] [--model ID] [--name NAME] [--pr] [--json] [--dry-run]

Examples:
  ac status
  ac grok chat "Summarize what Atomic Curmudgeon should do next"
  ac cursor launch --prompt "Add a health endpoint" --repo https://github.com/VariableNut/Atomic_Curmudgeon

Keys:
  XAI_API_KEY       https://console.x.ai/team/default/api-keys
  CURSOR_API_KEY    https://cursor.com/dashboard/api

Exit codes:
  0 success   1 usage error   2 missing key   3 API/network error
`;

function print(io: CliIo, value: unknown, json: boolean): void {
  if (json) {
    io.stdout(`${JSON.stringify(value, null, 2)}\n`);
    return;
  }
  if (typeof value === "string") {
    io.stdout(value.endsWith("\n") ? value : `${value}\n`);
    return;
  }
  io.stdout(`${JSON.stringify(value, null, 2)}\n`);
}

function failUsage(message: string): never {
  throw new UsageError(`${message}\n\n${HELP.trimEnd()}`);
}

export async function runCli(argv: string[], io: CliIo): Promise<number> {
  let flags: ParsedArgs;
  try {
    flags = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`${message}\n\n${HELP.trimEnd()}`);
  }

  if (flags.version && flags.positionals.length === 0 && !flags.help) {
    print(io, VERSION, flags.json);
    return 0;
  }

  if (flags.help && flags.positionals.length === 0) {
    print(io, HELP.trimEnd(), false);
    return 0;
  }

  const env = { ...io.env };
  loadDotEnv(io.cwd, env);
  const config = loadConfig(env);
  const [command, subcommand] = flags.positionals;

  if (!command || command === "help") {
    print(io, HELP.trimEnd(), false);
    return 0;
  }

  if (command === "status") {
    return statusBoth(flags, config, io);
  }

  if (command === "grok") {
    return grokCommand(subcommand, flags, config, io);
  }

  if (command === "cursor") {
    return cursorCommand(subcommand, flags, config, io);
  }

  failUsage(`Unknown command: ${command}`);
}

async function statusBoth(flags: ParsedArgs, config: AppConfig, io: CliIo): Promise<number> {
  const report: Record<string, unknown> = {};
  const lines: string[] = [];
  let configured = 0;
  let failed = 0;

  if (config.xaiApiKey) {
    configured += 1;
    try {
      const grok = createGrokClient({
        apiKey: config.xaiApiKey,
        baseUrl: config.xaiBaseUrl,
        model: config.xaiModel,
        promptCacheKey: config.promptCacheKey,
        fetch: io.fetch,
        dryRun: flags.dryRun,
      });
      const result = await grok.status();
      if (isDryRun(result)) {
        report.grok = describeDryRun(result);
        lines.push("grok    dry-run");
      } else {
        report.grok = { ok: true, models: result.models };
        lines.push(`grok    ok       ${summarizeList(result.models)}`);
      }
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      report.grok = { ok: false, error: message };
      lines.push(`grok    error    ${message}`);
    }
  } else {
    report.grok = { ok: false, error: "XAI_API_KEY is not set" };
    lines.push("grok    skipped  XAI_API_KEY is not set");
  }

  if (config.cursorApiKey) {
    configured += 1;
    try {
      const cursor = createCursorClient({
        apiKey: config.cursorApiKey,
        baseUrl: config.cursorBaseUrl,
        defaultRepo: config.cursorDefaultRepo,
        fetch: io.fetch,
        dryRun: flags.dryRun,
      });
      const result = await cursor.status();
      if (isDryRun(result)) {
        report.cursor = describeDryRun(result);
        lines.push("cursor  dry-run");
      } else {
        report.cursor = { ok: true, me: result };
        lines.push(`cursor  ok       ${formatCursorIdentity(result)}`);
      }
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      report.cursor = { ok: false, error: message };
      lines.push(`cursor  error    ${message}`);
    }
  } else {
    report.cursor = { ok: false, error: "CURSOR_API_KEY is not set" };
    lines.push("cursor  skipped  CURSOR_API_KEY is not set");
  }

  print(io, flags.json ? report : lines.join("\n"), flags.json);

  if (failed > 0) {
    return 3;
  }
  if (configured === 0) {
    return 2;
  }
  return 0;
}

async function grokCommand(
  subcommand: string | undefined,
  flags: ParsedArgs,
  config: AppConfig,
  io: CliIo,
): Promise<number> {
  if (!subcommand || flags.help) {
    print(
      io,
      `ac grok status|models|chat

Examples:
  ac grok status
  ac grok models --json
  ac grok chat --effort low "Ping Grok"`,
      false,
    );
    return subcommand ? 0 : 1;
  }

  const grok = createGrokClient({
    apiKey: requireXaiKey(config),
    baseUrl: config.xaiBaseUrl,
    model: flags.model ?? config.xaiModel,
    promptCacheKey: config.promptCacheKey,
    fetch: io.fetch,
    dryRun: flags.dryRun,
  });

  if (subcommand === "status") {
    const result = await grok.status();
    return emit(result, flags, io, (value) => `grok ok (${summarizeList(value.models)})`);
  }

  if (subcommand === "models") {
    const result = await grok.listModels();
    return emit(result, flags, io, (models) => models.map((model) => model.id).join("\n"));
  }

  if (subcommand === "chat") {
    const prompt = joinPrompt(flags, 2) ?? io.stdin.trim();
    if (!prompt) {
      failUsage("grok chat needs a prompt as arguments, --prompt, or stdin");
    }
    const result = await grok.chat({
      prompt,
      model: flags.model,
      effort: flags.effort,
    });
    return emit(result, flags, io, (value) => value.text || "(empty Grok response)");
  }

  failUsage(`Unknown grok command: ${subcommand}`);
}

async function cursorCommand(
  subcommand: string | undefined,
  flags: ParsedArgs,
  config: AppConfig,
  io: CliIo,
): Promise<number> {
  if (!subcommand || flags.help) {
    print(
      io,
      `ac cursor status|models|agents|launch

Examples:
  ac cursor status
  ac cursor agents --limit 5 --json
  ac cursor launch --prompt "Open a PR that documents the connector" --pr`,
      false,
    );
    return subcommand ? 0 : 1;
  }

  const cursor = createCursorClient({
    apiKey: requireCursorKey(config),
    baseUrl: config.cursorBaseUrl,
    defaultRepo: flags.repo ?? config.cursorDefaultRepo,
    fetch: io.fetch,
    dryRun: flags.dryRun,
  });

  if (subcommand === "status") {
    const result = await cursor.status();
    return emit(result, flags, io, (me) => `cursor ok (${formatCursorIdentity(me)})`);
  }

  if (subcommand === "models") {
    const result = await cursor.listModels();
    return emit(result, flags, io, (models) =>
      models.map((model) => model.displayName ? `${model.id}\t${model.displayName}` : model.id).join("\n"),
    );
  }

  if (subcommand === "agents") {
    const result = await cursor.listAgents(flags.limit ?? 20);
    return emit(result, flags, io, (agents) => {
      if (agents.length === 0) {
        return "No Cursor agents found.";
      }
      return agents
        .map((agent) => `${agent.id}\t${agent.status ?? "?"}\t${agent.name ?? "(unnamed)"}\t${agent.url ?? ""}`)
        .join("\n");
    });
  }

  if (subcommand === "launch") {
    const prompt = flags.prompt ?? joinPrompt(flags, 2) ?? io.stdin.trim();
    if (!prompt) {
      failUsage("cursor launch needs --prompt TEXT (or a prompt on stdin)");
    }
    const result = await cursor.launch({
      prompt,
      repo: flags.repo,
      ref: flags.ref,
      model: flags.model,
      name: flags.name,
      autoCreatePR: flags.autoCreatePR,
    });
    return emit(result, flags, io, (value) => {
      const agent = "agent" in value ? value.agent : undefined;
      if (!agent) {
        return JSON.stringify(value, null, 2);
      }
      const runId = "run" in value ? value.run?.id : undefined;
      return [`launched ${agent.id}`, agent.url, runId ? `run ${runId}` : undefined]
        .filter(Boolean)
        .join("\n");
    });
  }

  failUsage(`Unknown cursor command: ${subcommand}`);
}

function emit<T>(
  result: T,
  flags: ParsedArgs,
  io: CliIo,
  format: (value: Exclude<T, { dryRun: true }>) => string,
): number {
  if (isDryRun(result)) {
    print(io, describeDryRun(result), true);
    return 0;
  }
  print(io, flags.json ? result : format(result as Exclude<T, { dryRun: true }>), flags.json);
  return 0;
}

function summarizeList(values: string[]): string {
  if (values.length === 0) {
    return "no models";
  }
  const preview = values.slice(0, 8).join(", ");
  return values.length > 8 ? `${preview}, +${values.length - 8} more` : preview;
}

async function main(): Promise<void> {
  const io: CliIo = {
    env: process.env,
    cwd: process.cwd(),
    fetch,
    stdin: "",
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  };

  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(Buffer.from(chunk));
    }
    io.stdin = Buffer.concat(chunks).toString("utf8");
  }

  try {
    const code = await runCli(process.argv.slice(2), io);
    process.exitCode = code;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`${message}\n`);
    process.exitCode = error instanceof CliError ? error.exitCode : 3;
  }
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  void main();
}
