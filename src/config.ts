import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ConfigError } from "./errors.ts";

export const DEFAULT_XAI_BASE_URL = "https://api.x.ai/v1";
export const DEFAULT_CURSOR_BASE_URL = "https://api.cursor.com";
export const DEFAULT_GROK_MODEL = "grok-4.6";
export const DEFAULT_CURSOR_REPO = "https://github.com/VariableNut/Atomic_Curmudgeon";
export const DEFAULT_PROMPT_CACHE_KEY = "atomic-curmudgeon";

export type EnvMap = Record<string, string | undefined>;

export type AppConfig = {
  xaiApiKey?: string;
  xaiBaseUrl: string;
  xaiModel: string;
  cursorApiKey?: string;
  cursorBaseUrl: string;
  cursorDefaultRepo: string;
  promptCacheKey: string;
};

export function loadDotEnv(cwd: string, env: EnvMap): void {
  const path = resolve(cwd, ".env");
  if (!existsSync(path)) {
    return;
  }

  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eq = line.indexOf("=");
    if (eq <= 0) {
      continue;
    }

    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (env[key] === undefined) {
      env[key] = value;
    }
  }
}

function optional(env: EnvMap, key: string): string | undefined {
  const value = env[key]?.trim();
  return value ? value : undefined;
}

function requiredUrl(env: EnvMap, key: string, fallback: string): string {
  return (optional(env, key) ?? fallback).replace(/\/+$/, "");
}

export function loadConfig(env: EnvMap): AppConfig {
  return {
    xaiApiKey: optional(env, "XAI_API_KEY"),
    xaiBaseUrl: requiredUrl(env, "XAI_BASE_URL", DEFAULT_XAI_BASE_URL),
    xaiModel: optional(env, "XAI_MODEL") ?? DEFAULT_GROK_MODEL,
    cursorApiKey: optional(env, "CURSOR_API_KEY"),
    cursorBaseUrl: requiredUrl(env, "CURSOR_BASE_URL", DEFAULT_CURSOR_BASE_URL),
    cursorDefaultRepo: optional(env, "CURSOR_DEFAULT_REPO") ?? DEFAULT_CURSOR_REPO,
    promptCacheKey: optional(env, "XAI_PROMPT_CACHE_KEY") ?? DEFAULT_PROMPT_CACHE_KEY,
  };
}

export function requireXaiKey(config: AppConfig): string {
  if (!config.xaiApiKey) {
    throw new ConfigError(
      "XAI_API_KEY is not set. Create a key at https://console.x.ai/team/default/api-keys then export it or add it to .env.",
    );
  }
  return config.xaiApiKey;
}

export function requireCursorKey(config: AppConfig): string {
  if (!config.cursorApiKey) {
    throw new ConfigError(
      "CURSOR_API_KEY is not set. Create a key at https://cursor.com/dashboard/api then export it or add it to .env.",
    );
  }
  return config.cursorApiKey;
}
