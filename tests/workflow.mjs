import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const workflow = readFileSync(new URL('../.github/workflows/clawsweeper-dispatch.yml', import.meta.url), 'utf8');

export function stepScript(name) {
  const block = workflow.split(`      - name: ${name}\n`)[1]?.split('\n      - name: ')[0];
  const script = block?.split('\n        run: |\n')[1];
  assert.ok(script, `${name} script must exist`);
  return script.replace(/^ {10}/gm, '');
}
