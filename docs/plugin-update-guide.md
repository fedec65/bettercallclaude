# Cowork Plugin Updates: Missing Update Button or Stale Version

**Last verified:** December 18, 2026
**Applies to:** BetterCallClaude installed in Claude Cowork from a GitHub-synced marketplace
**Platforms:** macOS and Windows

## Summary

Some Cowork users cannot update BetterCallClaude because the **Update** button is missing or disabled, or because Cowork continues to show an old version after a new release.

This is a Cowork plugin-marketplace issue, not a missing BetterCallClaude release. At the last verification, both release manifests correctly declared version **5.0.2**:

- `.claude-plugin/marketplace.json`
- `bettercallclaude/.claude-plugin/plugin.json`

Publishing another version bump alone does not repair an affected Cowork installation.

## Why It Happens

Two related problems affect GitHub-synced marketplaces:

1. **Personal-marketplace update controls can be unavailable.** After Cowork's plugin UI restructuring, Pro users may no longer have a working update action under **Customize → Personal**. The documented marketplace **Update/Re-sync** control for organization-managed plugins is under **Organization settings → Plugins & skills → Marketplaces**, which is available to Team and Enterprise owners.
2. **Cowork's cached repository can remain stale.** Cowork keeps its own Git clone of the marketplace. In affected installations, checking for updates refreshes metadata or fetches remote refs without advancing the local checkout. Cowork then compares the installed plugin with an old manifest and does not detect the new release.

The repository checkout on a developer's computer and Cowork's marketplace cache are separate. Updating one does not update the other.

Upstream reports:

- [anthropics/claude-code#41885](https://github.com/anthropics/claude-code/issues/41885) — marketplace sync fetches but does not pull, leaving the local branch behind.
- [anthropics/claude-code#41699](https://github.com/anthropics/claude-code/issues/41699) — Cowork's clone stays at its original commit and the Update button remains disabled.
- [anthropics/claude-code#38185](https://github.com/anthropics/claude-code/issues/38185) — the Personal tab fails to load, blocking access to update controls.
- [anthropics/claude-code#54790](https://github.com/anthropics/claude-code/issues/54790) — Cowork keeps serving a stale listing and offers only Uninstall.

Some reports were automatically closed for inactivity; that does not establish that the underlying behavior was fixed. Anthropic's current [organization plugin documentation](https://support.claude.com/en/articles/13837433-manage-plugins-for-your-organization) describes the separate organization update flow.

## Workaround for Personal and Pro Users

First, preserve any local plugin settings or customizations. Removing a marketplace can remove or uninstall its plugins.

### Option A: Remove and re-add the marketplace

This normally forces Cowork to create a fresh clone:

1. Open **Cowork → Customize → Browse plugins → Personal**.
2. Remove the BetterCallClaude marketplace.
3. Choose **+ → Add marketplace from GitHub**.
4. Enter `fedec65/bettercallclaude` and sync it.
5. Install BetterCallClaude again.
6. Restart Claude Desktop or start a new Cowork session.

Some Cowork versions retain stale state even after re-adding a marketplace. If the version is still old, use Option B.

### Option B: Upload the release ZIP

1. Download `bettercallclaude-<version>.zip` from the [latest BetterCallClaude release](https://github.com/fedec65/bettercallclaude/releases/latest).
2. In Cowork's plugin management UI, choose **Upload plugin** and select the ZIP.
3. Restart Claude Desktop or start a new Cowork session.

A manually uploaded plugin is not necessarily linked to the original GitHub marketplace for future updates. Keep the release source and version noted for the next upgrade.

## Workaround for Team and Enterprise Organizations

An organization owner should:

1. Open **Organization settings → Plugins & skills → Marketplaces**.
2. Select the connected BetterCallClaude marketplace.
3. Choose **Update** or **Re-sync**.
4. Confirm that the marketplace reports the expected version.
5. Have members start a new session or refresh their plugins.

If automatic sync is enabled but no update arrives, check the repository webhook and the Claude GitHub App permissions described in Anthropic's organization documentation.

## Advanced Workaround: Pull Cowork's Cached Clone

This option is for users comfortable with Git. Close Claude Desktop first, and do not delete the cache directory.

### macOS

The cache is normally below:

```text
~/Library/Application Support/Claude/local-agent-mode-sessions/<session>/<sub-session>/cowork_plugins/marketplaces/bettercallclaude-marketplace/
```

From that directory, run:

```bash
git pull --ff-only origin main
```

### Windows

The cache is normally below:

```text
%APPDATA%\Claude\local-agent-mode-sessions\<session>\<sub-session>\cowork_plugins\marketplaces\bettercallclaude-marketplace\
```

From that directory, run:

```powershell
git pull --ff-only origin main
```

Restart Claude Desktop after pulling. If the directory is not a Git repository or its remote does not point to `fedec65/bettercallclaude`, stop and use the remove/re-add or ZIP workaround instead.

## Verify the Result

Run:

```text
/bettercallclaude:version
```

Compare the displayed version with the [latest release](https://github.com/fedec65/bettercallclaude/releases/latest). Also confirm that recently added commands or skills appear in a new Cowork session.
