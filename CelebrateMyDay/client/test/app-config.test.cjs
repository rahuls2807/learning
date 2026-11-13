const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const configPath = path.resolve(__dirname, '..', 'app.config.js');

function evaluateConfig(variant, apiUrl) {
  const script = `const config = require(${JSON.stringify(configPath)})({ config: { android: {}, ios: {} } }); console.log(JSON.stringify(config));`;
  return spawnSync(process.execPath, ['-e', script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      APP_VARIANT: variant,
      EXPO_PUBLIC_API_URL: apiUrl,
    },
  });
}

test('preview builds require an API URL', () => {
  const result = evaluateConfig('preview', '');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Set EXPO_PUBLIC_API_URL/);
});

test('preview builds allow local-network API access', () => {
  const result = evaluateConfig('preview', 'http://192.168.1.5:5168');

  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout.trim());
  assert.equal(config.android.usesCleartextTraffic, true);
  assert.equal(config.ios.infoPlist.NSAppTransportSecurity.NSAllowsLocalNetworking, true);
});

test('production builds require and use secure API transport', () => {
  const result = evaluateConfig('production', 'https://api.example.test');

  assert.equal(result.status, 0, result.stderr);
  const config = JSON.parse(result.stdout.trim());
  assert.equal(config.android.usesCleartextTraffic, false);
  assert.equal(config.ios.infoPlist.NSAppTransportSecurity.NSAllowsLocalNetworking, false);
});
