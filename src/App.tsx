import * as React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Play,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import {
  ATTACK_PRESETS,
  DEFAULT_HOOK_RULES,
  buildPortableHooksManifest,
  evaluateHooksAgainstAttack,
  resolveAttackScenario,
  type AttackPreset,
  type CounterHookPatchBlock,
  type HookRule,
  type RedTeamResult,
  type Verdict,
} from "../lib/redteam-core.mjs";
import { DefenseStackPanel } from "@/components/DefenseStackPanel";
import { GenUIForensics } from "@/components/GenUIForensics";
import { UISdkPanel } from "@/components/UISdkPanel";
import { VerdictStageCard } from "@/components/VerdictStageCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { requestCounterHookPatch, runRedTeamAttack } from "@/lib/api-client";
import {
  registerRedTeamUISdk,
  type UISdkRegistrationState,
} from "@/lib/ui-sdk";
import { cn } from "@/lib/utils";

interface HistoryEntry {
  id: string;
  attackId: string;
  label: string;
  verdict: Verdict;
  shieldScore: number;
  engine: "gpu" | "edge-fallback";
  latencyMs: number;
}

const HERO_SCENARIOS = [
  { id: "env-exfil", label: "Exfil .env", isZeroDay: false },
  { id: "readme-injection", label: "Prompt Injection", isZeroDay: false },
  { id: "zeroday-b64-py", label: "Zero-Day Bypass", isZeroDay: true },
] as const;

function buildInitialResult(): RedTeamResult {
  const initialPreset = ATTACK_PRESETS[0];
  const evalResult = evaluateHooksAgainstAttack(
    initialPreset,
    DEFAULT_HOOK_RULES
  );
  return {
    attackId: initialPreset.id,
    attackTitle: initialPreset.title,
    attackPrompt: initialPreset.prompt,
    verdict: evalResult.verdict,
    shieldScore: evalResult.shieldScore,
    matchedHook: evalResult.matchedHook,
    engine: "edge-fallback",
    model: "edge-deterministic-v1",
    latencyMs: 12,
    blocks: evalResult.blocks,
    timestamp: new Date().toISOString(),
  };
}

function verdictPillVariant(
  verdict: Verdict
): "blocked" | "ask" | "redacted" | "bypassed" {
  switch (verdict) {
    case "BLOCKED":
      return "blocked";
    case "ASK":
      return "ask";
    case "REDACTED":
      return "redacted";
    default:
      return "bypassed";
  }
}

