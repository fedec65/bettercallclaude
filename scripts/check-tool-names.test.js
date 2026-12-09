#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const agentsDir = path.join(root, 'bettercallclaude', 'agents');
const agents = fs.readdirSync(agentsDir).filter((name) => name.endsWith('.md'));

assert(agents.length > 0, 'agent definitions are required');
for (const name of agents) {
  const content = fs.readFileSync(path.join(agentsDir, name), 'utf8');
  const frontmatter = content.match(/^---\n([\s\S]*?)\n---\n/);
  assert(frontmatter, `${name} must have YAML frontmatter`);
  assert(!/^tools:/m.test(frontmatter[1]), `${name} must inherit tools instead of allow-listing connector-specific names`);
}

const doctor = fs.readFileSync(path.join(root, 'bettercallclaude', 'commands', 'doctor.md'), 'utf8');
assert.match(doctor, /Route agent: FAIL — naming mismatch/);
assert.match(doctor, /Route agent: FAIL — tool absent/);
assert.match(doctor, /main session.*validate_citation/i);
assert.match(doctor, /tool call failed/i);

const generator = execFileSync(process.execPath, [path.join(root, 'scripts', 'generate-tool-frontmatter.js')], {
  cwd: root,
  encoding: 'utf8',
});
assert.match(generator, /0 failed/);

console.log(`OK: ${agents.length} agents inherit MCP tools; doctor distinguishes route failures; generator passes.`);
