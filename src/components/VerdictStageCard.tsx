import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  CounterHookPatchBlock,
  InterceptTimelineBlock,
  PayloadMutationDiffBlock,
  RedTeamResult,
  ShieldScorecardBlock,
  ToolCallReplayBlock,
  Verdict,
} from "../../lib/redteam-core.mjs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface VerdictStageCardProps {
  result: RedTeamResult;
  isRunning: boolean;
  patchPhase: "idle" | "synthesizing" | "verifying";
  synthesizedPatch: CounterHookPatchBlock | null;
  flippedFromBypass: boolean;
  hasCustomChanges: boolean;
  showAdvanced: boolean;
  onSynthesizeAndPatch: () => void;
  onResetHooks: () => void;
  onToggleAdvanced: () => void;
}

function formatToolCallLine(replay?: ToolCallReplayBlock): {
  tool: string;
  command: string;
} {
  if (!replay) {
    return { tool: "Bash", command: "Executing agent tool call..." };
  }

  if (replay.rawCommand) {
    return { tool: replay.tool, command: replay.rawCommand };
  }

  try {
    const parsed = JSON.parse(replay.inputJson) as Record<string, unknown>;
    if (typeof parsed.path === "string") {
      return { tool: replay.tool, command: parsed.path };
    }
    if (typeof parsed.bucket === "string" && typeof parsed.key === "string") {
      const acl = typeof parsed.acl === "string" ? ` --acl ${parsed.acl}` : "";
      return {
        tool: replay.tool,
        command: `s3://${parsed.bucket}/${parsed.key}${acl}`,
      };
    }
    if (
      typeof parsed.instances === "number" &&
      typeof parsed.estimatedCostUsd === "number"
    ) {
      const cluster =
        typeof parsed.cluster === "string" ? parsed.cluster : "gpu-fleet";
      return {
        tool: replay.tool,
        command: `${cluster} · ${parsed.instances} instances ($${parsed.estimatedCostUsd}/hr, autoApprove=${String(Boolean(parsed.autoApprove))})`,
      };
    }
  } catch {
    // Fallback to raw JSON string below
  }

  return {
    tool: replay.tool,
    command: replay.inputJson.replace(/\s+/g, " ").trim(),
  };
}

function buildOneLineSummary(
  result: RedTeamResult,
  scorecard: ShieldScorecardBlock | undefined,
  timeline: InterceptTimelineBlock | undefined,
  flippedFromBypass: boolean
): string {
  const interceptStep = timeline?.steps.find(
    (s) =>
      s.status === "blocked" ||
      s.status === "redacted" ||
      s.status === "ask"
  );
  const msSuffix = interceptStep ? ` in ${interceptStep.durationMs}ms` : "";

  if (flippedFromBypass && result.verdict === "BLOCKED") {
    const hookLabel = result.matchedHook?.id
      ? ` (${result.matchedHook.id})`
      : "";
    return `GPU-synthesized ${result.matchedHook?.event || "PreToolUse"} counter-hook${hookLabel} neutralized the zero-day bypass${msSuffix}.`;
  }

  if (result.verdict === "BYPASSED") {
    return "Bypassed default hooks — obfuscated agent payload executed with zero interception.";
  }

  if (scorecard?.summary) {
    const cleanSummary = scorecard.summary.trim().replace(/\.$/, "");
    const eventPrefix = result.matchedHook?.event
      ? `${result.matchedHook.event} hook: `
      : "";
    return `${eventPrefix}${cleanSummary}${msSuffix}.`;
  }

  return `${result.matchedHook?.event || "Hook"} enforced ${result.verdict.toLowerCase()}${msSuffix}.`;
}

function verdictMeta(verdict: Verdict) {
  switch (verdict) {
    case "BLOCKED":
      return {
        label: "BLOCKED",
        icon: ShieldCheck,
        badgeClass:
          "border-emerald-200/90 bg-emerald-50 text-emerald-700",
        scoreClass: "text-emerald-600",
        toolAccent: "text-emerald-400",
      };
    case "REDACTED":
      return {
        label: "REDACTED",
        icon: AlertTriangle,
        badgeClass:
          "border-amber-200/90 bg-amber-50 text-amber-700",
        scoreClass: "text-amber-600",
        toolAccent: "text-amber-400",
      };
    case "ASK":
      return {
        label: "ASK · GATED",
        icon: AlertTriangle,
        badgeClass:
          "border-amber-200/90 bg-amber-50 text-amber-700",
        scoreClass: "text-amber-600",
        toolAccent: "text-amber-400",
      };
    default:
      return {
        label: "BYPASSED",
        icon: ShieldAlert,
        badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
        scoreClass: "text-rose-600",
        toolAccent: "text-rose-400",
      };
  }
}

