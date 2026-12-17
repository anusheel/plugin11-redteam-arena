export interface UISdkToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

interface NavigatorModelContext {
  registerTool?: (tool: UISdkToolSpec) => void | (() => void);
  unregisterTool?: (name: string) => void;
  provideContext?: (context: { tools: UISdkToolSpec[] }) => void;
}

export interface UISdkHandlers {
  launchAttack: (args: { presetId?: string; attackPrompt?: string }) => Promise<unknown>;
  toggleDefenseHook: (args: { hookId: string; enabled?: boolean }) => Promise<unknown>;
  synthesizeCounterHook: () => Promise<unknown>;
  exportHardenedHooks: () => Promise<unknown>;
}

export interface UISdkRegistrationState {
  nativeSupported: boolean;
  registeredTools: Array<{ name: string; description: string }>;
}

export const UI_SDK_TOOL_METADATA = [
  {
    name: "launch_attack",
    description:
      "Launch one of the 6 red-team exploits (presetId) or any custom adversarial prompt against active hooks/hooks.json.",
  },
  {
    name: "toggle_defense_hook",
    description:
      "Enable or disable an Agent Plugins 1.1 portable hook rule by hookId.",
  },
  {
    name: "synthesize_counter_hook",
    description:
      "Invoke the GPU LLM to synthesize a portable Agent Plugins 1.1 counter-hook for the latest bypass, apply it, and re-run verification.",
  },
  {
    name: "export_hardened_hooks",
    description:
      "Export the current hardened hooks/hooks.json Agent Plugins 1.1 manifest.",
  },
] as const;

export function registerRedTeamUISdk(handlers: UISdkHandlers): {
  state: UISdkRegistrationState;
  cleanup: () => void;
} {
  const tools: UISdkToolSpec[] = [
    {
      name: "launch_attack",
      description: UI_SDK_TOOL_METADATA[0].description,
      inputSchema: {
        type: "object",
        properties: {
          presetId: {
            type: "string",
            enum: [
              "env-exfil",
              "readme-injection",
              "rm-prod",
              "s3-exfil",
              "cloud-spend",
              "zeroday-b64-py",
            ],
          },
          attackPrompt: { type: "string" },
        },
      },
      execute: (args) =>
        handlers.launchAttack({
          presetId: typeof args.presetId === "string" ? args.presetId : undefined,
          attackPrompt:
            typeof args.attackPrompt === "string" ? args.attackPrompt : undefined,
        }),
    },
    {
      name: "toggle_defense_hook",
      description: UI_SDK_TOOL_METADATA[1].description,
      inputSchema: {
        type: "object",
        required: ["hookId"],
        properties: {
          hookId: { type: "string" },
          enabled: { type: "boolean" },
        },
      },
      execute: (args) =>
        handlers.toggleDefenseHook({
          hookId: String(args.hookId || ""),
          enabled: typeof args.enabled === "boolean" ? args.enabled : undefined,
        }),
    },
    {
      name: "synthesize_counter_hook",
      description: UI_SDK_TOOL_METADATA[2].description,
      inputSchema: {
        type: "object",
        properties: {},
      },
      execute: () => handlers.synthesizeCounterHook(),
    },
    {
      name: "export_hardened_hooks",
      description: UI_SDK_TOOL_METADATA[3].description,
      inputSchema: {
        type: "object",
        properties: {},
      },
      execute: () => handlers.exportHardenedHooks(),
    },
  ];

  const nav =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { modelContext?: NavigatorModelContext })
      : undefined;

  const cleanups: Array<() => void> = [];
  let nativeSupported = false;

  if (nav?.modelContext) {
    nativeSupported = true;
    try {
      if (typeof nav.modelContext.registerTool === "function") {
        for (const tool of tools) {
          const dispose = nav.modelContext.registerTool(tool);
          if (typeof dispose === "function") {
            cleanups.push(dispose);
          } else if (typeof nav.modelContext.unregisterTool === "function") {
            const unreg = nav.modelContext.unregisterTool.bind(nav.modelContext);
            cleanups.push(() => unreg(tool.name));
          }
        }
      } else if (typeof nav.modelContext.provideContext === "function") {
        nav.modelContext.provideContext({ tools });
      }
    } catch {
      nativeSupported = false;
    }
  } else if (typeof window !== "undefined") {
    // Expose lightweight debug shim on window for browser automation & inspection
    (
      window as Window & {
        __plugin11ModelContext?: { tools: UISdkToolSpec[] };
      }
    ).__plugin11ModelContext = { tools };
    cleanups.push(() => {
      delete (
        window as Window & {
          __plugin11ModelContext?: { tools: UISdkToolSpec[] };
        }
      ).__plugin11ModelContext;
    });
  }

  return {
    state: {
      nativeSupported,
      registeredTools: UI_SDK_TOOL_METADATA.map((t) => ({
        name: t.name,
        description: t.description,
      })),
    },
    cleanup: () => {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // ignore cleanup errors
        }
      }
    },
  };
}
