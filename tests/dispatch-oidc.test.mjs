import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { stepScript } from './workflow.mjs';

const script = stepScript('Dispatch ClawSweeper event');
const endpoint = 'https://intake.example.test/github/target-dispatch';
const tokenEndpoint = 'https://oidc.example.test/token';

function dispatch(event, { httpStatus = '202', transportExit = '0', tokenResponse = '{"value":"synthetic-oidc"}', tokenExit = '0', credentials = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'dispatch-oidc-'));
  try {
    const log = join(root, 'requests.jsonl');
    writeFileSync(log, '');
    const curl = join(root, 'curl');
    // Shadow curl completely: these workflow scripts must never reach the network.
    writeFileSync(curl, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.REQUEST_LOG, JSON.stringify(args) + '\\n');
if (args.includes('--get')) {
  process.stdout.write(process.env.TOKEN_RESPONSE);
  process.exit(Number(process.env.TOKEN_EXIT));
}
fs.writeFileSync(args[args.indexOf('--output') + 1], '{"queued":true}');
process.stdout.write(process.env.HTTP_STATUS);
process.exit(Number(process.env.TRANSPORT_EXIT));
`, { mode: 0o755 });
    const eventPath = join(root, 'event.json');
    const kind = event === 'pull_request_target' ? 'pull_request' : 'issue';
    writeFileSync(eventPath, JSON.stringify({
      [kind]: {
        title: 'Synthetic change', body: null, locked: false,
        labels: [{ name: 'P1' }, { name: 'Docs' }, { name: 'docs' }],
        head: { sha: 'a'.repeat(40) }, base: { sha: 'b'.repeat(40) },
        updated_at: '2026-10-19T00:00:00Z', draft: false,
      },
    }));
    const result = spawnSync('bash', ['-e', '-c', script], {
      encoding: 'utf8', timeout: 10000,
      env: {
        PATH: `${root}:${process.env.PATH}`,
        REQUEST_LOG: log, HTTP_STATUS: httpStatus, TRANSPORT_EXIT: transportExit,
        TOKEN_RESPONSE: tokenResponse, TOKEN_EXIT: tokenExit,
        ...(credentials ? {
          ACTIONS_ID_TOKEN_REQUEST_URL: tokenEndpoint,
          ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'synthetic-request-token',
        } : {}),
        TARGET_REPO: 'example/project', TARGET_BRANCH: 'main',
        ITEM_NUMBER: '42', ITEM_KIND: kind, COMMENT_ID: event === 'issue_comment' ? '100' : '',
        SOURCE_EVENT: event, SOURCE_ACTION: 'edited',
        SUPERSEDES_IN_PROGRESS: 'true', TARGET_DISPATCH_URL: endpoint,
        GITHUB_EVENT_PATH: eventPath, RUNNER_TEMP: root,
      },
    });
    assert.ifError(result.error);
    const requests = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    return { ...result, requests };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const name of ['issue_comment', 'issues', 'pull_request_target']) {
  test(`${name} authenticates and queues the source identity without App credentials`, () => {
    const result = dispatch(name);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Queued ClawSweeper intake directly/);
    assert.equal(result.requests.length, 2);
    const [tokenRequest, intakeRequest] = result.requests;
    assert.equal(tokenRequest.at(-1), tokenEndpoint);
    assert.ok(tokenRequest.includes(`audience=${endpoint}`));
    assert.ok(tokenRequest.includes('Authorization: bearer synthetic-request-token'));
    assert.equal(intakeRequest.at(-1), endpoint);
    assert.ok(intakeRequest.includes('authorization: Bearer synthetic-oidc'));
    const payload = JSON.parse(intakeRequest[intakeRequest.indexOf('--data') + 1]);
    assert.equal(payload.target_repo, 'example/project');
    assert.equal(payload.item_number, 42);
    assert.equal(payload.source_action, 'edited');
    if (name === 'issue_comment') {
      assert.deepEqual(payload, {
        target_repo: 'example/project', item_number: 42, comment_id: 100,
        source_event: 'issue_comment', source_action: 'edited',
      });
    } else {
      assert.equal(payload.source_event, name);
      assert.equal(payload.target_branch, 'main');
      assert.equal(payload.item_kind, name === 'issues' ? 'issue' : 'pull_request');
      assert.equal(payload.supersedes_in_progress, true);
      assert.equal(payload.queue_claim.source_updated_at, '2026-10-19T00:00:00Z');
      // Pin the pre-refactor wire values, including label normalization and exclusion.
      assert.equal(payload.queue_claim.source_content_revision, '053e10a6899929846fa74a7f179b01891cc2c81c7a9e91bd9db1cb85b396c406');
      if (name === 'issues') {
        assert.equal(payload.queue_claim.source_head_sha, undefined);
        assert.equal(payload.ingress_fingerprint, undefined);
        return;
      }
      assert.equal(payload.queue_claim.source_head_sha, 'a'.repeat(40));
      assert.equal(payload.queue_claim.source_base_sha, 'b'.repeat(40));
      assert.equal(payload.queue_claim.source_is_draft, false);
      assert.equal(payload.ingress_route, 'target_dispatcher');
      assert.equal(payload.ingress_fingerprint, '0b10a4aff4037e2db2765d8ff985e194ae938d6641fe63dcd50f534f3b1d9631');
    }
  });

  test(`${name} fails on transport errors`, () => {
    for (const httpStatus of ['000', '202', '403']) {
      const result = dispatch(name, { httpStatus, transportExit: '28' });
      assert.equal(result.status, 1, `transport timeout with HTTP ${httpStatus}`);
      assert.match(result.stdout, /intake unavailable/);
    }
  });
}

test('intake leaves deliberate refusals to the independent webhook', () => {
  const result = dispatch('issues', { httpStatus: '403' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /intake declined this event \(HTTP 403\)/);
  assert.doesNotMatch(result.stdout, /Queued ClawSweeper intake directly/);
});

for (const httpStatus of ['302', '408', '429', '500', '503']) {
  test(`intake fails on HTTP ${httpStatus} so it can be rerun`, () => {
    const result = dispatch('issues', { httpStatus });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /intake unavailable/);
  });
}

for (const [scenario, options] of [
  ['missing credentials', { credentials: false }],
  ['token request failure', { tokenExit: '22' }],
  ['empty token', { tokenResponse: '{"value":""}' }],
  ['invalid token response', { tokenResponse: 'unavailable' }],
]) {
  test(`intake fails without dispatching on ${scenario}`, () => {
    const result = dispatch('issues', options);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stdout, /OIDC token unavailable/);
    assert.equal(result.requests.length, options.credentials === false ? 0 : 1);
  });
}
