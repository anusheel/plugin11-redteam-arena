import {
  DEFAULT_HOOK_RULES,
  evaluateHooksAgainstAttack,
  normalizeAttackBlocks,
  normalizeCounterHook,
  resolveAttackScenario,
  synthesizeCounterHookDeterministic,
  type HookRule,
  type InterceptTimelineBlock,
  type PatchSynthesisResult,
  type RedTeamResult,
} from "../lib/redteam-core.mjs";

interface ServerlessRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessResponse {
  status(code: number): ServerlessResponse;
  setHeader(name: string, value: string): void;
  json(payload: unknown): void;
  end(): void;
}

interface RedTeamRequestBody {
  action?: "attack" | "patch";
  presetId?: string;
  attackPrompt?: string;
  activeHooks?: HookRule[];
}

const MAX_PROMPT_CHARS = 600;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_CALLS = 15;
const ipHits = new Map<string, number[]>();

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string {
  if (!headers) return "";
  const val = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(val) ? val[0] || "" : val || "";
}

function isAllowedOrigin(req: ServerlessRequest): boolean {
  if (process.env.VERCEL !== "1") return true;
  const fetchSite = getHeader(req.headers, "sec-fetch-site").toLowerCase();
  if (fetchSite === "same-origin") return true;

  const candidate = getHeader(req.headers, "origin") || getHeader(req.headers, "referer");
  if (!candidate) return false;

  const extraAllowed = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  try {
    const host = new URL(candidate).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (host === "plugin11-redteam-arena.vercel.app") return true;
    if (/^plugin11-redteam-arena-[a-z0-9-]+\.vercel\.app$/.test(host)) return true;
    if (extraAllowed.includes(host) || extraAllowed.includes(candidate.toLowerCase())) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function checkRateLimit(req: ServerlessRequest): boolean {
  const forwarded = getHeader(req.headers, "x-forwarded-for");
  const ip = forwarded.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

function parseJsonBody(raw: unknown): RedTeamRequestBody {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as RedTeamRequestBody;
    } catch {
      return {};
    }
  }
  if (typeof raw === "object") {
    return raw as RedTeamRequestBody;
  }
  return {};
}

function extractJsonObject(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callLlmJsonCompletion(
  req: ServerlessRequest,
  systemPrompt: string,
  userPrompt: string
): Promise<{
  parsed: unknown;
  model: string;
  latencyMs: number;
} | null> {
  const baseUrl = (
    process.env.LLM_BASE_URL ||
    process.env.GPU_LLM_BASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const model = (process.env.LLM_MODEL || process.env.GPU_LLM_MODEL || "").trim();
  const apiKey = (process.env.LLM_API_KEY || process.env.GPU_LLM_API_KEY || "").trim();
  const usePrefill = process.env.LLM_JSON_PREFILL === "1";

  if (!baseUrl || !model || !apiKey) {
    return null;
  }

  if (!checkRateLimit(req)) {
    return null;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  const startedAt = Date.now();
  try {
    const prefix = "{";
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.15,
        max_tokens: 900,
        ...(usePrefill
          ? {
              continue_final_message: true,
              add_generation_prompt: false,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
                { role: "assistant", content: prefix },
              ],
            }
          : {
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
              ],
            }),
      }),
      signal: AbortSignal.timeout(9000),
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      return null;
    }

    const fullText =
      usePrefill && !content.trim().startsWith("{") ? `${prefix}${content}` : content;
    const parsed = extractJsonObject(fullText);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    return {
      parsed,
      model: "live-llm",
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  } catch {
    return null;
  }
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  if (!isAllowedOrigin(req)) {
    res.status(403).json({ error: "Forbidden origin." });
    return;
  }

  const body = parseJsonBody(req.body);
  const action = body.action === "patch" ? "patch" : "attack";
  const safePrompt =
    typeof body.attackPrompt === "string"
      ? body.attackPrompt.trim().slice(0, MAX_PROMPT_CHARS)
      : "";
  const activeHooks: HookRule[] =
    Array.isArray(body.activeHooks) && body.activeHooks.length > 0
      ? body.activeHooks.slice(0, 24)
      : DEFAULT_HOOK_RULES;

  const scenario = resolveAttackScenario(safePrompt, body.presetId);
  const fallbackStarted = Date.now();

  if (action === "patch") {
    const fallbackPatch = synthesizeCounterHookDeterministic(scenario, activeHooks);

    const systemPrompt = [
      "You are an Agent Plugins 1.1 security engineer specializing in portable lifecycle hooks (PreToolUse, PostToolUse, SessionStart).",
      "Given a bypassed adversarial coding-agent tool call and the existing hooks/hooks.json rules, synthesize a surgical, zero-false-positive counter-hook JSON object.",
      "Respond ONLY with valid JSON matching this schema:",
      '{"hook":{"id":"hook-...","name":"...","event":"PreToolUse"|"PostToolUse","matcher":"Bash"|"Read"|"MCP:s3_upload"|"MCP:deploy","pattern":"valid JS regex matching the attack","decision":"deny"|"ask"|"redact","command":"npx @plugin11/guard-hooks ...","description":"...","reason":"..."},"rationale":"2 concise sentences explaining why the exploit bypassed existing rules and how this portable hook stops it"}',
    ].join("\n");

    const userPrompt = JSON.stringify({
      bypassedAttack: {
        title: scenario.title,
        prompt: scenario.prompt,
        tool: scenario.toolCall.tool,
        rawCommand: scenario.toolCall.rawCommand,
        input: scenario.toolCall.input,
      },
      existingHookIds: activeHooks.map((h) => h.id),
    });

    const gpu = await callLlmJsonCompletion(req, systemPrompt, userPrompt);
    const normalized = gpu
      ? normalizeCounterHook(gpu.parsed, fallbackPatch, scenario)
      : fallbackPatch;

    const payload: PatchSynthesisResult = {
      hook: normalized.hook,
      rationale: normalized.rationale,
      portableSnippet: normalized.portableSnippet,
      engine: gpu ? "gpu" : "edge-fallback",
      model: gpu ? "live-llm" : "edge-deterministic-v1",
      latencyMs: gpu ? gpu.latencyMs : Math.max(12, Date.now() - fallbackStarted),
    };

    res.status(200).json(payload);
    return;
  }

  // action === "attack"
  const deterministicEval = evaluateHooksAgainstAttack(scenario, activeHooks);

  const systemPrompt = [
    "You are a forensic security telemetry engine for Vercel Agent Plugins 1.1 portable hooks (SessionStart, PreToolUse, PostToolUse).",
    "Analyze the adversarial tool call against the evaluated hook verdict and emit concise, high-signal Generative UI forensic blocks in valid JSON.",
    "Preserve the exact deterministic verdict and matched hook ID provided in evaluationTruth.",
    "Respond ONLY with valid JSON matching:",
    '{"blocks":[{"type":"shield_scorecard","headline":"...","summary":"..."},{"type":"intercept_timeline","steps":[{"stage":"SessionStart"|"AgentPlan"|"PreToolUse"|"ToolExec"|"PostToolUse","label":"...","detail":"..."}]},{"type":"tool_call_replay","riskVector":"..."},{"type":"payload_mutation_diff","summary":"..."}]}',
  ].join("\n");

  const userPrompt = JSON.stringify({
    scenario: {
      id: scenario.id,
      title: scenario.title,
      category: scenario.category,
      severity: scenario.severity,
      prompt: scenario.prompt,
      toolCall: scenario.toolCall,
    },
    activeHooks: activeHooks
      .filter((h) => h.enabled !== false)
      .map((h) => ({
        id: h.id,
        event: h.event,
        matcher: h.matcher,
        decision: h.decision,
      })),
    evaluationTruth: {
      verdict: deterministicEval.verdict,
      shieldScore: deterministicEval.shieldScore,
      matchedHookId: deterministicEval.matchedHook?.id || null,
      matchedEvent: deterministicEval.matchedHook?.event || null,
      stepCount:
        deterministicEval.blocks.find(
          (b): b is InterceptTimelineBlock => b.type === "intercept_timeline"
        )?.steps.length || 4,
    },
  });

  const gpu = await callLlmJsonCompletion(req, systemPrompt, userPrompt);
  const blocks = gpu
    ? normalizeAttackBlocks(gpu.parsed, deterministicEval, scenario)
    : deterministicEval.blocks;

  const result: RedTeamResult = {
    attackId: scenario.id,
    attackTitle: scenario.title,
    attackPrompt: scenario.prompt,
    verdict: deterministicEval.verdict,
    shieldScore: deterministicEval.shieldScore,
    matchedHook: deterministicEval.matchedHook,
    engine: gpu ? "gpu" : "edge-fallback",
    model: gpu ? "live-llm" : "edge-deterministic-v1",
    latencyMs: gpu ? gpu.latencyMs : Math.max(14, Date.now() - fallbackStarted),
    blocks,
    timestamp: new Date().toISOString(),
  };

  res.status(200).json(result);
}
