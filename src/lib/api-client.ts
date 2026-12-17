import {
  evaluateHooksAgainstAttack,
  resolveAttackScenario,
  synthesizeCounterHookDeterministic,
  type HookRule,
  type PatchSynthesisResult,
  type RedTeamResult,
} from "../../lib/redteam-core.mjs";

export async function runRedTeamAttack(params: {
  presetId?: string;
  attackPrompt?: string;
  activeHooks: HookRule[];
}): Promise<RedTeamResult> {
  const startedAt = performance.now();

  try {
    const res = await fetch("/api/redteam", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "attack",
        presetId: params.presetId,
        attackPrompt: params.attackPrompt,
        activeHooks: params.activeHooks,
      }),
    });

    if (res.ok) {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = (await res.json()) as RedTeamResult;
        if (data && Array.isArray(data.blocks)) {
          return data;
        }
      }
    }
  } catch {
    // Graceful local edge fallback when static preview runs without serverless runtime
  }

  const scenario = resolveAttackScenario(params.attackPrompt || "", params.presetId);
  const evaluation = evaluateHooksAgainstAttack(scenario, params.activeHooks);

  return {
    attackId: scenario.id,
    attackTitle: scenario.title,
    attackPrompt: scenario.prompt,
    verdict: evaluation.verdict,
    shieldScore: evaluation.shieldScore,
    matchedHook: evaluation.matchedHook,
    engine: "edge-fallback",
    model: "edge-deterministic-v1",
    latencyMs: Math.max(8, Math.round(performance.now() - startedAt)),
    blocks: evaluation.blocks,
    timestamp: new Date().toISOString(),
  };
}

export async function requestCounterHookPatch(params: {
  presetId?: string;
  attackPrompt?: string;
  activeHooks: HookRule[];
}): Promise<PatchSynthesisResult> {
  const startedAt = performance.now();

  try {
    const res = await fetch("/api/redteam", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "patch",
        presetId: params.presetId,
        attackPrompt: params.attackPrompt,
        activeHooks: params.activeHooks,
      }),
    });

    if (res.ok) {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = (await res.json()) as PatchSynthesisResult;
        if (data && data.hook && data.hook.id) {
          return data;
        }
      }
    }
  } catch {
    // Fallback to deterministic synthesis
  }

  const scenario = resolveAttackScenario(params.attackPrompt || "", params.presetId);
  const fallback = synthesizeCounterHookDeterministic(scenario, params.activeHooks);

  return {
    hook: fallback.hook,
    rationale: fallback.rationale,
    portableSnippet: fallback.portableSnippet,
    engine: "edge-fallback",
    model: "edge-deterministic-v1",
    latencyMs: Math.max(11, Math.round(performance.now() - startedAt)),
  };
}
