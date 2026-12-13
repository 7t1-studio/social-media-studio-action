'use strict';

// Social media studio post: a GitHub Action with no dependencies.
// It creates one post through POST /v1/posts of the Social media studio API.

const fs = require('node:fs');
const os = require('node:os');

const PLATFORMS = [
  'TWITTER', 'LINKEDIN', 'LINKEDIN_PAGE', 'FACEBOOK', 'INSTAGRAM', 'THREADS', 'BLUESKY',
  'MASTODON', 'TIKTOK', 'YOUTUBE', 'PINTEREST', 'GOOGLE_MY_BUSINESS', 'WORDPRESS', 'DEV_TO',
  'DRIBBBLE', 'DISCORD', 'SLACK',
];
const POST_TYPES = ['TEXT', 'IMAGE', 'MULTIPLE_IMAGES', 'VIDEO', 'CAROUSEL', 'REEL', 'STORY'];

class InputError extends Error {}

function getInput(env, name, { required = false } = {}) {
  const value = (env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] || '').trim();
  if (required && !value) throw new InputError(`Input required and not supplied: ${name}`);
  return value;
}

/** Turns the action's inputs into the body of POST /v1/posts. */
function buildRequest(env) {
  const apiKey = getInput(env, 'api-key', { required: true });
  const platform = getInput(env, 'platform', { required: true }).toUpperCase();
  if (!PLATFORMS.includes(platform)) {
    throw new InputError(`platform must be one of ${PLATFORMS.join(', ')}; got "${platform}"`);
  }
  const text = getInput(env, 'text', { required: true });
  const postType = (getInput(env, 'post-type') || 'TEXT').toUpperCase();
  if (!POST_TYPES.includes(postType)) {
    throw new InputError(`post-type must be one of ${POST_TYPES.join(', ')}; got "${postType}"`);
  }

  const body = { text, socialMedia: platform, postType };

  const accountId = getInput(env, 'account-id');
  if (accountId) body.accountId = accountId;

  const scheduledAt = getInput(env, 'scheduled-at');
  if (scheduledAt) {
    if (!/(Z|[+-]\d\d:?\d\d)$/i.test(scheduledAt) || Number.isNaN(Date.parse(scheduledAt))) {
      throw new InputError(
        `scheduled-at must be an ISO 8601 time with a zone, such as 2026-12-20T09:00:00Z; got "${scheduledAt}"`,
      );
    }
    body.scheduledAt = new Date(scheduledAt).toISOString();
  }

  const fileIds = getInput(env, 'media-file-ids')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (fileIds.length) body.fileIds = fileIds;

  const firstComment = getInput(env, 'first-comment');
  if (firstComment) body.firstComment = firstComment;

  const metaData = getInput(env, 'meta-data');
  if (metaData) {
    let parsed;
    try {
      parsed = JSON.parse(metaData);
    } catch (error) {
      throw new InputError(`meta-data is not valid JSON: ${error.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new InputError('meta-data must be a JSON object');
    }
    body.metaData = parsed;
  }

  const tiktok = getInput(env, 'tiktok');
  if (tiktok) {
    let parsed;
    try {
      parsed = JSON.parse(tiktok);
    } catch (error) {
      throw new InputError(`tiktok is not valid JSON: ${error.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new InputError('tiktok must be a JSON object');
    }
    body.tiktok = parsed;
  }

  const apiUrl = (getInput(env, 'api-url') || 'https://api.so-me.studio').replace(/\/+$/, '');
  if (!/^https:\/\//i.test(apiUrl)) throw new InputError('api-url must start with https://');

  return { apiKey, url: `${apiUrl}/v1/posts`, body };
}

/** The API's error text: `message` may be a string or a list of validation messages. */
function errorText(status, payload, raw) {
  const message = payload && (payload.message ?? payload.error);
  if (Array.isArray(message)) return message.join('; ');
  if (typeof message === 'string' && message) return message;
  return raw ? raw.slice(0, 500) : `HTTP ${status}`;
}

function setOutput(env, name, value) {
  const file = env.GITHUB_OUTPUT;
  if (!file) return;
  const delimiter = `ghadelimiter_${Math.random().toString(36).slice(2)}`;
  fs.appendFileSync(file, `${name}<<${delimiter}${os.EOL}${value}${os.EOL}${delimiter}${os.EOL}`);
}

function addSummary(env, markdown) {
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}${os.EOL}`);
}

/** Creates the post. Returns { post, warnings }; throws on any failure. */
async function run(env = process.env, fetchImpl = globalThis.fetch, log = console.log) {
  const { apiKey, url, body } = buildRequest(env);
  log(`::add-mask::${apiKey}`);

  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': apiKey,
      'User-Agent': 'social-media-studio-action/1.0.0',
    },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(`Social media studio refused the post (${response.status}): ${errorText(response.status, payload, raw)}`);
  }

  const post = payload && payload.data && payload.data.id ? payload.data : payload;
  if (!post || !post.id) throw new Error('Social media studio answered without a post id');
  const warnings = Array.isArray(post.warnings) ? post.warnings : [];

  setOutput(env, 'post-id', post.id);
  setOutput(env, 'post-status', post.postStatus || '');
  setOutput(env, 'warnings', JSON.stringify(warnings));

  const when = body.scheduledAt ? `scheduled for ${body.scheduledAt}` : 'queued to publish now';
  log(`Created post ${post.id} on ${body.socialMedia}, ${when}.`);
  for (const warning of warnings) {
    const text = typeof warning === 'string' ? warning : warning.message || JSON.stringify(warning);
    log(`::warning::${text}`);
  }
  addSummary(env, `### Social media studio\nPost \`${post.id}\` on ${body.socialMedia}, ${when}.`);
  return { post, warnings };
}

module.exports = { run, buildRequest, errorText, InputError };

if (require.main === module) {
  run().catch((error) => {
    console.log(`::error::${String(error.message || error).replace(/\r?\n/g, ' ')}`);
    process.exitCode = 1;
  });
}
