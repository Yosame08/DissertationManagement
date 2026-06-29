import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const targetDirs = ['backend/src', 'backend/test', 'frontend/src', 'scripts'];
const lintTargets = [];
const checkedFiles = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }
    if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      lintTargets.push(fullPath);
      checkedFiles.push(fullPath);
    }
    if (entry.isFile() && (entry.name.endsWith('.vue') || entry.name.endsWith('.css'))) {
      checkedFiles.push(fullPath);
    }
  }
}

for (const directory of targetDirs) {
  walk(path.join(root, directory));
}

for (const file of checkedFiles) {
  const content = readFileSync(file, 'utf8');
  const relativePath = path.relative(root, file);

  if (/\t/.test(content)) {
    console.error(`${relativePath}: tabs are not allowed.`);
    process.exit(1);
  }

  const lines = content.split(/\r?\n/);
  const trailingWhitespaceLine = lines.findIndex((line) => /\s+$/.test(line)) + 1;
  if (trailingWhitespaceLine > 0) {
    console.error(`${relativePath}:${trailingWhitespaceLine}: trailing whitespace.`);
    process.exit(1);
  }
}

for (const file of lintTargets) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log(`Lint passed for ${checkedFiles.length} files.`);