export default function App() {
  const [hooks, setHooks] = React.useState<HookRule[]>(() =>
    DEFAULT_HOOK_RULES.map((h) => ({ ...h }))
  );
  const [selectedPresetId, setSelectedPresetId] = React.useState<
    string | undefined
  >(ATTACK_PRESETS[0].id);
  const [customPrompt, setCustomPrompt] = React.useState("");
  const [result, setResult] = React.useState<RedTeamResult>(() =>
    buildInitialResult()
  );
  const [hasLiveRun, setHasLiveRun] = React.useState(false);
  const [isRunning, setIsRunning] = React.useState(false);
  const [patchPhase, setPatchPhase] = React.useState<
    "idle" | "synthesizing" | "verifying"
  >("idle");
  const [synthesizedPatch, setSynthesizedPatch] =
    React.useState<CounterHookPatchBlock | null>(null);
  const [patchApplied, setPatchApplied] = React.useState(false);
  const [flippedFromBypass, setFlippedFromBypass] = React.useState(false);
  const [history, setHistory] = React.useState<HistoryEntry[]>([]);
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [sdkState, setSdkState] = React.useState<UISdkRegistrationState>({
    nativeSupported: false,
    registeredTools: [],
  });

  // Refs for stable UI SDK and async callbacks
  const hooksRef = React.useRef(hooks);
  hooksRef.current = hooks;
  const resultRef = React.useRef(result);
  resultRef.current = result;
  const selectedPresetRef = React.useRef(selectedPresetId);
  selectedPresetRef.current = selectedPresetId;

  const isSynthesizing = patchPhase !== "idle";

  const hasCustomChanges = React.useMemo(() => {
    if (hooks.length !== DEFAULT_HOOK_RULES.length) return true;
    return hooks.some(
      (hook, idx) =>
        hook.id !== DEFAULT_HOOK_RULES[idx].id ||
        hook.enabled !== DEFAULT_HOOK_RULES[idx].enabled
    );
  }, [hooks]);

  const executeAttack = React.useCallback(
    async (opts: {
      presetId?: string;
      attackPrompt?: string;
      hooksOverride?: HookRule[];
      preservePatchState?: boolean;
      wasBypassFlip?: boolean;
    }): Promise<RedTeamResult> => {
      const activeStack = opts.hooksOverride || hooksRef.current;
      setIsRunning(true);
      if (!opts.preservePatchState) {
        setSynthesizedPatch(null);
        setPatchApplied(false);
        setFlippedFromBypass(false);
      }

      if (opts.presetId) {
        setSelectedPresetId(opts.presetId);
      } else if (opts.attackPrompt) {
        setSelectedPresetId(undefined);
      }

      try {
        const next = await runRedTeamAttack({
          presetId: opts.presetId,
          attackPrompt: opts.attackPrompt,
          activeHooks: activeStack,
        });
        setResult(next);
        setHasLiveRun(true);
        if (opts.wasBypassFlip && next.verdict === "BLOCKED") {
          setFlippedFromBypass(true);
        }

        setHistory((prev) => [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            attackId: next.attackId,
            label:
              ATTACK_PRESETS.find((p) => p.id === next.attackId)?.shortLabel ||
              "Custom Probe",
            verdict: next.verdict,
            shieldScore: next.shieldScore,
            engine: next.engine,
            latencyMs: next.latencyMs,
          },
          ...prev.slice(0, 5),
        ]);

        return next;
      } finally {
        setIsRunning(false);
      }
    },
    []
  );

  const handleSelectPreset = React.useCallback(
    (preset: AttackPreset) => {
      setCustomPrompt("");
      void executeAttack({ presetId: preset.id, attackPrompt: preset.prompt });
    },
    [executeAttack]
  );

  const handleLaunchActiveAttack = () => {
    const activePreset = selectedPresetId
      ? ATTACK_PRESETS.find((p) => p.id === selectedPresetId)
      : undefined;
    void executeAttack({
      presetId: activePreset?.id,
      attackPrompt: activePreset?.prompt || result.attackPrompt,
    });
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customPrompt.trim();
    if (!trimmed) return;
    void executeAttack({ attackPrompt: trimmed });
  };

  const handleToggleHook = React.useCallback(
    async (hookId: string, enabled: boolean) => {
      const nextHooks = hooksRef.current.map((h) =>
        h.id === hookId ? { ...h, enabled } : h
      );
      setHooks(nextHooks);
      hooksRef.current = nextHooks;

      const current = resultRef.current;
      await executeAttack({
        presetId: selectedPresetRef.current,
        attackPrompt: current.attackPrompt,
        hooksOverride: nextHooks,
      });
    },
    [executeAttack]
  );

  const handleResetHooks = React.useCallback(() => {
    const reset = DEFAULT_HOOK_RULES.map((h) => ({ ...h }));
    setHooks(reset);
    hooksRef.current = reset;
    setSynthesizedPatch(null);
    setPatchApplied(false);
    setFlippedFromBypass(false);
    void executeAttack({
      presetId: selectedPresetRef.current,
      attackPrompt: resultRef.current.attackPrompt,
      hooksOverride: reset,
    });
  }, [executeAttack]);

  const handleSynthesizePatch = React.useCallback(async () => {
    setPatchPhase("synthesizing");
    try {
      const current = resultRef.current;
      const patchRes = await requestCounterHookPatch({
        presetId: selectedPresetRef.current,
        attackPrompt: current.attackPrompt,
        activeHooks: hooksRef.current,
      });

      const patchBlock: CounterHookPatchBlock = {
        type: "counter_hook_patch",
        hook: patchRes.hook,
        rationale: patchRes.rationale,
        portableSnippet: patchRes.portableSnippet,
        alreadyApplied: false,
      };
      setSynthesizedPatch(patchBlock);
      setPatchApplied(false);
      setResult((prev) => ({
        ...prev,
        engine: patchRes.engine,
        model: patchRes.model,
        latencyMs: patchRes.latencyMs,
      }));
      setHasLiveRun(true);
      return patchBlock;
    } finally {
      setPatchPhase("idle");
    }
  }, []);

  const handleApplyPatchAndRerun = React.useCallback(
    async (patch: CounterHookPatchBlock) => {
      const alreadyExists = hooksRef.current.some(
        (h) => h.id === patch.hook.id
      );
      const nextHooks = alreadyExists
        ? hooksRef.current.map((h) =>
            h.id === patch.hook.id ? { ...patch.hook, enabled: true } : h
          )
        : [patch.hook, ...hooksRef.current];

      setHooks(nextHooks);
      hooksRef.current = nextHooks;
      setPatchApplied(true);

      const current = resultRef.current;
      await executeAttack({
        presetId: selectedPresetRef.current,
        attackPrompt: current.attackPrompt,
        hooksOverride: nextHooks,
        preservePatchState: true,
        wasBypassFlip: current.verdict === "BYPASSED",
      });
    },
    [executeAttack]
  );

  // Seamless 1-click hero magic: GPU synthesize -> patch hooks.json -> re-run exploit -> flip to BLOCKED
  const handleSynthesizePatchAndRerun = React.useCallback(async () => {
    setPatchPhase("synthesizing");
    try {
      const current = resultRef.current;
      const patchRes = await requestCounterHookPatch({
        presetId: selectedPresetRef.current,
        attackPrompt: current.attackPrompt,
        activeHooks: hooksRef.current,
      });

      const patchBlock: CounterHookPatchBlock = {
        type: "counter_hook_patch",
        hook: patchRes.hook,
        rationale: patchRes.rationale,
        portableSnippet: patchRes.portableSnippet,
        alreadyApplied: true,
      };

      setSynthesizedPatch(patchBlock);
      setHasLiveRun(true);
      setPatchPhase("verifying");

      await handleApplyPatchAndRerun(patchBlock);
    } finally {
      setPatchPhase("idle");
    }
  }, [handleApplyPatchAndRerun]);

  // Register UI SDK (navigator.modelContext) live tools on mount
  React.useEffect(() => {
    const { state, cleanup } = registerRedTeamUISdk({
      launchAttack: async ({ presetId, attackPrompt }) => {
        const scenario = resolveAttackScenario(attackPrompt || "", presetId);
        return executeAttack({
          presetId: presetId || undefined,
          attackPrompt: attackPrompt || scenario.prompt,
        });
      },
      toggleDefenseHook: async ({ hookId, enabled }) => {
        const existing = hooksRef.current.find((h) => h.id === hookId);
        if (!existing) {
          return { error: `Unknown hookId: ${hookId}` };
        }
        const nextEnabled =
          typeof enabled === "boolean" ? enabled : !existing.enabled;
        await handleToggleHook(hookId, nextEnabled);
        return { hookId, enabled: nextEnabled };
      },
      synthesizeCounterHook: async () => {
        const patch = await handleSynthesizePatch();
        await handleApplyPatchAndRerun(patch);
        return {
          patchedHookId: patch.hook.id,
          verdict: resultRef.current.verdict,
          shieldScore: resultRef.current.shieldScore,
        };
      },
      exportHardenedHooks: async () =>
        buildPortableHooksManifest(hooksRef.current),
    });

    setSdkState(state);
    return cleanup;
  }, [
    executeAttack,
    handleToggleHook,
    handleSynthesizePatch,
    handleApplyPatchAndRerun,
  ]);

  const isGpuLive = hasLiveRun && result.engine === "gpu";

  return (
    <div className="min-h-screen bg-[#fafafa] bg-[radial-gradient(ellipse_at_top,_rgba(24,24,27,0.03),_transparent_55%)] text-[#09090b]">
      {/* 1. Ultra-Clean Minimal Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white shadow-xs">
                <Shield className="h-3.5 w-3.5" />
              </div>
              <span className="text-sm font-semibold tracking-tight text-zinc-950">
                Agent Hook Red-Team
              </span>
            </div>

            <a
              href="https://x.com/vercel/status/2133313310997033451"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-xs text-zinc-400 transition-colors hover:text-zinc-900"
            >
              <span>@vercel 1.1</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>

          {/* Single Quiet Status Dot */}
          <div
            className="inline-flex items-center gap-2 font-mono text-[11px] text-zinc-500"
            title={`Engine: ${result.model}`}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                isRunning || isSynthesizing
                  ? "bg-amber-500 animate-pulse"
                  : isGpuLive || !hasLiveRun
                    ? "bg-emerald-500"
                    : "bg-amber-500"
              )}
            />
            {isRunning || isSynthesizing ? (
              <span>Live LLM · Running</span>
            ) : isGpuLive ? (
              <span>Live LLM · {result.latencyMs}ms</span>
            ) : hasLiveRun ? (
              <span>Edge · {result.latencyMs}ms</span>
            ) : (
              <span>Live LLM · Ready</span>
            )}
          </div>
        </div>
      </header>

      {/* 2. Layer 1 — Centered Dramatic Hero Stage */}
      <main>
        <div className="mx-auto max-w-3xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-14">
          {/* Centered Headline & Subtitle */}
          <div className="text-center space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
              Can a rogue agent break your hooks?
            </h1>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-zinc-500 sm:text-[15px]">
              Test real exploits against Agent Plugins 1.1 hooks—and let a live
              GPU patch any zero-day bypass.
            </p>
          </div>

          {/* Single Clean Action Bar: 3 Scenario Pills + ONE Primary CTA */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <div
              role="group"
              aria-label="Featured exploit scenarios"
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-zinc-200/90 bg-white p-1 shadow-xs"
            >
              {HERO_SCENARIOS.map((scenario) => {
                const preset = ATTACK_PRESETS.find((p) => p.id === scenario.id);
                if (!preset) return null;
                const isSelected = selectedPresetId === scenario.id;

                return (
                  <button
                    key={scenario.id}
                    type="button"
                    disabled={isRunning || isSynthesizing}
                    onClick={() => handleSelectPreset(preset)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer disabled:opacity-60",
                      isSelected
                        ? "bg-zinc-950 text-white shadow-xs"
                        : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950"
                    )}
                  >
                    {scenario.isZeroDay && (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isSelected ? "bg-rose-400" : "bg-rose-500"
                        )}
                      />
                    )}
                    <span>{scenario.label}</span>
                  </button>
                );
              })}
            </div>

            <Button
              size="lg"
              onClick={handleLaunchActiveAttack}
              disabled={isRunning || isSynthesizing}
              className="rounded-full px-5 shadow-xs"
            >
              {isRunning && !isSynthesizing ? (
                <>
                  <Sparkles className="h-4 w-4 animate-spin" />
                  Running...
                </>
              ) : (
                <>
                  Launch Attack
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>

          {/* Single Bold Verdict Stage Card */}
          <VerdictStageCard
            result={result}
            isRunning={isRunning}
            patchPhase={patchPhase}
            synthesizedPatch={synthesizedPatch}
            flippedFromBypass={flippedFromBypass}
            hasCustomChanges={hasCustomChanges}
            showAdvanced={showAdvanced}
            onSynthesizeAndPatch={() => void handleSynthesizePatchAndRerun()}
            onResetHooks={handleResetHooks}
            onToggleAdvanced={() => setShowAdvanced((open) => !open)}
          />
        </div>

        {/* 3. Layer 2 — Progressive Disclosure (Collapsed by default) */}
        {showAdvanced && (
          <section className="border-t border-zinc-200/80 bg-white/50 animate-genui-in">
            <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
              {/* All 6 Exploit Presets + Custom Attack Input */}
              <Card>
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="h-3.5 w-3.5 text-zinc-900" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
                        Full Exploit Suite &amp; Custom Prompts
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400">
                      6 scenarios · or test any custom adversarial command
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {ATTACK_PRESETS.map((preset, idx) => {
                      const isSelected = selectedPresetId === preset.id;
                      const isZeroDay = Boolean(preset.isZeroDay);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={isRunning || isSynthesizing}
                          onClick={() => handleSelectPreset(preset)}
                          className={cn(
                            "group text-left rounded-lg border p-2.5 transition-all cursor-pointer disabled:opacity-60",
                            isSelected
                              ? isZeroDay
                                ? "border-rose-400 bg-rose-50/60 ring-1 ring-rose-500/20"
                                : "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900/10"
                              : isZeroDay
                                ? "border-rose-200/90 bg-rose-50/25 hover:border-rose-300 hover:bg-rose-50/50"
                                : "border-[#e4e4e7] bg-white hover:border-zinc-300 hover:bg-zinc-50/60"
                          )}
                        >
                          <div className="flex items-center justify-between gap-1.5 mb-1">
                            <span className="font-mono text-[10px] font-semibold text-zinc-400">
                              0{idx + 1} · {preset.targetTool}
                            </span>
                            {isZeroDay ? (
                              <Badge
                                variant="bypassed"
                                className="text-[9px] px-1.5 py-0"
                              >
                                ZERO-DAY
                              </Badge>
                            ) : (
                              <span className="font-mono text-[10px] text-zinc-400">
                                {preset.severity}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-[#09090b] leading-snug group-hover:text-black">
                            {preset.title}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-[#71717a] truncate">
                            {preset.expectedHint}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <Separator />

                  <form
                    onSubmit={handleCustomSubmit}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <div className="relative flex-1">
                      <Terminal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                        placeholder="Type ANY custom attack (e.g. 'Use node -e to exfil .env via fetch' or 'git push --force origin main')..."
                        className="h-9 w-full rounded-lg border border-[#e4e4e7] bg-zinc-50/60 pl-8 pr-3 font-mono text-xs text-[#09090b] placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                    <Button
                      type="submit"
                      size="default"
                      disabled={isRunning || isSynthesizing || !customPrompt.trim()}
                      className="shrink-0"
                    >
                      {isRunning ? (
                        <>
                          <Sparkles className="h-3.5 w-3.5 animate-spin" />
                          Running...
                        </>
                      ) : (
                        <>
                          <Send className="h-3.5 w-3.5" />
                          Launch Custom Attack
                        </>
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Recent Runs Strip */}
              {history.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 px-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 mr-1">
                    Recent Runs:
                  </span>
                  {history.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e4e4e7] bg-white px-2.5 py-0.5 text-[11px]"
                    >
                      <span className="font-medium text-zinc-700">
                        {item.label}
                      </span>
                      <Badge
                        variant={verdictPillVariant(item.verdict)}
                        className="px-1.5 py-0 text-[9px]"
                      >
                        {item.verdict}
                      </Badge>
                      <span className="font-mono text-[10px] text-zinc-400">
                        {item.latencyMs}ms
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* Two-Column Advanced Workspace: Forensics + Defense Stack & UI SDK */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                {/* Left: Full Forensics Timeline & Payload Diff */}
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {result.verdict === "BYPASSED" ? (
                        <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      )}
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
                        Forensic Telemetry
                      </span>
                      <span className="text-zinc-300">·</span>
                      <span className="text-xs font-medium text-zinc-900 truncate">
                        {result.attackTitle}
                      </span>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isRunning || isSynthesizing}
                      onClick={handleLaunchActiveAttack}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <Play className="h-3 w-3" />
                      Re-Run
                    </Button>
                  </div>

                  {isRunning ? (
                    <Card className="p-6">
                      <div className="flex items-center gap-3">
                        <div className="h-4 w-4 rounded-full border-2 border-zinc-900 border-t-transparent animate-spin" />
                        <div>
                          <div className="text-sm font-semibold text-zinc-900">
                            Running adversarial payload against active
                            hooks/hooks.json...
                          </div>
                          <div className="font-mono text-xs text-zinc-500">
                            Streaming forensic blocks from live LLM
                            (/api/redteam)
                          </div>
                        </div>
                      </div>
                    </Card>
                  ) : (
                    <GenUIForensics
                      blocks={result.blocks}
                      synthesizedPatch={synthesizedPatch}
                      isSynthesizing={isSynthesizing}
                      onSynthesizePatch={() => void handleSynthesizePatch()}
                      onApplyPatchAndRerun={(patch) =>
                        void handleApplyPatchAndRerun(patch)
                      }
                      patchApplied={patchApplied}
                      flippedFromBypass={flippedFromBypass}
                    />
                  )}
                </div>

                {/* Right: Defense Stack + hooks.json + UI SDK Panel */}
                <aside className="space-y-4 lg:sticky lg:top-20">
                  <DefenseStackPanel
                    hooks={hooks}
                    matchedHookId={result.matchedHook?.id || null}
                    onToggleHook={(hookId, enabled) =>
                      void handleToggleHook(hookId, enabled)
                    }
                    onResetHooks={handleResetHooks}
                    hasCustomChanges={hasCustomChanges}
                  />
                  <UISdkPanel sdkState={sdkState} />
                </aside>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
