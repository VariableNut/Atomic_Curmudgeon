# Atomic Curmudgeon

Real stuff and things for doing.

This repo now has a complete connection layer to:

- **Grok** through the [xAI API](https://docs.x.ai/developers/quickstart) (`https://api.x.ai/v1`)
- **Cursor** through the [Cloud Agents API](https://cursor.com/docs/cloud-agent/api/endpoints.md) (`https://api.cursor.com`)

The CLI is `ac`. It is non-interactive, flag-driven, and safe to call from agents.

## Setup

Needs Node.js 22.14 or newer.

```bash
npm install
cp .env.example .env
```

Put keys in `.env` or the environment:

| Variable | Where to create it |
| --- | --- |
| `XAI_API_KEY` | [xAI console](https://console.x.ai/team/default/api-keys) |
| `CURSOR_API_KEY` | [Cursor dashboard](https://cursor.com/dashboard/api) |

Optional:

```bash
XAI_BASE_URL=https://api.x.ai/v1
XAI_MODEL=grok-4.6
CURSOR_BASE_URL=https://api.cursor.com
CURSOR_DEFAULT_REPO=https://github.com/VariableNut/Atomic_Curmudgeon
```

## Check the connection

```bash
npm run ac -- status
npm run ac -- status --json
```

`status` pings Grok (`GET /models`) and Cursor (`GET /v1/me`) for whichever keys are set.

Exit codes: `0` success, `1` usage, `2` missing key, `3` API/network error.

## Grok (xAI app)

```bash
npm run ac -- grok status
npm run ac -- grok models
npm run ac -- grok chat "What should Atomic Curmudgeon ship next?"
npm run ac -- grok chat --effort low --json "Reply with pong"
```

Chat uses the Responses API (`POST /v1/responses`) with `prompt_cache_key=atomic-curmudgeon` so follow-up turns stay on the same Grok engine.

## Cursor app

```bash
npm run ac -- cursor status
npm run ac -- cursor models
npm run ac -- cursor agents --limit 10
npm run ac -- cursor launch --prompt "Add a README section for local setup" --pr
npm run ac -- cursor launch --dry-run --prompt "Preview the create-agent call"
```

`launch` creates a cloud agent against `CURSOR_DEFAULT_REPO` unless you pass `--repo`.

## Library

```ts
import { createCursorClient, createGrokClient, loadConfig } from "./src/index.ts";

const config = loadConfig(process.env);
const grok = createGrokClient({
  apiKey: config.xaiApiKey!,
  baseUrl: config.xaiBaseUrl,
  model: config.xaiModel,
  promptCacheKey: config.promptCacheKey,
});
```

## Tests

```bash
npm test
npm run typecheck
```
