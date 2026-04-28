#!/usr/bin/env node
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const cli = path.join(repoRoot, 'src', 'cli.ts');

// Run via the local tsx binary. shell:true on Windows so .cmd shims work.
const result = spawnSync('npx', ['tsx', cli, ...process.argv.slice(2)], {
  cwd: repoRoot,
  stdio: 'inherit',
  shell: true,
});
process.exit(result.status ?? 1);
