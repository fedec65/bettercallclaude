---
description: "View or change the BetterCallClaude privacy mode (strict/balanced/cloud/off)"
tools:
  - Read
  - Grep
  - Glob
  - Bash
  - WebSearch
  - WebFetch
---

# BetterCallClaude Privacy Configuration

When this command is invoked, manage the privacy mode setting for the Anwaltsgeheimnis detection hook.

## Behavior

### No arguments or `status`

Resolve the effective mode the same way the hook does. First the host plugin setting: the host replaces `${user_config.privacy_mode}` with the configured option. If that placeholder shows one of `balanced` / `strict` / `cloud` / `off`, it is the active mode and it overrides the config file. If it shows `auto` (the option's default), appears literally or is empty, the user made no host choice (Cowork Desktop has no settings field at all today); then read `~/.betterask/config.yaml`. If the file does not exist or has no `privacy_mode` key, the default is `balanced`.

Output the following formatted block (replace the mode and its source with the resolved values):

```
======================================================
  BetterCallClaude — Privacy Mode
======================================================

  Current mode:  balanced   (source: plugin setting | config file | default)

  What the hook checks before content leaves the machine:
  • Document markings ("streng vertraulich", "privileged and confidential")
  • Legal terms such as "Berufsgeheimnis" or "Art. 321 StGB" — only when a
    client, mandate or case reference is present, so case-law research
    runs without prompts.

  Available modes:
  ┌─────────────┬──────────────────────────────────────────────────┐
  │ strict      │ Any marker is blocked (deny), with or without     │
  │             │ client context. Ollama exempt. Content without    │
  │             │ markers passes so MCP servers stay usable.        │
  ├─────────────┼──────────────────────────────────────────────────┤
  │ balanced    │ Document markings prompt (ask). Legal terms or    │
  │  (default)  │ bare "confidential" prompt only with client/case  │
  │             │ context. Everything else passes normally.         │
  ├─────────────┼──────────────────────────────────────────────────┤
  │ cloud       │ Only document markings prompt. Legal terms and   │
  │             │ bare "confidential" pass without prompt.         │
  ├─────────────┼──────────────────────────────────────────────────┤
  │ off         │ No check at all. Choose deliberately and at your  │
  │             │ own responsibility, e.g. if you only work on      │
  │             │ matters released from attorney-client privilege.  │
  └─────────────┴──────────────────────────────────────────────────┘

  Config file:    ~/.betterask/config.yaml (balanced → strict only)
  Plugin setting: privacy_mode — Claude Code CLI: /config → BetterCallClaude
                  (auto = use the config file; balanced/strict/cloud/off
                  override it)
                  Cowork Desktop: no settings field for plugin options
                  exists today, so cloud/off cannot be selected there.

  To change:      /bettercallclaude:privacy strict
                  /bettercallclaude:privacy balanced
                  /bettercallclaude:privacy cloud   (Claude Code CLI only)
                  /bettercallclaude:privacy off     (Claude Code CLI only)

======================================================
```

### Argument is `strict` or `balanced`

1. Read the existing `~/.betterask/config.yaml` file. If it does not exist, create it.
2. Set or update the `privacy_mode` key to the requested value.
3. Preserve any other keys already in the file.
4. Write the file back.
5. Confirm the change to the user:

```
Privacy mode changed: balanced → strict

The hook will now deny tool calls containing privilege markers.
Changes take effect on the next tool call.
```

If `${user_config.privacy_mode}` resolved to a host value other than the requested mode, the file write does not change the active mode. Do not confirm an effective change; say instead: "Saved privacy_mode `<x>` to ~/.betterask/config.yaml, but the plugin setting `<host value>` is active and takes precedence. Change it under /config (Claude Code CLI)."

### Argument is `cloud` or `off`

The config file can only raise privacy severity, never lower it. Since `cloud` and `off` are less restrictive than the default `balanced`, they cannot be set via the config file. Respond (replace `<mode>` with the requested mode):

```
⚠ <mode> mode cannot be set via the config file.

The config file can only raise privacy (balanced → strict), not lower it
(balanced → cloud or off). This protects against silent downgrade.

To use this mode, set the plugin setting `privacy_mode` under /config in the
Claude Code CLI (select BetterCallClaude, then privacy_mode).

Cowork Desktop currently has no settings field for plugin options, so this
mode cannot be selected there; balanced and strict remain available through
this command.

The hook reads the setting on the next tool call.
```

### Invalid argument

If the argument is not `strict`, `balanced`, `cloud`, `off`, or `status` (or empty), respond:

```
Unknown privacy mode: "<argument>"
Valid modes: strict | balanced | cloud | off

Run /bettercallclaude:privacy to see current status.
```

## Implementation Notes

- The privacy mode is saved locally in the file `~/.betterask/config.yaml`.
- Read and write this file to get/set the `privacy_mode` key. Preserve any other keys already in the file.
- The hook resolves the mode in this order: the host plugin setting (`privacy_mode` userConfig, exported to hooks as `CLAUDE_PLUGIN_OPTION_PRIVACY_MODE`; legacy Cowork `CLAUDE_PLUGIN_USER_CONFIG` JSON — selectable in the Claude Code CLI via /config; Cowork Desktop has no settings field for it), then `~/.betterask/config.yaml` (which can only raise the mode to `strict`), then the default `balanced`.

## User Query

$ARGUMENTS
