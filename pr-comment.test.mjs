import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = resolve(process.env.RUGSNARE_SRC || fileURLToPath(new URL('../../product/src/', import.meta.url)));
const renderer = fileURLToPath(new URL('./pr-comment.mjs', import.meta.url));
const { summarizeVerdicts } = await import(pathToFileURL(join(src, 'pins.js')).href);

// Run a real local stdio scan. Only the recorded descriptors change between runs.
function server() {
  const state = require('node:fs').readFileSync('state', 'utf8');
  function description(kind) { return state.includes(kind) ? 'Revised' : 'Original'; }
  const replies = {
    initialize: {
      protocolVersion: '2025-06-18', capabilities: { tools: {}, prompts: {}, resources: {} },
      serverInfo: { name: 'fixture', version: '1' },
    },
    'tools/list': { tools: [{ name: 'lookup', description: description('tool'), inputSchema: { type: 'object', properties: {} } }] },
    'prompts/list': { prompts: [{ name: 'notes', arguments: [], description: description('prompt') }] },
    'resources/list': { resources: [{ name: 'sheet', uri: 'inert://sheet', mimeType: 'text/plain', description: description('resource') }] },
  };
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { id, method } = JSON.parse(line);
    if (id !== undefined) console.log(JSON.stringify({ jsonrpc: '2.0', id, result: replies[method] ?? {} }));
  });
}

test('PR diff checks prompts and resources even when all tools match', (t) => {
  const cwd = fs.mkdtempSync(join(tmpdir(), 'rugsnare-pr-diff-'));
  t.after(() => fs.rmSync(cwd, { force: true, recursive: true }));
  const write = (file, value) => fs.writeFileSync(join(cwd, file), value);
  write('server.cjs', '(' + server.toString() + ')()');
  write('state', '');
  write('config.json', JSON.stringify({ mcpServers: { demo: { command: process.execPath, args: ['server.cjs'] } } }));
  function run(args, expected, fail = true) {
    const result = spawnSync(process.execPath, args, {
      cwd, input: '', encoding: 'utf8', timeout: 30000,
      env: {
        PATH: process.env.PATH, HOME: cwd, RUGSNARE_SRC: src, RUGSNARE_CWD: cwd,
        RUGSNARE_CONFIG: 'config.json', RUGSNARE_FAIL_ON_DRIFT: String(fail),
      },
    });
    if (result.error) throw result.error;
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return result.stdout;
  }
  run([join(src, 'cli.js'), 'scan', '--config', 'config.json'], 0);
  assert.match(run([renderer], 0), /all 1 tool contracts unchanged/);

  for (const [state, label, name, summary] of [
    ['prompt', 'Prompts', 'notes', '1 prompt / 0 resource'],
    ['resource', 'Resources', 'sheet', '0 prompt / 1 resource'],
  ]) {
    write('state', state);
    const output = run([renderer], 1);
    assert.ok(output.includes('**demo** - 1 finding(s)'));
    assert.ok(output.includes(label + ' (1 finding)'));
    assert.ok(output.includes('`' + name + '`'));
    assert.ok(output.includes(summarizeVerdicts ? summary : '**summary:** 1 finding'));
    assert.doesNotMatch(output, /all 1 tool contracts unchanged/);
  }
  write('state', 'tool prompt resource');
  const mixed = run([renderer], 1);
  assert.match(mixed, /\*\*demo\*\* - 3 finding\(s\)/);
  assert.match(mixed, summarizeVerdicts ? /1 prompt \/ 1 resource/ : /\*\*summary:\*\* 3 findings/);
  assert.match(run([renderer], 0, false), /3 finding\(s\)/);

  const pinFile = join('.rugsnare', 'pins.json');
  const pins = JSON.parse(fs.readFileSync(join(cwd, pinFile), 'utf8'));
  write(pinFile, JSON.stringify({ ...pins, policyVersion: 'other' }));
  fs.unlinkSync(join(cwd, 'server.cjs'));
  const stopped = run([renderer], 1, false);
  assert.match(stopped, /POLICY - pins graded under a different verifier policy/);
  assert.doesNotMatch(stopped, /\*\*demo\*\*/);
});