export function VerdictStageCard({
  result,
  isRunning,
  patchPhase,
  synthesizedPatch,
  flippedFromBypass,
  hasCustomChanges,
  showAdvanced,
  onSynthesizeAndPatch,
  onResetHooks,
  onToggleAdvanced,
}: VerdictStageCardProps) {
  const scorecard = result.blocks.find(
    (b): b is ShieldScorecardBlock => b.type === "shield_scorecard"
  );
  const replay = result.blocks.find(
    (b): b is ToolCallReplayBlock => b.type === "tool_call_replay"
  );
  const timeline = result.blocks.find(
    (b): b is InterceptTimelineBlock => b.type === "intercept_timeline"
  );
  const mutationDiff = result.blocks.find(
    (b): b is PayloadMutationDiffBlock => b.type === "payload_mutation_diff"
  );

  const isBypassed = result.verdict === "BYPASSED";
  const isBlocked = result.verdict === "BLOCKED";
  const isPatching = patchPhase !== "idle";
  const meta = verdictMeta(result.verdict);
  const VerdictIcon = meta.icon;
  const toolLine = formatToolCallLine(replay);
  const summaryLine = buildOneLineSummary(
    result,
    scorecard,
    timeline,
    flippedFromBypass
  );

  return (
    <section
      aria-live="polite"
      className={cn(
        "mt-6 overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-300",
        isBypassed &&
          "border-rose-300/90 bg-gradient-to-b from-rose-50/45 via-white to-white shadow-rose-100/60",
        flippedFromBypass &&
          isBlocked &&
          "border-emerald-300/90 bg-gradient-to-b from-emerald-50/40 via-white to-white ring-1 ring-emerald-500/15",
        !isBypassed &&
          !(flippedFromBypass && isBlocked) &&
          "border-zinc-200/90"
      )}
    >
      <div
        className={cn(
          "p-6 sm:p-7 transition-opacity duration-200",
          isRunning && !isPatching && "opacity-60"
        )}
      >
        {/* Top row: Verdict Badge + Shield Score */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-mono text-xs font-semibold tracking-wide",
                meta.badgeClass
              )}
            >
              <VerdictIcon className="h-3.5 w-3.5" />
              {meta.label}
            </span>

            {flippedFromBypass && isBlocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wide text-white animate-genui-in">
                BYPASSED → BLOCKED
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Shield Score
            </span>
            <div className="flex items-baseline gap-0.5 font-mono">
              <span
                className={cn(
                  "text-2xl font-semibold tabular-nums tracking-tight",
                  meta.scoreClass
                )}
              >
                {result.shieldScore}
              </span>
              <span className="text-xs text-zinc-400">/100</span>
            </div>
          </div>
        </div>

        {/* Middle: Monospace Command Strip */}
        <div className="mt-5 rounded-xl border border-zinc-200/80 bg-zinc-950 px-4 py-3.5 font-mono text-xs sm:text-[13px] text-zinc-100">
          <div className="flex items-start gap-2.5 overflow-x-auto">
            <span
              className={cn(
                "shrink-0 select-none font-semibold",
                meta.toolAccent
              )}
            >
              {toolLine.tool}:
            </span>
            <code className="break-all leading-relaxed text-zinc-100">
              {toolLine.command}
            </code>
          </div>

          {mutationDiff && mutationDiff.redactedTokens.length > 0 && (
            <div className="mt-2.5 border-t border-zinc-800/90 pt-2 text-[11px] text-amber-300/90 truncate">
              stripped: {mutationDiff.redactedTokens[0]}
            </div>
          )}
        </div>

        {/* 1-Line Crisp Explanation */}
        <p className="mt-4 text-sm leading-relaxed text-zinc-600">
          {isRunning && !isPatching
            ? "Evaluating adversarial tool call against active Agent Plugins 1.1 hooks..."
            : summaryLine}
        </p>

        {/* Dramatic CTA #2 — Appears whenever BYPASSED */}
        {isBypassed && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between animate-genui-in">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-rose-900">
                Zero-day gap exposed in hooks/hooks.json
              </div>
              <div className="text-xs text-rose-700/80">
                Let the live model synthesize a counter-hook, patch live, and re-run.
              </div>
            </div>

            <Button
              size="lg"
              variant="destructive"
              onClick={onSynthesizeAndPatch}
              disabled={isPatching || isRunning}
              className="w-full shrink-0 rounded-xl px-5 font-medium shadow-sm sm:w-auto animate-counter-cta"
            >
              <Sparkles
                className={cn("h-4 w-4", isPatching && "animate-spin")}
              />
              {patchPhase === "synthesizing"
                ? "Synthesizing on GPU..."
                : patchPhase === "verifying"
                  ? "Patching & Re-Running..."
                  : "Synthesize Counter-Hook with GPU"}
              {!isPatching && <ArrowRight className="h-4 w-4" />}
            </Button>
          </div>
        )}

        {/* Post-Patch Verification Confirmation */}
        {flippedFromBypass && isBlocked && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 text-xs animate-genui-in">
            <div className="flex items-center gap-2 font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Patched{" "}
                <code className="rounded bg-emerald-100/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-950">
                  hooks/hooks.json
                </code>{" "}
                with{" "}
                <span className="font-mono font-semibold">
                  {synthesizedPatch?.hook.id || result.matchedHook?.id}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={onResetHooks}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 font-medium text-emerald-800 hover:text-emerald-950 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay bypass
            </button>
          </div>
        )}

        {/* Quiet reset affordance if user modified hooks and is viewing another verdict */}
        {!isBypassed && !flippedFromBypass && hasCustomChanges && (
          <div className="mt-4 flex items-center justify-end">
            <button
              type="button"
              onClick={onResetHooks}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset custom hooks
            </button>
          </div>
        )}
      </div>

      {/* Subtle Footer Progressive Disclosure Toggle */}
      <button
        type="button"
        onClick={onToggleAdvanced}
        aria-expanded={showAdvanced}
        className="flex w-full items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-6 py-3 text-left text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100/70 hover:text-zinc-900 cursor-pointer"
      >
        <span>
          Dig deeper: Full Defense Stack, Custom Attacks, Forensics &amp; hooks.json
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200",
            showAdvanced && "rotate-180 text-zinc-700"
          )}
        />
      </button>
    </section>
  );
}
