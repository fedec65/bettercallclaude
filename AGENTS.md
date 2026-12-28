# BetterCallClaude - Agent Guide

> **Version**: 5.0.2
> **License**: AGPL-3.0  
> **Language**: English (primary), German/French/Italian (legal terminology)  

## Recent work (session memory)
- **2026-12-27 — v5.1.0 prepared, uncommitted on `main`**: privacy hook re-tiered after a Lucerne attorney reported prompts on every case-law query naming `Berufsgeheimnis` / `Art. 13 BGFA`. The 27 doctrine and statute patterns moved from `STRONG_PATTERNS` to a new `TOPIC_PATTERNS` tier that prompts only with a client/case discriminator (`Mandant`, `client`, `dossier`, `Aktenzeichen`, privileged path); the four document markings stay strong; hyphen-compounded "client" in `attorney-client privilege` is no longer a discriminator. `strict` denies any marker. New `off` mode, honoured only from the host plugin setting (`MODE_SEVERITY.off = -1` keeps `~/.betterask/config.yaml` raise-only). `privacy_mode` added to `plugin.json` `userConfig` (`options` picker, Claude Code >= 2.1.271) and the hook reads the documented `CLAUDE_PLUGIN_OPTION_PRIVACY_MODE`; `CLAUDE_PLUGIN_USER_CONFIG` was never a documented variable, which is why `cloud` was unreachable before. Cowork delivery of the option env var remains unverified. Tests 82 -> 116 including a spawn-based end-to-end `off` check; `/privacy`, `hooks.json` description, both READMEs, `privacy-routing` + `legal-web-research` skills, `help.md`, `version.md`, `SUBMISSION_MATERIALS`, `AGENT_ARCHITECTURE`, CHANGELOG updated; all version fields bumped to 5.1.0 including root `package.json`/lock (`check-directory-readiness.js` requires npm/plugin/marketplace agreement). Clean-worktree source + ZIP audits green. **Cowork live verification (same day, via `cua do switch host`; osascript/AX input is denied for this process and REA sees only Electron chrome):** uploaded the 5.1.0 ZIP through Plugins → Add → Upload plugin; the install accepted the manifest incl. `options` (v5.1.0 shown, 8 connectors connected). In a Cowork chat, `search_decisions` with `Berufsgeheimnis Art. 321 StGB` ran with **no prompt** (538 results) while Write of `Streng vertraulich - Mandant Meier` triggered the hook prompt (`category: streng-vertraulich`, declined); `/bettercallclaude:privacy` reported balanced with the four-mode table. **Cowork has no UI for plugin `userConfig`** (plugin page: Overview/Permissions/Files only; `…` menu: Edit with Claude/Rename/Duplicate/Download/Disable/Delete; chat has no `/config` or `/plugin` built-in), so `cloud`/`off` are unreachable on Cowork and only balanced/strict via `/privacy` apply there. Static evidence: Cowork VM runtime `claude-code-vm/2.1.358` contains `CLAUDE_PLUGIN_OPTION_` (hook help text + `hook_spawn_started`) and no `CLAUDE_PLUGIN_USER_CONFIG`; desktop `app.asar` `user_config` code is the DXT/MCPB bridge only. Option store is `pluginConfigs.<plugin@marketplace>.options` in settings.json; Cowork's `cowork_settings.json` (the VM's `~/.claude/settings.json`) has none. A live CLI check of the option channel was impossible: inherited `ANTHROPIC_API_KEY` invalid and stored OAuth expired. Temporary upload deleted (registry back to the user's `bettercallclaude.de` entry only), Claude window restored to 1957,90 / 2430x1297, test chat "Berufsgeheimnis Art. 321 StGB" left in the Cowork sidebar. Docs corrected so nothing points Cowork users to a non-existent settings field. **PR #88** (`feat/privacy-hook-topic-tier` → `dev`, commits f8452d7 → 82502a2) — Devin Review rounds on each push: 5 yellow findings (effective-mode status, "client" inside privilege phrases, procedural words as context, `Mandat`/`mandato`, Cowork fallback strict), then `mandat d'arrêt` as false client context, then `mandat de dépôt de brevet` mistaken for a warrant — all fixed with red→green tests (suite 82 → 122); final Devin `pass` with no new findings. Only unambiguous French court warrants (`d'arrêt`, `d'amener`, `de perquisition`) are excluded from topic context. CI does not run on `→ dev` PRs (`ci.yml` targets `main` only); it will run on the `dev → main` release PR. Not merged; no tag.
- **2026-12-10 — v5.0.2 prepared**: doctor and legal examples use the standalone decision BGE 145 III 225 (pinpoint E. 4.2 S. 237); BGE 145 III 229 is only a page inside that decision, not a separate citation. Companion MCP PR #53 restricts `get_bge_decision` to exact normalized reference-field matches so a newer decision citing the requested BGE cannot be returned instead. Railway deployment `d5692059-d27a-42b5-915b-a6b1b20d3479` for merge `c6892c6` succeeded.
- **2026-12-09 — connector-independent agent tools**: 21 connector-dependent agents omit `tools:` so they inherit plugin-scoped, bare, and desktop UUID-qualified MCP tools. `web-research-specialist` keeps its static Read/Grep/Glob/Bash list so inherited WebSearch cannot expose case material. Exact-name MCP allow-lists cannot cover connector-generated names. `generate-tool-frontmatter.js` now handles commands/skills only; `check-tool-names.js` rejects agent allow-lists and retains dual-name parity checks for commands/skills. Doctor Step 3 distinguishes naming mismatch, absent main-session tool, and tool-call failure. Companion `BetterCallClaudeMCP` change (separate repo, deployment required): stdio/HTTP handlers now await async `legal_analyze` and `legal_draft`; serializing their Promises caused `{}`, with no MCP sampling dependency.

- **2026-11-26 — v5.0.0 prepared**: canonical plugin becomes remote-only. The bundled local Ollama STDIO server is removed from the shipped plugin; `.mcp.json` now declares nine remote MCP servers only (eight HTTP on `mcp.bettercallclaude.ch` + `swiss-caselaw` SSE on `mcp.opencaselaw.ch`). Optional local privacy classification can be built from `mcp-servers-src/ollama` and registered in a separate manual MCP configuration. Documentation (README, CONNECTORS, PRIVACY, AGENT_ARCHITECTURE, SUBMISSION_MATERIALS, AGENTS, CONTRIBUTING, SECURITY) aligned to the remote-only canonical packaging plus optional manual Ollama path. Hook filename corrected to `privacy-check.js`.

- **2026-09-20 — v4.11.9 released**: all 21 agents switched to `model: inherit` (was 17 sonnet / 2 opus / 2 haiku), so every dispatched agent runs on the user-selected conversation model. `CONTRIBUTING.md` model policy updated from "must declare model / opus-sonnet-haiku tiers" to "inherit for all agents". Devin Review flagged inherit as a bug citing the old rule — answered on PR #74 that the rule is superseded.

- **2026-09-01 — v4.11.8 prepared**: safety net for the v4.11.6 dual-naming fix. (1) `/doctor` gained an **agent-route probe** (new Step 3): it dispatches `citation-specialist` via `Task` from the top-level command (Task is not granted to nested subagents on Cowork — learned in 4.11.7) to run one `validate_citation` call, so a broken agent route now fails doctor instead of passing as it did for the v4.11.5 reporter. (2) **`scripts/check-tool-names.js`** enforces that every `mcp__…` entry in agents/commands/skills `tools:` frontmatter has its twin under the other naming convention (scoped `mcp__plugin_bettercallclaude_<server>__<tool>` ↔ bare `mcp__<server>__<tool>`); wired into CI as "Check MCP tool-name parity". Audit of shipped tree: 68 files / 1658 entries, all paired. Root-cause lesson recorded: **never hardcode a single MCP naming convention** — hosts differ.

- **2026-09-01 — v4.11.7 prepared**: briefing flow flattening. `/bettercallclaude:briefing` used to invoke `swiss-legal-briefing-coordinator` once and the coordinator spawned the panel + ran Q&A internally; Cowork Desktop does not grant `Task` to nested subagents (verified: panel dispatch silently fell back to "single-agent mode"), so the user saw a synthesised brief with no observable signal that the panel had not actually run. Fix: the command now owns panel dispatch via Task at the top-level session (where it works on every host), the coordinator becomes a pure planner (Mode A = classify+roster, Mode D = build plan from Q&A history) with no spawns and no `Task` in its frontmatter. Briefing agent has `Task` removed (was added in 9c26273 but turned out to be a no-op on Cowork — keeping it would have been misleading). Files: `bettercallclaude/commands/briefing.md` (added `Task`, rewrote New Briefing into Phases A–F), `bettercallclaude/agents/briefing.md` (removed `Task`, restructured into two modes, dropped memory schema that moved to the command). Follow-up issue #69 (open): prefer `fedlex-sparql` over `swiss-caselaw` for art. 257 retrieval — deferred.

- **2026-08-31 — v4.11.6 released**: agents/skills/commands `tools:` frontmatter whitelists every MCP tool under both names (`mcp__plugin_bettercallclaude_<server>__<tool>` + `mcp__<server>__<tool>`) — fixes the "No such tool available: mcp__fedlex-sparql__get_article" the user reporter saw (14/14 failures on the agent route, other 3 routes fine). `generate-tool-frontmatter.js` now covers `agents/` and is idempotent. PR #68 dev→main; Devin review found coordinators missing `Task` → added to orchestrator+briefing (9c26273, later superseded by the 4.11.7 flattening). Asset `bettercallclaude-4.11.6.zip` shipped via GitHub release `v4.11.6`.

- **2026-08-30 — v4.11.5 released**: ollama connector fixed on Cowork. Root cause: the host bridge drops any `.mcp.json` server that references `${user_config.*}` (log: `user_config is not supported on the desktop host bridge; dropping server`). Fix: removed the `env` block and the dead `ollama_host` userConfig key. Verified end-to-end on Cowork (`/doctor` 10/10, `ollama_check_status` online, 22 local models). Details: `docs/project-management/2026-08-30-ollama-cowork-userconfig-fix.md`.
- **Known-good release flow**: edit on `main` → `git stash` → `checkout dev` → `merge --ff-only main` → `stash pop` → test (`node bettercallclaude/scripts/privacy-check.test.js`, 82 expected) → `bash scripts/package-plugin.sh` → commit dev → PR #N (dev→main) → wait for Devin review → merge → `checkout main && pull` → `git tag vX.Y.Z <merge> && git push origin vX.Y.Z` → `gh run watch` → verify release asset.
- **Cowork debug tip**: plugin host logs at `~/Library/Logs/Claude/main.log`; plugin runs inside a gVisor VM (gateway `172.16.10.1`) but loopback to the host Mac **does** work (proven by ollama 4.11.5 test).

---

## Project Overview

BetterCallClaude is a **Swiss Legal Intelligence Plugin** for Claude Code CLI and Cowork Desktop. It provides deep integration with Swiss legal databases, multi-lingual legal analysis (DE/FR/IT/EN), and built-in Anwaltsgeheimnis (attorney-client privilege) protection.

The project implements a dual-interface architecture combining granular commands for precise control with autonomous agents for complex multi-step legal workflows.

### Key Capabilities

- **BGE/ATF/DTF precedent research** - Search Swiss Federal Supreme Court decisions
- **Litigation strategy** - Risk assessment, cost-benefit analysis, procedural pathway evaluation
- **Legal drafting** - Contracts, court briefs, legal opinions with proper citation formatting
- **Adversarial analysis** - Three-agent workflow (advocate, adversary, judicial analyst)
- **Citation verification** - Cross-language citation validation (BGE/ATF/DTF formats)
- **All 26 Swiss cantons** - Full cantonal coverage with court systems and citation formats

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | none for remote MCP connectors; Node.js >= 20 for timeline rendering and optional Ollama build | Remote MCP servers run on hosted infrastructure |
| Language | TypeScript 5.7 | Optional Ollama classifier source (`mcp-servers-src/ollama`) |
| Bundler | esbuild | Optional Ollama classifier bundle |
| Testing | vitest, jest | Optional Ollama classifier and hook tests |
| Protocol | MCP (Model Context Protocol) | Tool/communication standard |
| Transport | HTTP / SSE | Remote MCP server communication |

### MCP Servers

| Server | Transport | Purpose |
|--------|-----------|---------|
| `entscheidsuche` | HTTP | Swiss court decision search (federal + cantonal) |
| `bge-search` | HTTP | Federal Supreme Court decision search |
| `legal-citations` | HTTP | Citation verification and formatting |
| `fedlex-sparql` | HTTP | Federal legislation database (SPARQL) |
| `onlinekommentar` | HTTP | Swiss legal commentaries |
| `legal-persona` | HTTP | Swiss judicial persona analysis and deadline computation |
| `tas-jurisprudence` | HTTP | CAS/TAS sports arbitration awards search |
| `workflows-ch` | HTTP | Custom workflow definitions: validation, persistence, run logging |
| `swiss-caselaw` | SSE | Case-law search, citation graphs, doctrine (opencaselaw.ch) |
| `ollama` | STDIO (local, optional) | Privacy classification (Anwaltsgeheimnis detection), built from `mcp-servers-src/ollama` |

The nine remote HTTP/SSE servers connect to `https://mcp.bettercallclaude.ch` or `https://mcp.opencaselaw.ch`. The optional `ollama` classifier, if built and registered manually, runs locally for attorney-client privilege detection (Art. 321 StGB).

---

## Project Structure

```
BetterCallClaude/
├── bettercallclaude/              # Main plugin directory (Cowork marketplace layout)
│   ├── .claude-plugin/
│   │   └── plugin.json            # Plugin manifest (name, version, description)
│   ├── .mcp.json                  # MCP server configuration (remote URLs only)
│   ├── agents/                    # 22 agent definitions (*.md with YAML frontmatter)
│   │   ├── orchestrator.md        # Workflow coordinator
│   │   ├── researcher.md          # Legal research specialist
│   │   ├── strategist.md          # Case strategy
│   │   ├── drafter.md             # Document drafting
│   │   ├── advocate.md            # Adversarial workflow (advocate)
│   │   ├── adversary.md           # Adversarial workflow (challenger)
│   │   ├── judicial.md            # Adversarial workflow (synthesizer)
│   │   └── ... (15 more agents)
│   ├── commands/                  # 31 command definitions (*.md with YAML frontmatter)
│   │   ├── legal.md               # Intelligent gateway
│   │   ├── research.md            # Precedent search
│   │   ├── strategy.md            # Litigation strategy
│   │   ├── draft.md               # Document drafting
│   │   ├── adversarial.md         # Three-agent analysis
│   │   └── ... (15 more commands)
│   ├── skills/                    # 18 skill modules (SKILL.md with YAML frontmatter)
│   │   ├── swiss-legal-research/
│   │   ├── swiss-legal-strategy/
│   │   ├── swiss-legal-drafting/
│   │   ├── swiss-citation-formats/
│   │   ├── citation-content-verify/ # Substantive citation verification (existence + entailment)
│   │   ├── legal-chronology/        # Sourced case chronology (events, conflicts, gaps, deadlines)
│   │   └── ... (11 more skills)
│   ├── hooks/
│   │   └── hooks.json             # PreToolUse hook for privacy detection
│   └── scripts/                   # Runtime scripts (privacy-check.js, timeline-render.mjs)
│
├── mcp-servers-src/               # Optional Ollama classifier source
│   └── ollama/                    # Local privacy classification server source
│
├── scripts/                       # Build and packaging scripts
│   ├── package-plugin.sh          # Creates distributable plugin zip
│   └── fetch-onlinekommentar-data.js
│
├── docs/                          # Documentation
│   ├── AGENT_ARCHITECTURE.md      # Agent system design
│   ├── CONNECTORS.md              # MCP server API documentation
│   ├── PRIVACY.md                 # Privacy and data-flow notes
│   ├── SUBMISSION_MATERIALS.md    # Plugin directory submission facts
│   ├── workflows/                 # Workflow documentation
│   └── images/                    # Screenshots, diagrams
│
├── tests/                         # Python test structure (legacy/development)
├── .github/workflows/             # CI/CD
│   ├── ci.yml                     # Source audit, marketplace/plugin.json validation,
│   │                              # directory readiness, skill frontmatter, hook quoting,
│   │                              # MCP tool-name parity, privacy tests, packaging/ZIP audit
│   └── release.yml                # Release automation
├── package.json                   # Root package (build orchestration)
├── README.md                      # User-facing documentation
├── CONNECTORS.md                  # MCP server integration guide
├── CHANGELOG.md                   # Version history
└── LICENSE                        # AGPL-3.0
```

---

## Build and Test Commands

### Prerequisites

- Node.js >= 20 for packaging, the included privacy hook, `/legal-timeline`, and building the optional Ollama classifier from source; the optional build matches the esbuild `node20` target
- npm >= 9

### Development Commands

```bash
# Package the plugin into a distributable zip (no local build required)
npm run package

# Build the optional Ollama classifier from source
npm run build:ollama
```

### Direct Script Execution

```bash
# Create distributable plugin zip
bash scripts/package-plugin.sh
```

---

## Code Style Guidelines

### TypeScript (optional Ollama classifier source)

- **Target**: ES2022, **module: Node16 / ESM** (`"type": "module"` in `package.json`)
- **Strict mode**: Enabled (`strict: true`)
- **Unused checks**: `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`
- **Naming**: PascalCase for classes/interfaces, camelCase for functions/variables
- **Formatting**: Prettier with default config

### YAML Frontmatter (Agents/Commands/Skills)

All markdown files in `agents/`, `commands/`, and `skills/` must include YAML frontmatter. Connector-dependent agents omit `tools:` so they inherit all session tools, including desktop connectors with generated UUID names. `web-research-specialist` instead keeps its static Read/Grep/Glob/Bash list:

```yaml
---
name: agent-name
description: "Brief description of purpose"
model: inherit
---
```

Commands and skills can retain curated `tools:` lists; their plugin MCP entries must include both scoped and bare names.

### File Naming Conventions

- **Agents**: `kebab-case.md` (e.g., `prompt-engineer.md`)
- **Commands**: `kebab-case.md` (e.g., `doc-analyze.md`)
- **Skills**: Directory in `kebab-case/`, containing `SKILL.md`

---

## Testing Instructions

### Privacy Hook Tests

```bash
node bettercallclaude/scripts/privacy-check.test.js
```

### Optional Ollama Classifier Build Verification

```bash
cd mcp-servers-src/ollama
npm run build:bundle
```

### CI Validation

The CI pipeline (`/.github/workflows/ci.yml`) validates:

1. **Marketplace manifest** — `.claude-plugin/marketplace.json` schema
2. **Plugin manifest** — `bettercallclaude/.claude-plugin/plugin.json` required fields
3. **Plugin subdirectory contents** — `agents/`, `commands/`, `skills/`, `hooks/`, `scripts/`, `.mcp.json` exist
4. **Directory readiness** — `scripts/check-directory-readiness.js source`
5. **`.mcp.json` configuration** — servers are declared
6. **Hook command quoting** — `${CLAUDE_PLUGIN_ROOT}` is properly quoted in hooks, timeline command, and chronology skill
7. **Skill frontmatter** — every `bettercallclaude/skills/*/SKILL.md` has YAML frontmatter
8. **MCP tool routing** — connector agents inherit tools, web research stays static-only, and command/skill names have parity (`scripts/check-tool-names.js` and `.test.js`)
9. **Privacy tests** — `bettercallclaude/scripts/privacy-check.test.js`
10. **Packaging / ZIP audit** — `bash scripts/package-plugin.sh`

---

## Security Considerations

### Anwaltsgeheimnis (Attorney-Client Privilege)

The project implements privacy protection per **Art. 321 StGB** (Swiss Criminal Code):

1. **PreToolUse Hook** (`bettercallclaude/hooks/hooks.json`):
   - Runs `privacy-check.js` before Write/Edit/Bash operations
   - Scans for privilege indicators in DE/FR/IT

2. **Privacy Modes** (`privacy_mode` userConfig, `/bettercallclaude:privacy`; the config file only raises to `strict`):
   | Mode | Behavior |
   |------|----------|
   | `strict` | Any privilege marker is denied before remote use, with or without a client reference |
   | `balanced` | Document markings prompt; legal terms (`Berufsgeheimnis`, `Art. 321 StGB`) and bare "confidential" prompt only with a client/case reference |
   | `cloud` | Only document markings prompt |
   | `off` | No check; host plugin setting only (Claude Code CLI `/config`; Cowork has no option UI) |

3. **Optional Local Processing**:
   - `ollama` MCP server can be built from `mcp-servers-src/ollama` and registered manually
   - No external API calls for privileged content classification when running locally
   - Anthropic processing remains unchanged; prompts and responses still pass through Anthropic

### MCP Server Security

- HTTP servers use HTTPS (TLS) only
- Rate limiting: 60 req/min per IP
- No API keys required for HTTP servers
- Standard plugin ships no compiled bundles

---

## Deployment Process

### Plugin Distribution

1. **Development** - Edit agents, commands, skills, hooks, `.mcp.json`
2. **Build optional Ollama** - Run `npm run build:ollama` only if the optional classifier changed
3. **Package** - Run `npm run package` to create `dist/bettercallclaude-<version>.zip`
4. **Release** - GitHub Actions creates release with plugin zip

### Marketplace Installation

**Cowork Desktop**:
1. Customize > Browse plugins > Personal > +
2. Add marketplace from GitHub: `fedec65/bettercallclaude`
3. Install BetterCallClaude card

**Claude Code CLI**:
```bash
claude plugin marketplace add fedec65/bettercallclaude
claude plugin install bettercallclaude@bettercallclaude-marketplace
```

### MCP Server Deployment

- **HTTP/SSE servers**: Deployed to Railway at `mcp.bettercallclaude.ch` / `mcp.opencaselaw.ch`
- **Optional STDIO server** (`ollama`): Built locally from `mcp-servers-src/ollama` by the user

---

## Key Architecture Decisions

1. **HTTP-first MCP Transport**: All shipped servers use HTTP/SSE for zero-config Cowork Desktop installation
2. **Readable Plugin Bundle**: The canonical plugin contains Markdown agents/commands/skills, JSON hooks, and `.mcp.json` — no compiled MCP bundles
3. **YAML Frontmatter**: Declarative agent/command/skill definitions
4. **Dual Interface**: Granular commands + autonomous agents
5. **Privacy by Design**: PreToolUse hook always active; optional local Ollama classifier built from source

---

## Useful Resources

- **MCP SDK**: `@modelcontextprotocol/sdk` v1.32.2
- **Documentation**: See `docs/AGENT_ARCHITECTURE.md` for agent system design
- **API Reference**: See `CONNECTORS.md` for MCP server API details
- **Website**: https://bettercallclaude.ch
- **MCP Health**: https://mcp.bettercallclaude.ch/health
