import { isDryRun, requestJson, type DryRunRequest, type FetchLike } from "../http.ts";

export type CursorClientOptions = {
  apiKey: string;
  baseUrl: string;
  defaultRepo: string;
  fetch?: FetchLike;
  dryRun?: boolean;
};

export type CursorMe = {
  apiKeyName: string;
  userId?: number;
  userEmail?: string;
  userFirstName?: string;
  userLastName?: string;
  createdAt?: string;
};

export type CursorModel = {
  id: string;
  displayName?: string;
};

export type CursorAgent = {
  id: string;
  name?: string;
  status?: string;
  url?: string;
  latestRunId?: string;
};

export type CursorLaunchOptions = {
  prompt: string;
  repo?: string;
  ref?: string;
  model?: string;
  name?: string;
  autoCreatePR?: boolean;
};

export function createCursorClient(options: CursorClientOptions) {
  const headers = {
    authorization: `Bearer ${options.apiKey}`,
  };

  return {
    async status(): Promise<CursorMe | DryRunRequest> {
      return requestJson<CursorMe>(
        {
          url: `${options.baseUrl}/v1/me`,
          headers,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
    },

    async listModels(): Promise<CursorModel[] | DryRunRequest> {
      const result = await requestJson<{ items?: CursorModel[] }>(
        {
          url: `${options.baseUrl}/v1/models`,
          headers,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
      if (isDryRun(result)) {
        return result;
      }
      return result.items ?? [];
    },

    async listAgents(limit = 20): Promise<CursorAgent[] | DryRunRequest> {
      const result = await requestJson<{ items?: CursorAgent[] }>(
        {
          url: `${options.baseUrl}/v1/agents?limit=${encodeURIComponent(String(limit))}`,
          headers,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
      if (isDryRun(result)) {
        return result;
      }
      return result.items ?? [];
    },

    async launch(input: CursorLaunchOptions): Promise<
      | { agent: CursorAgent; run?: { id?: string; status?: string } }
      | DryRunRequest
    > {
      const repo = input.repo ?? options.defaultRepo;
      const body: Record<string, unknown> = {
        prompt: { text: input.prompt },
        repos: [
          {
            url: repo,
            ...(input.ref ? { startingRef: input.ref } : {}),
          },
        ],
      };
      if (input.model) {
        body.model = { id: input.model };
      }
      if (input.name) {
        body.name = input.name;
      }
      if (input.autoCreatePR) {
        body.autoCreatePR = true;
      }

      return requestJson<{ agent: CursorAgent; run?: { id?: string; status?: string } }>(
        {
          method: "POST",
          url: `${options.baseUrl}/v1/agents`,
          headers,
          body,
        },
        { fetch: options.fetch, dryRun: options.dryRun },
      );
    },
  };
}

export function formatCursorIdentity(me: CursorMe): string {
  const name = [me.userFirstName, me.userLastName].filter(Boolean).join(" ").trim();
  const who = me.userEmail ?? name ?? (me.userId !== undefined ? `user ${me.userId}` : "service account");
  return `${me.apiKeyName} (${who})`;
}
