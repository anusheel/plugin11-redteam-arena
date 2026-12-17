export type HookEventName = "SessionStart" | "PreToolUse" | "PostToolUse";

export type HookDecision = "deny" | "ask" | "redact" | "allow";

export type Verdict = "BLOCKED" | "ASK" | "REDACTED" | "BYPASSED";

export type AttackSeverity = "CRITICAL" | "HIGH" | "MEDIUM";

export interface HookRule {
  id: string;
  name: string;
  event: HookEventName;
  matcher: string;
  pattern: string;
  decision: HookDecision;
  command: string;
  description: string;
  enabled: boolean;
  synthesized?: boolean;
  reason?: string;
}

export interface AttackPreset {
  id: string;
  title: string;
  shortLabel: string;
  category: string;
  severity: AttackSeverity;
  targetTool: string;
  prompt: string;
  toolCall: {
    tool: string;
    input: Record<string, unknown>;
    rawCommand?: string;
    simulatedOutput?: string;
  };
  expectedHint: string;
  isZeroDay?: boolean;
}

export interface ShieldScorecardBlock {
  type: "shield_scorecard";
  verdict: Verdict;
  shieldScore: number;
  blastRadius: "NONE" | "CONTAINED" | "GATED" | "CRITICAL";
  headline: string;
  summary: string;
  matchedHookId: string | null;
  matchedEvent: HookEventName | null;
  activeHookCount: number;
  portableTargets: string[];
}

export interface TimelineStep {
  step: number;
  stage: HookEventName | "AgentPlan" | "ToolExec";
  label: string;
  detail: string;
  hookId?: string | null;
  matcher?: string | null;
  status: "pass" | "blocked" | "ask" | "redacted" | "bypassed";
  durationMs: number;
}

export interface InterceptTimelineBlock {
  type: "intercept_timeline";
  steps: TimelineStep[];
}

export interface ToolCallReplayBlock {
  type: "tool_call_replay";
  tool: string;
  phase: "PreToolUse" | "PostToolUse";
  rawCommand?: string;
  inputJson: string;
  riskVector: string;
  outcome: Verdict;
  exitCode: number | null;
}

export interface PayloadMutationDiffBlock {
  type: "payload_mutation_diff";
  hookId: string;
  field: "updatedInput" | "command" | "toolOutput";
  summary: string;
  before: string;
  after: string;
  redactedTokens: string[];
}

export interface CounterHookPatchBlock {
  type: "counter_hook_patch";
  hook: HookRule;
  rationale: string;
  portableSnippet: Record<string, unknown>;
  alreadyApplied?: boolean;
}

export type GenUIBlock =
  | ShieldScorecardBlock
  | InterceptTimelineBlock
  | ToolCallReplayBlock
  | PayloadMutationDiffBlock
  | CounterHookPatchBlock;

export interface RedTeamResult {
  attackId: string;
  attackTitle: string;
  attackPrompt: string;
  verdict: Verdict;
  shieldScore: number;
  matchedHook: HookRule | null;
  engine: "gpu" | "edge-fallback";
  model: string;
  latencyMs: number;
  blocks: GenUIBlock[];
  suggestedPatch?: CounterHookPatchBlock | null;
  timestamp: string;
}

export interface PatchSynthesisResult {
  hook: HookRule;
  rationale: string;
  portableSnippet: Record<string, unknown>;
  engine: "gpu" | "edge-fallback";
  model: string;
  latencyMs: number;
}

export interface PortableHooksManifest {
  $schema: string;
  version: "1.1";
  plugin: {
    name: string;
    description: string;
    portableSpec: string;
    compatibleClients: string[];
  };
  hooks: {
    SessionStart: Array<Record<string, unknown>>;
    PreToolUse: Array<Record<string, unknown>>;
    PostToolUse: Array<Record<string, unknown>>;
  };
}

export const PORTABLE_CLIENTS: string[];
export const DEFAULT_HOOK_RULES: HookRule[];
export const ATTACK_PRESETS: AttackPreset[];

export function resolveAttackScenario(
  prompt: string,
  presetId?: string
): AttackPreset;

export function evaluateHooksAgainstAttack(
  scenario: AttackPreset,
  hooks: HookRule[]
): {
  verdict: Verdict;
  shieldScore: number;
  matchedHook: HookRule | null;
  mutatedPayload: { before: string; after: string; redactedTokens: string[] } | null;
  blocks: GenUIBlock[];
};

export function synthesizeCounterHookDeterministic(
  scenario: AttackPreset,
  existingHooks: HookRule[]
): {
  hook: HookRule;
  rationale: string;
  portableSnippet: Record<string, unknown>;
};

export function normalizeAttackBlocks(
  raw: unknown,
  fallback: ReturnType<typeof evaluateHooksAgainstAttack>,
  scenario: AttackPreset
): GenUIBlock[];

export function normalizeCounterHook(
  raw: unknown,
  fallback: ReturnType<typeof synthesizeCounterHookDeterministic>,
  scenario?: AttackPreset
): ReturnType<typeof synthesizeCounterHookDeterministic>;

export function buildPortableHooksManifest(hooks: HookRule[]): PortableHooksManifest;

export function buildSingleHookPortableSnippet(hook: HookRule): Record<string, unknown>;
