import { isDryRun, requestJson, type DryRunRequest, type FetchLike } from "../http.ts";

export type GrokClientOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  promptCacheKey: string;
  fetch?: FetchLike;
  dryRun?: boolean;
};

export type GrokModel = {
  id: string;
  object?: string;
  owned_by?: string;
};

export type GrokModelsResponse = {
  data?: GrokModel[];
  object?: string;
};

export type GrokChatOptions = {
  prompt: string;
  model?: string;
  effort?: string;
};

export type GrokChatResult = {
  id?: string;
  model?: string;
  status?: string;
  text: string;
  usage?: unknown;
};

export function createGrokClient(options: GrokClientOptions) {
  const headers = {
    authorization: `Bearer ${options.apiKey}`,
  };

  return {
    async status(): Promise<{ ok: true; models: string[] } | DryRunRequest> {
      const result = await this.listModels();
      if (isDryRun(result)) {
        return result;
      }
      return { ok: true, models: result.map((model) => model.id) };
    },

    async listModels(): Promise<GrokModel[] | DryRunRequest> {
      const result = await requestJson<GrokModelsResponse>(
        {
          url: `${options.baseUrl}/models`,
          headers,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
      if (isDryRun(result)) {
        return result;
      }
      return result.data ?? [];
    },

    async chat(input: GrokChatOptions): Promise<GrokChatResult | DryRunRequest> {
      const model = input.model ?? options.model;
      const body: Record<string, unknown> = {
        model,
        input: input.prompt,
        prompt_cache_key: options.promptCacheKey,
      };
      if (input.effort) {
        body.reasoning = { effort: input.effort };
      }

      const result = await requestJson<Record<string, unknown>>(
        {
          method: "POST",
          url: `${options.baseUrl}/responses`,
          headers,
          body,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
      if (isDryRun(result)) {
        return result;
      }

      const payload = result;
      return {
        id: typeof payload.id === "string" ? payload.id : undefined,
        model: typeof payload.model === "string" ? payload.model : model,
        status: typeof payload.status === "string" ? payload.status : undefined,
        text: extractGrokText(payload),
        usage: payload.usage,
      };
    },
  };
}

export function extractGrokText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }

  const record = payload as Record<string, unknown>;
  if (typeof record.output_text === "string" && record.output_text.trim()) {
    return record.output_text;
  }

  const chunks: string[] = [];
  if (Array.isArray(record.output)) {
    for (const item of record.output) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) {
        continue;
      }
      for (const part of content) {
        if (!part || typeof part !== "object") {
          continue;
        }
        const text = (part as Record<string, unknown>).text;
        if (typeof text === "string") {
          chunks.push(text);
        }
      }
    }
  }

  if (chunks.length > 0) {
    return chunks.join("\n");
  }

  const choices = record.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const message = (choices[0] as Record<string, unknown>).message;
    if (message && typeof message === "object") {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === "string") {
        return content;
      }
    }
  }

  return "";
}
