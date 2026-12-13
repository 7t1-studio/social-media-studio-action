'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run, buildRequest, InputError } = require('../dist/index.js');

const baseEnv = {
  'INPUT_API-KEY': 'sk_live_test',
  INPUT_PLATFORM: 'linkedin',
  INPUT_TEXT: 'Version 2.0 is out.',
};

function fakeFetch(status, payload, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload)),
    };
  };
}

test('builds the body of POST /v1/posts from the inputs', () => {
  const request = buildRequest({
    ...baseEnv,
    'INPUT_POST-TYPE': 'image',
    'INPUT_SCHEDULED-AT': '2026-12-20T09:00:00+06:00',
    'INPUT_MEDIA-FILE-IDS': 'a, b ,,c',
    'INPUT_FIRST-COMMENT': 'Changelog: https://example.com',
    'INPUT_META-DATA': '{"title":"x"}',
    'INPUT_ACCOUNT-ID': 'urn:li:person:1',
    INPUT_TIKTOK: '{"privacyLevel":"SELF_ONLY"}',
  });
  assert.equal(request.url, 'https://api.so-me.studio/v1/posts');
  assert.deepEqual(request.body, {
    text: 'Version 2.0 is out.',
    socialMedia: 'LINKEDIN',
    postType: 'IMAGE',
    accountId: 'urn:li:person:1',
    scheduledAt: '2026-12-20T03:00:00.000Z',
    fileIds: ['a', 'b', 'c'],
    firstComment: 'Changelog: https://example.com',
    metaData: { title: 'x' },
    tiktok: { privacyLevel: 'SELF_ONLY' },
  });
});

test('refuses bad inputs before calling the API', () => {
  assert.throws(() => buildRequest({ ...baseEnv, 'INPUT_API-KEY': '' }), InputError);
  assert.throws(() => buildRequest({ ...baseEnv, INPUT_PLATFORM: 'REDDIT' }), /platform must be one of/);
  assert.throws(() => buildRequest({ ...baseEnv, 'INPUT_SCHEDULED-AT': '2026-12-20 09:00' }), /with a zone/);
  assert.throws(() => buildRequest({ ...baseEnv, 'INPUT_META-DATA': '[1]' }), /JSON object/);
  assert.throws(() => buildRequest({ ...baseEnv, 'INPUT_API-URL': 'http://api.example.com' }), /https/);
});

test('creates the post, masks the key and writes the outputs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sms-action-'));
  const outputFile = path.join(dir, 'output');
  fs.writeFileSync(outputFile, '');
  const calls = [];
  const lines = [];
  const { post } = await run(
    { ...baseEnv, GITHUB_OUTPUT: outputFile },
    fakeFetch(201, { id: 'post-1', postStatus: 'SCHEDULED', warnings: [{ code: 'X', message: 'Heads up' }] }, calls),
    (line) => lines.push(line),
  );
  assert.equal(post.id, 'post-1');
  assert.equal(calls[0].init.headers['X-API-Key'], 'sk_live_test');
  assert.equal(lines[0], '::add-mask::sk_live_test');
  assert.ok(lines.includes('::warning::Heads up'));
  const output = fs.readFileSync(outputFile, 'utf8');
  assert.match(output, /post-id<<ghadelimiter_\w+\npost-1\n/);
  assert.match(output, /post-status<<ghadelimiter_\w+\nSCHEDULED\n/);
});

test('reports the API message when the post is refused', async () => {
  await assert.rejects(
    run(baseEnv, fakeFetch(400, { message: ['text must be shorter'] }, []), () => {}),
    /refused the post \(400\): text must be shorter/,
  );
  await assert.rejects(
    run(baseEnv, fakeFetch(401, 'Unauthorized', []), () => {}),
    /\(401\): Unauthorized/,
  );
});

test('reads a post wrapped in data', async () => {
  const { post } = await run(baseEnv, fakeFetch(201, { data: { id: 'post-2' } }, []), () => {});
  assert.equal(post.id, 'post-2');
});
