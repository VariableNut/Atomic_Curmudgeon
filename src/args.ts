export type ParsedArgs = {
  json: boolean;
  dryRun: boolean;
  help: boolean;
  version: boolean;
  model?: string;
  effort?: string;
  prompt?: string;
  repo?: string;
  ref?: string;
  name?: string;
  limit?: number;
  autoCreatePR: boolean;
  positionals: string[];
};

function takeValue(argv: string[], index: number, flag: string): { value: string; next: number } {
  const current = argv[index];
  const eq = current.indexOf("=");
  if (eq >= 0) {
    const value = current.slice(eq + 1);
    if (!value) {
      throw new Error(`${flag} needs a value`);
    }
    return { value, next: index };
  }
  const nextValue = argv[index + 1];
  if (!nextValue || nextValue.startsWith("-")) {
    throw new Error(`${flag} needs a value`);
  }
  return { value: nextValue, next: index + 1 };
}

export function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    json: false,
    dryRun: false,
    help: false,
    version: false,
    autoCreatePR: false,
    positionals: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") {
      parsed.positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "--json") {
      parsed.json = true;
      continue;
    }
    if (arg === "--dry-run") {
      parsed.dryRun = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      parsed.help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      parsed.version = true;
      continue;
    }
    if (arg === "--pr" || arg === "--auto-pr") {
      parsed.autoCreatePR = true;
      continue;
    }
    if (arg === "--model" || arg.startsWith("--model=")) {
      const taken = takeValue(argv, i, "--model");
      parsed.model = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--effort" || arg.startsWith("--effort=")) {
      const taken = takeValue(argv, i, "--effort");
      parsed.effort = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--prompt" || arg.startsWith("--prompt=")) {
      const taken = takeValue(argv, i, "--prompt");
      parsed.prompt = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--repo" || arg.startsWith("--repo=")) {
      const taken = takeValue(argv, i, "--repo");
      parsed.repo = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--ref" || arg.startsWith("--ref=")) {
      const taken = takeValue(argv, i, "--ref");
      parsed.ref = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--name" || arg.startsWith("--name=")) {
      const taken = takeValue(argv, i, "--name");
      parsed.name = taken.value;
      i = taken.next;
      continue;
    }
    if (arg === "--limit" || arg.startsWith("--limit=")) {
      const taken = takeValue(argv, i, "--limit");
      const limit = Number(taken.value);
      if (!Number.isInteger(limit) || limit < 1) {
        throw new Error("--limit must be a positive integer");
      }
      parsed.limit = limit;
      i = taken.next;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    }
    parsed.positionals.push(arg);
  }

  return parsed;
}

export function joinPrompt(flags: ParsedArgs, fromIndex = 0): string | undefined {
  if (flags.prompt) {
    return flags.prompt;
  }
  const rest = flags.positionals.slice(fromIndex).join(" ").trim();
  return rest || undefined;
}
