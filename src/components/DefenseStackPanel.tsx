import * as React from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  RotateCcw,
  Shield,
  Sparkles,
} from "lucide-react";
import {
  buildPortableHooksManifest,
  type HookRule,
} from "../../lib/redteam-core.mjs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

interface DefenseStackPanelProps {
  hooks: HookRule[];
  matchedHookId?: string | null;
  onToggleHook: (hookId: string, enabled: boolean) => void;
  onResetHooks: () => void;
  hasCustomChanges: boolean;
}

function decisionVariant(
  decision: HookRule["decision"]
): "blocked" | "ask" | "redacted" | "secondary" {
  switch (decision) {
    case "deny":
      return "blocked";
    case "ask":
      return "ask";
    case "redact":
      return "redacted";
    default:
      return "secondary";
  }
}

export function DefenseStackPanel({
  hooks,
  matchedHookId,
  onToggleHook,
  onResetHooks,
  hasCustomChanges,
}: DefenseStackPanelProps) {
  const [activeTab, setActiveTab] = React.useState("hooks");
  const [copied, setCopied] = React.useState(false);

  const enabledCount = hooks.filter((h) => h.enabled).length;
  const manifestJson = React.useMemo(
    () => JSON.stringify(buildPortableHooksManifest(hooks), null, 2),
    [hooks]
  );

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(manifestJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([manifestJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hooks.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3 border-b border-[#e4e4e7]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-zinc-900" />
            <CardTitle>Defense Stack</CardTitle>
            <Badge variant="outline" className="font-mono text-[10px]">
              {enabledCount}/{hooks.length} active
            </Badge>
          </div>

          {hasCustomChanges && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onResetHooks}
              className="h-7 px-2 text-[11px] text-zinc-500"
              title="Reset to default hooks/hooks.json"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          )}
        </div>
        <p className="text-xs text-[#71717a]">
          Toggle Agent Plugins 1.1 portable hooks live or export the hardened{" "}
          <code className="rounded bg-zinc-100 px-1 py-0.5 text-[11px] text-zinc-800">
            hooks/hooks.json
          </code>
          .
        </p>
      </CardHeader>

      <CardContent className="p-3.5">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="hooks">
              <Shield className="h-3.5 w-3.5" />
              Active Rules
            </TabsTrigger>
            <TabsTrigger value="json">
              <Code2 className="h-3.5 w-3.5" />
              hooks/hooks.json
            </TabsTrigger>
          </TabsList>

          <TabsContent value="hooks" className="space-y-2">
            {hooks.map((hook) => {
              const isMatched = matchedHookId === hook.id;
              return (
                <div
                  key={hook.id}
                  className={cn(
                    "rounded-lg border p-3 transition-all",
                    hook.enabled
                      ? "border-[#e4e4e7] bg-white"
                      : "border-zinc-200/70 bg-zinc-50/70 opacity-65",
                    isMatched &&
                      "border-emerald-300 bg-emerald-50/35 ring-1 ring-emerald-500/20",
                    hook.synthesized &&
                      !isMatched &&
                      "border-zinc-900/25 bg-zinc-50/60"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#09090b] truncate">
                          {hook.name}
                        </span>
                        {hook.synthesized && (
                          <Badge variant="default" className="text-[9px] px-1.5 py-0">
                            <Sparkles className="h-2.5 w-2.5" />
                            SYNTHESIZED
                          </Badge>
                        )}
                        {isMatched && (
                          <Badge variant="blocked" className="text-[9px] px-1.5 py-0">
                            TRIGGERED
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-700">
                          {hook.event}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          matcher: <strong className="text-zinc-800">{hook.matcher}</strong>
                        </span>
                        <Badge
                          variant={decisionVariant(hook.decision)}
                          className="text-[10px] py-0 px-1.5"
                        >
                          {hook.decision}
                        </Badge>
                      </div>
                    </div>

                    <Switch
                      checked={hook.enabled}
                      onCheckedChange={(checked) => onToggleHook(hook.id, checked)}
                      aria-label={`Toggle ${hook.name}`}
                    />
                  </div>

                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#71717a]">
                    {hook.description}
                  </p>
                </div>
              );
            })}
          </TabsContent>

          <TabsContent value="json" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-zinc-500">
                Agent Plugins 1.1 · Portable Spec
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" onClick={handleCopyJson}>
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button size="sm" variant="default" onClick={handleDownloadJson}>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-950 p-3 max-h-[540px] overflow-auto">
              <pre className="font-mono text-[11px] leading-relaxed text-zinc-200 whitespace-pre">
                {manifestJson}
              </pre>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
