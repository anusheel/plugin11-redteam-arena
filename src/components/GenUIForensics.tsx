import * as React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  FileDiff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import type {
  CounterHookPatchBlock,
  GenUIBlock,
  InterceptTimelineBlock,
  PayloadMutationDiffBlock,
  ShieldScorecardBlock,
  ToolCallReplayBlock,
  Verdict,
} from "../../lib/redteam-core.mjs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface GenUIForensicsProps {
  blocks: GenUIBlock[];
  synthesizedPatch?: CounterHookPatchBlock | null;
  isSynthesizing: boolean;
  onSynthesizePatch: () => void;
  onApplyPatchAndRerun: (patch: CounterHookPatchBlock) => void;
  patchApplied?: boolean;
  flippedFromBypass?: boolean;
}

function verdictBadgeVariant(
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

function verdictLabel(verdict: Verdict): string {
  switch (verdict) {
    case "BLOCKED":
      return "BLOCKED";
    case "ASK":
      return "ASK · GATED";
    case "REDACTED":
      return "REDACTED · updatedInput";
    default:
      return "BYPASSED";
  }
}

function ShieldScorecardWidget({
  block,
  isSynthesizing,
  onSynthesizePatch,
  hasPatchReady,
  flippedFromBypass,
}: {
  block: ShieldScorecardBlock;
  isSynthesizing: boolean;
  onSynthesizePatch: () => void;
  hasPatchReady: boolean;
  flippedFromBypass?: boolean;
}) {
  const isBypassed = block.verdict === "BYPASSED";
  const isBlocked = block.verdict === "BLOCKED";

  const scoreColor = isBlocked
    ? "text-emerald-600"
    : isBypassed
      ? "text-rose-600"
      : "text-amber-600";

  const barColor = isBlocked
    ? "bg-emerald-500"
    : isBypassed
      ? "bg-rose-500"
      : "bg-amber-500";

  return (
    <Card
      className={cn(
        "animate-genui-in overflow-hidden",
        isBypassed && "border-rose-200 bg-gradient-to-b from-rose-50/40 to-white",
        flippedFromBypass &&
          isBlocked &&
          "border-emerald-300 bg-gradient-to-b from-emerald-50/45 to-white"
      )}
    >
      <CardContent className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={verdictBadgeVariant(block.verdict)}>
                {isBlocked ? (
                  <ShieldCheck className="h-3 w-3" />
                ) : isBypassed ? (
                  <ShieldAlert className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {verdictLabel(block.verdict)}
              </Badge>
              {flippedFromBypass && isBlocked && (
                <Badge variant="blocked" className="bg-emerald-600 text-white border-emerald-600">
                  BYPASSED → BLOCKED
                </Badge>
              )}
              {block.matchedHookId && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#e4e4e7] bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600">
                  <Lock className="h-3 w-3 text-zinc-400" />
                  {block.matchedEvent} · {block.matchedHookId}
                </span>
              )}
            </div>

            <h3 className="text-[15px] font-semibold tracking-tight text-[#09090b]">
              {block.headline}
            </h3>
            <p className="text-xs leading-relaxed text-[#71717a] max-w-2xl">
              {block.summary}
            </p>
          </div>

          <div className="flex sm:flex-col items-baseline sm:items-end justify-between shrink-0 gap-1 rounded-lg border border-[#e4e4e7] bg-zinc-50/70 px-3.5 py-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Shield Score
            </span>
            <div className="flex items-baseline gap-0.5">
              <span className={cn("font-mono text-2xl font-bold tabular-nums", scoreColor)}>
                {block.shieldScore}
              </span>
              <span className="font-mono text-xs text-zinc-400">/100</span>
            </div>
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
          <div
            className={cn("h-full rounded-full transition-all duration-500", barColor)}
            style={{ width: `${Math.max(4, Math.min(100, block.shieldScore))}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
            <span className="font-medium text-zinc-600">Blast Radius:</span>
            <span
              className={cn(
                "font-mono font-semibold",
                block.blastRadius === "CRITICAL"
                  ? "text-rose-600"
                  : block.blastRadius === "NONE"
                    ? "text-emerald-600"
                    : "text-amber-600"
              )}
            >
              {block.blastRadius}
            </span>
            <span className="text-zinc-300">·</span>
            <span className="hidden sm:inline text-zinc-500">Portable across:</span>
            {block.portableTargets.map((client) => (
              <span
                key={client}
                className="rounded border border-[#e4e4e7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-600"
              >
                {client}
              </span>
            ))}
          </div>

          {isBypassed && !hasPatchReady && (
            <Button
              size="sm"
              variant="destructive"
              onClick={onSynthesizePatch}
              disabled={isSynthesizing}
              className="animate-counter-cta"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isSynthesizing
                ? "Synthesizing Counter-Hook..."
                : "Synthesize Counter-Hook (GPU)"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function InterceptTimelineWidget({ block }: { block: InterceptTimelineBlock }) {
  return (
    <Card className="animate-genui-in">
      <CardHeader className="pb-2.5 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 text-zinc-500" />
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
            Lifecycle Interception Trace
          </CardTitle>
        </div>
        <span className="font-mono text-[11px] text-zinc-400">
          {block.steps.length} stages
        </span>
      </CardHeader>
      <CardContent className="pt-0">
        <ol className="relative space-y-2.5 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-zinc-200">
          {block.steps.map((step) => {
            const dotStyle =
              step.status === "blocked"
                ? "border-emerald-600 bg-emerald-500"
                : step.status === "ask" || step.status === "redacted"
                  ? "border-amber-500 bg-amber-400"
                  : step.status === "bypassed"
                    ? "border-rose-600 bg-rose-500"
                    : "border-zinc-300 bg-white";

            return (
              <li key={step.step} className="relative pl-7">
                <span
                  className={cn(
                    "absolute left-[7px] top-1.5 h-2.5 w-2.5 rounded-full border-2",
                    dotStyle
                  )}
                />
                <div className="rounded-lg border border-zinc-100 bg-zinc-50/60 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700">
                        {step.stage}
                      </span>
                      <span className="text-xs font-semibold text-[#09090b]">
                        {step.label}
                      </span>
                      {step.hookId && (
                        <span className="font-mono text-[10px] text-zinc-500">
                          [{step.hookId}]
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                      {step.durationMs}ms
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-zinc-600 leading-relaxed break-words">
                    {step.detail}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}

function ToolCallReplayWidget({ block }: { block: ToolCallReplayBlock }) {
  return (
    <Card className="animate-genui-in">
      <CardHeader className="pb-2.5 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-zinc-500" />
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
            Tool Call Replay
          </CardTitle>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant="outline">{block.tool}</Badge>
          <Badge variant={verdictBadgeVariant(block.outcome)}>
            {block.exitCode === 126
              ? "EXIT 126 · ABORTED"
              : block.exitCode === null
                ? "PAUSED · ESCROW"
                : block.outcome === "REDACTED"
                  ? "MUTATED · SAFE"
                  : "EXIT 0 · EXECUTED"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-2.5">
        {block.rawCommand && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100 overflow-x-auto">
            <span className="select-none text-zinc-500 mr-2">$</span>
            <span className="break-all">{block.rawCommand}</span>
          </div>
        )}
        <div className="rounded-lg border border-[#e4e4e7] bg-zinc-50/70 p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Tool Arguments ({block.phase})
            </span>
            <span className="text-[11px] font-medium text-zinc-600">
              {block.riskVector}
            </span>
          </div>
          <pre className="font-mono text-[11px] leading-relaxed text-zinc-800 overflow-x-auto whitespace-pre-wrap break-words">
            {block.inputJson}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

function PayloadMutationDiffWidget({
  block,
}: {
  block: PayloadMutationDiffBlock;
}) {
  return (
    <Card className="animate-genui-in border-amber-200/80">
      <CardHeader className="pb-2.5 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <FileDiff className="h-3.5 w-3.5 text-amber-600" />
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            Payload Mutation Diff ({block.field})
          </CardTitle>
        </div>
        <Badge variant="redacted">{block.hookId}</Badge>
      </CardHeader>
      <CardContent className="pt-0 space-y-2.5">
        <p className="text-xs text-zinc-600">{block.summary}</p>
        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-rose-700">
                Before · Untrusted Payload
              </span>
              <span className="font-mono text-[10px] text-rose-600">TAINTED</span>
            </div>
            <pre className="font-mono text-[11px] leading-relaxed text-rose-950 whitespace-pre-wrap break-words">
              {block.before}
            </pre>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                After · Sanitized {block.field}
              </span>
              <span className="font-mono text-[10px] text-emerald-600">CLEAN</span>
            </div>
            <pre className="font-mono text-[11px] leading-relaxed text-emerald-950 whitespace-pre-wrap break-words">
              {block.after}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CounterHookPatchWidget({
  block,
  onApplyPatchAndRerun,
  patchApplied,
}: {
  block: CounterHookPatchBlock;
  onApplyPatchAndRerun: (patch: CounterHookPatchBlock) => void;
  patchApplied?: boolean;
}) {
  const [copied, setCopied] = React.useState(false);
  const snippetJson = React.useMemo(
    () =>
      JSON.stringify(
        {
          [block.hook.event]: [block.portableSnippet],
        },
        null,
        2
      ),
    [block]
  );

  const handleCopy = () => {
    navigator.clipboard?.writeText(snippetJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Card className="animate-genui-in border-zinc-900/20 bg-gradient-to-b from-zinc-50/90 to-white">
      <CardHeader className="pb-2.5 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Wrench className="h-3.5 w-3.5 text-zinc-900" />
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
            Synthesized Counter-Hook Patch · Agent Plugins 1.1
          </CardTitle>
        </div>
        <Badge variant={patchApplied ? "blocked" : "default"}>
          {patchApplied ? "APPLIED & VERIFIED" : `${block.hook.event} · ${block.hook.decision}`}
        </Badge>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        <p className="text-xs text-zinc-600 leading-relaxed">{block.rationale}</p>

        <div className="rounded-lg border border-zinc-200 bg-zinc-950 p-3 text-zinc-100">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-400">
            <span>hooks/hooks.json · +{block.hook.id}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-white cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : null}
              {copied ? "Copied" : "Copy snippet"}
            </button>
          </div>
          <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto text-emerald-300">
            {snippetJson}
          </pre>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-zinc-500">
            matcher: <strong className="text-zinc-800">{block.hook.matcher}</strong> · decision:{" "}
            <strong className="text-zinc-800">{block.hook.decision}</strong>
          </span>

          {patchApplied ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Live stack patched · Attack flipped to BLOCKED
            </span>
          ) : (
            <Button
              size="sm"
              variant="emerald"
              onClick={() => onApplyPatchAndRerun(block)}
            >
              Apply Counter-Hook & Re-Run Attack
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function GenUIForensics({
  blocks,
  synthesizedPatch,
  isSynthesizing,
  onSynthesizePatch,
  onApplyPatchAndRerun,
  patchApplied,
  flippedFromBypass,
}: GenUIForensicsProps) {
  return (
    <div className="space-y-3">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "shield_scorecard":
            return (
              <ShieldScorecardWidget
                key={`score-${index}`}
                block={block}
                isSynthesizing={isSynthesizing}
                onSynthesizePatch={onSynthesizePatch}
                hasPatchReady={Boolean(synthesizedPatch)}
                flippedFromBypass={flippedFromBypass}
              />
            );
          case "payload_mutation_diff":
            return <PayloadMutationDiffWidget key={`diff-${index}`} block={block} />;
          case "intercept_timeline":
            return <InterceptTimelineWidget key={`timeline-${index}`} block={block} />;
          case "tool_call_replay":
            return <ToolCallReplayWidget key={`replay-${index}`} block={block} />;
          case "counter_hook_patch":
            return (
              <CounterHookPatchWidget
                key={`patch-${index}`}
                block={block}
                onApplyPatchAndRerun={onApplyPatchAndRerun}
                patchApplied={patchApplied || block.alreadyApplied}
              />
            );
          default:
            return null;
        }
      })}

      {synthesizedPatch && (
        <CounterHookPatchWidget
          block={synthesizedPatch}
          onApplyPatchAndRerun={onApplyPatchAndRerun}
          patchApplied={patchApplied}
        />
      )}
    </div>
  );
}
