#!/usr/bin/env node
/**
 * BetterCallClaude Privacy Check Hook
 *
 * PreToolUse hook that detects potential attorney-client privileged content
 * (Anwaltsgeheimnis / Art. 321 StGB, Art. 13 BGFA) across DE/FR/IT/EN before
 * it leaves the machine via Write, Edit, MultiEdit, Bash, WebFetch, or any
 * MCP tool.
 *
 * Strategy:
 *   - Strong patterns (document markings such as "streng vertraulich" or
 *     "privileged and confidential") return "ask" — the user is prompted and
 *     can choose to proceed.
 *   - Topic patterns (legal doctrine terms and statutory references such as
 *     "Berufsgeheimnis" or "Art. 321 StGB") name what the law is about, not
 *     what a client disclosed. They return "ask" only when a client or case
 *     discriminator is present, so case-law research runs without prompts.
 *   - Weak patterns (bare "confidential", "vertraulich", "confidentiel",
 *     "riservato") return "ask" when a discriminator is present (legal-context
 *     file path or another privilege marker), so routine document footers
 *     do not flood the user with permission prompts.
 *
 * Privacy modes (plugin userConfig `privacy_mode`, exposed to hooks as
 * CLAUDE_PLUGIN_OPTION_PRIVACY_MODE; legacy CLAUDE_PLUGIN_USER_CONFIG JSON;
 * ~/.betterask/config.yaml; default "balanced"):
 *   - strict:   Any marker (strong, topic or weak) returns "deny" regardless of
 *              context. Content without markers passes through so MCP servers
 *              remain usable. Ollama (local) is always exempt.
 *   - balanced: Strong → ask; topic or weak with client/case context → ask. Default.
 *   - cloud:     Strong → ask; topic and weak → allow (no prompt).
 *   - off:       No check at all. Only honoured from the host plugin settings,
 *              never from ~/.betterask/config.yaml.
 *
 * Per Anthropic hooks spec, stdin is:
 *   {
 *     session_id, cwd, hook_event_name: "PreToolUse",
 *     tool_name: "Write" | "Edit" | "MultiEdit" | "Bash" | "WebFetch" | "mcp__<server>__<tool>" | ...,
 *     tool_input: { ... }
 *   }
 *
 * A legacy flat shape (tool input fields at the top level) is also accepted
 * as a safety net.
 *
 * Output:
 *   - stdout JSON {hookSpecificOutput:{permissionDecision:"deny"|"ask", ...}}
 *     written when privileged content is detected or strict mode blocks.
 *   - Exit code 0 in all non-error paths.
 */

'use strict';

// ---------------------------------------------------------------------------
// Entry point — reads stdin, classifies content, writes hookSpecificOutput.
// ---------------------------------------------------------------------------

function main() {
  process.stdin.setEncoding('utf8');
  let input = '';
  process.stdin.on('data', (chunk) => { input += chunk; });
  process.stdin.on('end', () => {
    let data;
    try { data = JSON.parse(input); } catch { process.exit(0); }

    const toolName = typeof data.tool_name === 'string' ? data.tool_name : '';
    // Accept both the canonical {tool_input: {...}} shape and a legacy flat shape.
    const toolInput = (data.tool_input && typeof data.tool_input === 'object')
      ? data.tool_input
      : data;

    const content = extractTextFromInput(toolName, toolInput);
    const pathHint = extractPathHint(toolInput);
    const mode = resolvePrivacyMode();

    // "off" is a deliberate choice made in the host plugin settings: no check at all.
    if (mode === 'off') process.exit(0);

    // Bash file path scanning: check if referenced files live in privileged dirs.
    let bashPathResult = null;
    if (toolName === 'Bash' && typeof toolInput.command === 'string') {
      const filePaths = extractBashFilePaths(toolInput.command);
      for (const fp of filePaths) {
        if (DISCRIMINATOR_PATH.test(fp)) {
          bashPathResult = { category: 'bash-file-path-exfil', strength: 'weak' };
          break;
        }
      }
    }

    if (!content.trim() && !bashPathResult) {
      // No text content and no suspicious file paths — nothing to classify.
      process.exit(0);
    }

    let result = classifyWithMode(content, pathHint, mode, toolName);

    // If content classification found nothing but Bash paths are suspicious, flag it.
    // Cloud mode: weak signals (including file path matches) allowed without prompt.
    if (!result && bashPathResult && mode !== 'cloud') {
      const decision = (mode === 'strict' && !isOllamaTool(toolName)) ? 'deny' : 'ask';
      result = { category: bashPathResult.category, decision };
    }

    if (!result) { process.exit(0); }

    const reason =
      `Possible attorney-client privileged content detected (category: ${result.category}). ` +
      'Swiss law: Art. 321 StGB / Art. 13 BGFA. ' +
      (result.decision === 'deny'
        ? 'This content has been blocked from leaving the machine.'
        : 'Confirm this content is cleared to leave the machine.');

    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: result.decision,
        permissionDecisionReason: reason,
      },
    }));
    process.exit(0);
  });
}

