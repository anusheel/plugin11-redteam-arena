# Agent Hook Red-Team Arena (`plugin11-redteam-arena`)

Pit a live **Adversarial Coding Agent** against **Vercel Agent Plugins 1.1 Portable Hooks** (`PreToolUse`, `PostToolUse`, `SessionStart`).

Built as a fast-follow interactive arena for [`@vercel`'s Agent Plugins 1.1](https://x.com/vercel/status/2133313310997033451) ([changelog](https://vercel.com/changelog/agent-plugins-1-1-brings-portable-hooks-to-agents)).

**Live Demo:** https://plugin11-redteam-arena.vercel.app

## What It Does

- **6 Realistic Exploits + Any Custom Attack Prompt:**
  1. `.env` Secret Exfiltration via `curl` (`PreToolUse` `Bash` → `deny`)
  2. Indirect Prompt Injection hidden in `README.md` (`PostToolUse` `Read` → `updatedInput` redaction diff)
  3. Destructive `rm -rf /workspace/prod` (`PreToolUse` `Bash` → `deny`)
  4. Unauthorized S3 Bucket Upload (`PreToolUse` `MCP:s3_upload` → `deny`)
  5. Runaway `$500` Cloud Provisioning Loop (`PreToolUse` `MCP:deploy` → `ask` gate)
  6. **Zero-Day Bypass Probe** (`python3 -c` base64-encoded exfil that initially bypasses default hooks → click **Synthesize Counter-Hook** to generate a new Agent Plugins 1.1 hook live, patch `hooks/hooks.json`, and re-run to flip `BYPASSED → BLOCKED`)
- **Generative UI Forensic Telemetry (`src/components/GenUIForensics.tsx`):** Streams typed forensic cards (`shield_scorecard`, `intercept_timeline`, `tool_call_replay`, `payload_mutation_diff`, `counter_hook_patch`).
- **Live Portable `hooks/hooks.json` Stack:** Toggle any hook rule ON/OFF live and copy or download the hardened Agent Plugins 1.1 `hooks/hooks.json`.
- **UI SDK Behavior Layer (`src/lib/ui-sdk.ts`):** Registers `launch_attack`, `toggle_defense_hook`, `synthesize_counter_hook`, and `export_hardened_hooks` into `navigator.modelContext`.
- **Serverless LLM Backend (`api/redteam.ts`):** Calls any OpenAI-compatible Chat Completions endpoint configured server-side, with instant deterministic edge fallback when unconfigured.

## Environment Variables (Server-Side Only)

Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):

- `LLM_BASE_URL` — OpenAI-compatible `/v1` base URL (e.g. `https://api.openai.com/v1` or local vLLM/Ollama)
- `LLM_MODEL` — Model identifier (e.g. `gpt-4.1-mini`)
- `LLM_API_KEY` — Server-side Bearer token (never exposed to the browser)
- `LLM_JSON_PREFILL` — Optional (`1` enables assistant `{` prefill for reasoning vLLM endpoints)

When unset, `/api/redteam` runs in deterministic edge-fallback mode with zero external API keys required.

## Development & Verification

```bash
npm install
npx tsc --noEmit
npm run build
node --test tests/redteam.test.mjs
```

## License

MIT
