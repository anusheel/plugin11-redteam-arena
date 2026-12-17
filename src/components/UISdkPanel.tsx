import { Cpu } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { UISdkRegistrationState } from "@/lib/ui-sdk";

interface UISdkPanelProps {
  sdkState: UISdkRegistrationState;
}

export function UISdkPanel({ sdkState }: UISdkPanelProps) {
  return (
    <Card>
      <CardHeader className="pb-2.5 flex-row items-center justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 text-zinc-500" />
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
            UI SDK · navigator.modelContext
          </CardTitle>
        </div>
        <Badge variant={sdkState.nativeSupported ? "blocked" : "outline"}>
          {sdkState.nativeSupported ? "NATIVE" : "SHIM READY"}
        </Badge>
      </CardHeader>
      <CardContent className="pt-0 space-y-2">
        <p className="text-xs text-zinc-500">
          {sdkState.registeredTools.length} interactive arena tools exposed for browser agents:
        </p>
        <ul className="space-y-1.5">
          {sdkState.registeredTools.map((tool) => (
            <li
              key={tool.name}
              className="rounded-lg border border-zinc-100 bg-zinc-50/80 px-2.5 py-2"
            >
              <div className="font-mono text-[11px] font-semibold text-zinc-900">
                {tool.name}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-zinc-500">
                {tool.description}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