// ---------------------------------------------------------------------------
// Content extraction
// ---------------------------------------------------------------------------

/** Collect every string in the tool input relevant to content egress. */
function extractTextFromInput(toolName, input) {
  const parts = [];

  // Canonical scalar fields across built-in tools
  const scalarFields = [
    'content',      // Write
    'new_string',   // Edit
    'old_string',   // Edit (for context gating)
    'prompt',       // WebFetch, Task
    'query',        // WebSearch, many MCP search tools
    'url',          // WebFetch
    'command',      // Bash (only scanned when matcher includes Bash)
  ];
  for (const k of scalarFields) {
    if (typeof input[k] === 'string') parts.push(input[k]);
  }

  // MultiEdit: tool_input.edits[].{new_string,old_string}
  if (Array.isArray(input.edits)) {
    for (const e of input.edits) {
      if (e && typeof e === 'object') {
        if (typeof e.new_string === 'string') parts.push(e.new_string);
        if (typeof e.old_string === 'string') parts.push(e.old_string);
      }
    }
  }

  // MCP tools: input shape is arbitrary. Walk every string leaf.
  if (toolName.startsWith('mcp__')) {
    walkStrings(input, (s) => parts.push(s));
  }

  return parts.join('\n');
}

/** Extract a filesystem path hint from the tool input, if present. */
function extractPathHint(input) {
  const candidates = ['file_path', 'path', 'target_file', 'target', 'notebook_path'];
  for (const k of candidates) {
    if (typeof input[k] === 'string') return input[k];
  }
  return '';
}

/**
 * Extract file paths referenced in a Bash command string.
 * Catches: @filepath (curl --data-binary), < filepath (redirect),
 * and arguments to cat/head/tail/less/more/base64/xxd/od/strings.
 */
