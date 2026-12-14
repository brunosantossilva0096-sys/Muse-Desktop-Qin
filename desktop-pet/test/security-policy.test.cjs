const test = require('node:test');
const assert = require('node:assert/strict');
const { allowedNativeDestination: allowed } = require('../security-policy.cjs');
test('native service destinations remain available', () => {
  assert.ok(allowed('https://muse.ai/api/session','https'));
  assert.ok(allowed('https://muse.ai/api/hatch/token','https'));
  assert.ok(allowed('wss://hatch.metaaivm.com/v1/noise?auth_token=synthetic','wss'));
});
test('reject unexpected hosts, paths, credentials and insecure transport', () => {
  for (const u of ['https://muse.ai.evil.test/api/session','https://evil.test/api/session','http://muse.ai/api/session','https://user@muse.ai/api/session','https://muse.ai/api/session?secret=x','https://muse.ai/other','https://muse.ai:444/api/session']) assert.equal(allowed(u,'https'),false);
  assert.equal(allowed('wss://other.metaaivm.com/v1/noise','wss'),false);
});