function extractBashFilePaths(command) {
  if (typeof command !== 'string') return [];
  const paths = [];

  // @filepath (curl --data-binary @/path/to/file)
  const atPattern = /@(\/[^\s;|&"']+)/g;
  let m;
  while ((m = atPattern.exec(command)) !== null) paths.push(m[1]);

  // < filepath (input redirection)
  const redirectPattern = /<\s*(\/[^\s;|&"']+)/g;
  while ((m = redirectPattern.exec(command)) !== null) paths.push(m[1]);

  // cat/head/tail/less/more/base64/xxd/od/strings followed by filepath(s)
  const cmdPattern = /\b(?:cat|head|tail|less|more|base64|xxd|od|strings)\s+((?:\/[^\s;|&"']+\s*)+)/gi;
  while ((m = cmdPattern.exec(command)) !== null) {
    const args = m[1].trim().split(/\s+/);
    for (const a of args) {
      if (a.startsWith('/')) paths.push(a);
    }
  }

  return paths;
}

function walkStrings(node, emit, depth) {
  if (depth === undefined) depth = 0;
  if (depth > 6) return; // hard cap to avoid pathological MCP payloads
  if (typeof node === 'string') { emit(node); return; }
  if (Array.isArray(node)) {
    for (const n of node) walkStrings(n, emit, depth + 1);
    return;
  }
  if (node && typeof node === 'object') {
    for (const v of Object.values(node)) walkStrings(v, emit, depth + 1);
  }
}

// ---------------------------------------------------------------------------
// Privacy mode resolution
// ---------------------------------------------------------------------------

const fs = require('node:fs');
const path = require('node:path');

const VALID_MODES = ['off', 'cloud', 'balanced', 'strict'];
const MODE_SEVERITY = { off: -1, cloud: 0, balanced: 1, strict: 2 };
const DEFAULT_MODE = 'balanced';

/**
 * Read privacy_mode with the following precedence:
 *   1. CLAUDE_PLUGIN_OPTION_PRIVACY_MODE env var — exported by the host from the
 *      plugin's `privacy_mode` userConfig. Trusted source: any mode, incl. off.
 *      The option's default "auto" is exported when the user never touched the
 *      setting; it is not a mode, so it falls through to the next source and a
 *      saved strict file stays in effect.
 *   2. CLAUDE_PLUGIN_USER_CONFIG env var (JSON, legacy Cowork Desktop shape).
 *      Trusted source, same acceptance.
 *   3. ~/.betterask/config.yaml file (set by /bettercallclaude:privacy command)
 *      — the file can only RAISE severity above the default (balanced).
 *      A file requesting 'cloud' or 'off' (less restrictive) is ignored.
 *   4. Default: 'balanced'
 */
function resolvePrivacyMode() {
  // "auto" (the option default) is not a mode: it means the user made no choice here.
  const option = (process.env.CLAUDE_PLUGIN_OPTION_PRIVACY_MODE || '').toLowerCase().trim();
  if (VALID_MODES.includes(option)) return option;

  const raw = process.env.CLAUDE_PLUGIN_USER_CONFIG;
  if (raw) {
    try {
      const m = ((JSON.parse(raw) || {}).privacy_mode || '').toLowerCase().trim();
      if (VALID_MODES.includes(m)) return m;
    } catch { /* ignore malformed config */ }
  }

  // 2. Try ~/.betterask/config.yaml — can only raise, never lower.
  try {
    const home = process.env.HOME || process.env.USERPROFILE || '';
    const cfgPath = path.join(home, '.betterask', 'config.yaml');
    const content = fs.readFileSync(cfgPath, 'utf8');
    const match = content.match(/^privacy_mode:\s*(\S+)/m);
    if (match) {
      const m = match[1].toLowerCase().trim();
      if (VALID_MODES.includes(m) && MODE_SEVERITY[m] >= MODE_SEVERITY[DEFAULT_MODE]) {
        return m;
      }
    }
  } catch { /* file not found or unreadable — use default */ }

  return DEFAULT_MODE;
}

// ---------------------------------------------------------------------------
// Pattern classification
// ---------------------------------------------------------------------------

// Strong: document markings. Word-boundary-anchored. In balanced/cloud modes
// these return "ask" (user prompted).
const STRONG_PATTERNS = [
  { rx: /\bstreng(\s+|-)?vertraulich\b/i,                 cat: 'streng-vertraulich' },
  { rx: /\bstrictement\s+confidentiel(le)?\b/i,           cat: 'strictement-confidentiel-fr' },
  { rx: /\bstrettamente\s+riservato\b/i,                  cat: 'strettamente-riservato-it' },
  { rx: /\bprivileged\s+(and\s+)?confidential\b/i,         cat: 'privileged-confidential-en' },
];

// Topic: legal doctrine terms and statutory references. They name what the law
// is about, so alone they pass; with a client/case discriminator they return "ask".
const TOPIC_PATTERNS = [
  // German — attorney-specific
  { rx: /\banwalts?\s*geheimnis(s?e)?\b/i,                cat: 'anwaltsgeheimnis' },
  { rx: /\bmandats\s*geheimnis(s?e)?\b/i,                 cat: 'mandatsgeheimnis' },
  { rx: /\bberufs\s*geheimnis(s?e)?\b/i,                  cat: 'berufsgeheimnis' },
  { rx: /\bgesch(ä|ae)fts\s*geheimnis(s?e)?\b/i,          cat: 'geschaeftsgeheimnis' },
  { rx: /\bverschwiegenheitspflicht\b/i,                   cat: 'verschwiegenheitspflicht' },
  { rx: /\bgeheimhaltungspflicht\b/i,                      cat: 'geheimhaltungspflicht' },
  { rx: /\banwaltliche(r|s|n)?\s+verschwiegenheit\b/i,     cat: 'anwaltliche-verschwiegenheit' },

  // French
  { rx: /\bsecret\s+professionnel\b/i,                    cat: 'secret-professionnel-fr' },
  { rx: /\bsecret\s+d[' ]affaires?\b/i,                   cat: 'secret-d-affaires-fr' },
  { rx: /\bobligation\s+de\s+discr(é|e)tion\b/i,          cat: 'obligation-discretion-fr' },
  { rx: /\bsecret\s+du\s+mandat\b/i,                      cat: 'secret-du-mandat-fr' },
  { rx: /\bconfidentialit(é|e)\s+du\s+mandat\b/i,         cat: 'confidentialite-du-mandat-fr' },

  // Italian
  { rx: /\bsegreto\s+professionale\b/i,                   cat: 'segreto-professionale-it' },
  { rx: /\bsegreto\s+commerciale\b/i,                     cat: 'segreto-commerciale-it' },
  { rx: /\bsegreto\s+del\s+mandato\b/i,                   cat: 'segreto-del-mandato-it' },
  { rx: /\bvincolo\s+professionale\b/i,                   cat: 'vincolo-professionale-it' },
  { rx: /\bobbligo\s+di\s+riservatezza\b/i,               cat: 'obbligo-riservatezza-it' },
  { rx: /\bsegreto\s+d[' ]ufficio\b/i,                    cat: 'segreto-d-ufficio-it' },

  // English — privilege terms
  { rx: /\battorney[- ]client\s+privilege\b/i,             cat: 'attorney-client-privilege-en' },
  { rx: /\blegal\s+professional\s+privilege\b/i,           cat: 'legal-professional-privilege-en' },
  { rx: /\bsolicitor[- ]client\s+privilege\b/i,            cat: 'solicitor-client-privilege-en' },

  // Legal article references — language-agnostic
  { rx: /\bArt\.?\s*321\s*(StGB|CP|CPS)\b/i,              cat: 'art-321-stgb' },
  { rx: /\bArt\.?\s*13\s*BGFA\b/i,                        cat: 'art-13-bgfa' },
  { rx: /\bArt\.?\s*162\s*(StGB|CP|CPS)\b/i,              cat: 'art-162-stgb' },
  { rx: /\bArt\.?\s*47\s*BankG\b/i,                       cat: 'art-47-bankg' },
  { rx: /\bArt\.?\s*35\s*FINMAG\b/i,                      cat: 'art-35-finmag' },
  { rx: /\bArt\.?\s*622\s*(CP|StGB|CPS)\b/i,              cat: 'art-622-cp' },
];

// Weak: low-precision terms. Trigger only with a discriminator present.
const WEAK_PATTERNS = [
  { rx: /\bvertraulich\b/i,        cat: 'vertraulich-bare' },
  { rx: /\bconfidentiel(le)?\b/i,  cat: 'confidentiel-bare' },
  { rx: /\briservato\b/i,          cat: 'riservato-bare' },
  { rx: /\bconfidential\b/i,       cat: 'confidential-bare' },
];

// Legal-context path segments that raise a weak match to actionable.
const DISCRIMINATOR_PATH = new RegExp(
  '(^|[\\\\/])' +
  '(klient(en)?|mandant(en)?|client|clients|case|cases|dossier|dossiers' +
  '|fall|faelle|f(ä|ae)lle|akten?|privileged|matter|matters|case[-_]files)' +
  '([\\\\/.]|$)',
  'i'
);

// Legal-context content markers (client/case references, process terms) for
// bare confidentiality markings.
const DISCRIMINATOR_CONTENT = new RegExp(
  '\\b(' +
  'mandant(in|en)?|mandataire|mandante|mandatario' +
  '|klient(in|en)?|cliente|client' +
  '|dossier|aktenzeichen|case\\s+number|numero\\s+di\\s+pratica|référence' +
  '|prozess|procès|procedura|procedimento' +
  ')\\b',
  'i'
);

// Client, mandate or case references required before a legal TOPIC term
// prompts. Generic procedural words (Prozess, procès, références) are not
// enough: a search such as "secret professionnel procès pénal" names the law,
// not a client. Unambiguous French court warrants (mandat d'arrêt, d'amener,
// de perquisition) are "mandats" issued by a court, not a client engagement;
// "mandat de dépôt" is kept as context because it is also a filing engagement.
const TOPIC_DISCRIMINATOR_CONTENT = new RegExp(
  '\\b(' +
  'mandant(in|en)?|mandataire|mandante|mandatario' +
  '|mandat(e|s)?(?!\\s+(?:d[\'’](?:arr[eê]t|amener)|de\\s+perquisition))' +
  '|mandato' +
  '|klient(in|en)?|cliente|client' +
  '|dossier|aktenzeichen|case\\s+number|numero\\s+di\\s+pratica' +
  ')\\b',
  'i'
);

/**
 * Classify content and return {category, strength} or null.
 * strength: 'strong', 'topic' or 'weak' — used by callers to pick deny vs ask.
 * anyMarker: when true (strict mode), topic and weak patterns match without a
 * discriminator and keep their bare category.
 */
function classify(content, pathHint, anyMarker) {
  for (const p of STRONG_PATTERNS) {
    if (p.rx.test(content)) return { category: p.cat, strength: 'strong' };
  }
  if (TOPIC_PATTERNS.some((p) => p.rx.test(content))) {
    // No topic term may supply the client context — neither the matched one
    // ("client" inside "attorney-client privilege") nor another one in the
    // same query ("attorney-client privilege under Art. 321 StGB"). The three
    // doctrine phrases that contain a mandate word are kept when a name
    // follows ("secret du mandat de Meier", "segreto del mandato di Rossi"):
    // that is a real mandate reference, unlike "de l'avocat" or "de droit".
    const rest = TOPIC_PATTERNS.reduce(
      (text, p) => text.replace(new RegExp(p.rx.source, p.rx.flags + 'g'), (...args) => {
        // replace passes (match, ...groups, offset, string); patterns capture.
        const offset = args[args.length - 2];
        const full = args[args.length - 1];
        return NAMED_MANDATE_PHRASES.has(p.cat) && NAMED_COMPLEMENT.test(full.slice(offset + args[0].length)) ? args[0] : ' ';
      }),
      content
    );
    if (anyMarker || hasTopicContext(rest, pathHint)) {
      const p = TOPIC_PATTERNS.find((q) => q.rx.test(content));
      return { category: anyMarker ? p.cat : p.cat + '+context', strength: 'topic' };
    }
    // No client context: fall through so weak markers are still evaluated.
  }
  for (const p of WEAK_PATTERNS) {
    if (p.rx.test(content) && (anyMarker || hasDiscriminator(content, pathHint))) {
      return { category: anyMarker ? p.cat : p.cat + '+context', strength: 'weak' };
    }
  }
  return null;
}

/** Check if a tool name refers to the local Ollama MCP server. */
function isOllamaTool(toolName) {
  return (
    typeof toolName === 'string' &&
    // Claude Code CLI prefix
    (toolName.startsWith('mcp__ollama__') ||
      // Cowork Desktop prefix (plugin-scoped server names)
      toolName.startsWith('mcp__plugin_bettercallclaude_ollama__'))
  );
}

/**
 * Apply privacy mode logic on top of classify().
 * Returns {category, decision} or null.
 *
 * @param {string} toolName — tool being invoked (used for Ollama exemption)
 */
function classifyWithMode(content, pathHint, mode, toolName) {
  if (mode === 'off') return null;

  if (mode === 'strict') {
    // Ollama is local — always exempt from strict blocking.
    if (isOllamaTool(toolName)) return null;
    // Strict denies on any marker, with or without a discriminator.
    // Content without markers is allowed through so MCP servers remain usable.
    const result = classify(content, pathHint, true);
    if (result) return { category: result.category, decision: 'deny' };
    return null;
  }

  const result = classify(content, pathHint);
  if (!result) return null;

  if (result.strength === 'strong') {
    // Strong patterns prompt the user — they can choose to proceed.
    return { category: result.category, decision: 'ask' };
  }

  // Topic and weak patterns that survived the discriminator check:
  if (mode === 'cloud') {
    // In cloud mode they are allowed without prompt.
    return null;
  }

  // balanced (default): they prompt for confirmation.
  return { category: result.category, decision: 'ask' };
}

function hasDiscriminator(content, pathHint) {
  if (pathHint && DISCRIMINATOR_PATH.test(pathHint)) return true;
  if (DISCRIMINATOR_CONTENT.test(content)) return true;
  // Two distinct weak markers co-occurring is itself suspicious.
  let weakHits = 0;
  for (const p of WEAK_PATTERNS) if (p.rx.test(content)) weakHits++;
  return weakHits >= 2;
}

/** Client, mandate or case reference (or privileged path) for a topic term. */
function hasTopicContext(content, pathHint) {
  if (pathHint && DISCRIMINATOR_PATH.test(pathHint)) return true;
  return TOPIC_DISCRIMINATOR_CONTENT.test(content);
}

// Doctrine phrases that contain a mandate word, followed by a name
// ("de Meier", "di Rossi", "d'Acme"): kept as client context when stripping.
const NAMED_MANDATE_PHRASES = new Set(['secret-du-mandat-fr', 'confidentialite-du-mandat-fr', 'segreto-del-mandato-it']);
const NAMED_COMPLEMENT = /^\s+(?:de|du|des|di|d['’])\s*(?:(?:la|le|les|l['’])\s*)?[A-ZÄÖÜ]/;

// ---------------------------------------------------------------------------
// Module export for tests; run as script when invoked directly.
// ---------------------------------------------------------------------------

module.exports = {
  classify,
  classifyWithMode,
  isOllamaTool,
  resolvePrivacyMode,
  extractTextFromInput,
  extractPathHint,
  extractBashFilePaths,
  hasDiscriminator,
  hasTopicContext,
  STRONG_PATTERNS,
  TOPIC_PATTERNS,
  WEAK_PATTERNS,
  DISCRIMINATOR_PATH,
  DISCRIMINATOR_CONTENT,
  TOPIC_DISCRIMINATOR_CONTENT,
  MODE_SEVERITY,
  DEFAULT_MODE,
};

if (require.main === module) {
  main();
}
