import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { GeocodingMcpHandler, MCP_TOOLS, SERVER_INFO } from '../src/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, '../bin/geocodingapi-mcp.mjs');

function startMockApiServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    requests.push({
      path: u.pathname,
      query: Object.fromEntries(u.searchParams.entries()),
      apiKey: req.headers['x-api-key'] || '',
    });

    if (req.headers['x-api-key'] !== 'gapi_test_valid') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'invalid_api_key', message: 'Invalid API key format.' }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (u.pathname === '/v1/geocode') {
      res.end(
        JSON.stringify({
          ok: true,
          count: 1,
          results: [
            {
              formatted: '10 Downing Street, London, SW1A 2AA, GB',
              lat: 51.503396,
              lon: -0.12764,
              type: 'house',
              confidence: 0.9912,
              match_quality: 'primary',
              components: {
                name: '10 Downing Street',
                house_number: '10',
                street: 'Downing Street',
                city: 'London',
                postcode: 'SW1A 2AA',
                country: 'United Kingdom',
                country_code: 'GB',
              },
            },
          ],
        })
      );
      return;
    }
    if (u.pathname === '/v1/reverse') {
      res.end(
        JSON.stringify({
          ok: true,
          count: 1,
          results: [{ formatted: '909 5TH AVE, SEATTLE, WA, 98164, US', lat: 47.60625, lon: -122.33206, match_quality: 'primary' }],
        })
      );
      return;
    }
    if (u.pathname === '/v1/autocomplete') {
      res.end(JSON.stringify({ ok: true, count: 1, results: [{ formatted: 'Bellevue, Washington, US', lat: 47.6101, lon: -122.2015 }] }));
      return;
    }
    if (u.pathname === '/v1/places/search' || u.pathname === '/v1/places/nearby') {
      res.end(JSON.stringify({ ok: true, count: 1, results: [{ name: 'Espresso Vivace', category: 'cafe', lat: 47.6218, lon: -122.3208 }] }));
      return;
    }
    if (u.pathname === '/v1/places/categories') {
      res.end(JSON.stringify({ count: 2, source: 'osm_tags', categories: [{ category: 'cafe', osm_tag: 'amenity:cafe' }] }));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('initialize, tools/list, and all 6 tools execute cleanly', async () => {
  const mock = await startMockApiServer();
  try {
    const handler = new GeocodingMcpHandler({ apiKey: 'gapi_test_valid', baseUrl: mock.baseUrl });

    const initRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
    });
    assert.equal(initRes.result.protocolVersion, '2025-03-26');
    assert.equal(initRes.result.serverInfo.name, SERVER_INFO.name);

    const notifRes = await handler.handlePayload({ jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(notifRes, null);

    const listRes = await handler.handlePayload({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal(listRes.result.tools.length, 6);
    assert.deepEqual(
      listRes.result.tools.map((t) => t.name),
      MCP_TOOLS.map((t) => t.name)
    );

    const geoRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'geocode_address', arguments: { q: '10 Downing Street, London', country: 'gb', limit: 1 } },
    });
    assert.ok(!geoRes.result.isError);
    const geoJson = JSON.parse(geoRes.result.content[0].text);
    assert.equal(geoJson.results[0].match_quality, 'primary');
    assert.equal(mock.requests.at(-1).query.country, 'GB');

    const revRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'reverse_geocode', arguments: { lat: 47.6062, lon: -122.3321 } },
    });
    assert.ok(!revRes.result.isError);

    const autoRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'autocomplete_address', arguments: { q: 'bellevue wa', country: 'us' } },
    });
    assert.ok(!autoRes.result.isError);

    const searchRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'search_places', arguments: { q: 'coffee', lat: 47.62, lon: -122.32, category: 'cafe' } },
    });
    assert.ok(!searchRes.result.isError);

    const nearRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'find_nearby_places', arguments: { lat: 47.62, lon: -122.32, radius: 500, category: 'cafe' } },
    });
    assert.ok(!nearRes.result.isError);

    const catRes = await handler.handlePayload({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'list_place_categories', arguments: {} },
    });
    assert.ok(!catRes.result.isError);
    assert.equal(JSON.parse(catRes.result.content[0].text).count, 2);
  } finally {
    await mock.close();
  }
});

test('missing API key and invalid tool arguments return actionable MCP errors', async () => {
  const noKeyHandler = new GeocodingMcpHandler({ apiKey: '' });
  const res = await noKeyHandler.handlePayload({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'geocode_address', arguments: { q: 'Berlin' } },
  });
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /GEOCODING_API_KEY/);

  const badCoord = await noKeyHandler.handlePayload({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'reverse_geocode', arguments: { lat: 120, lon: 0 } },
  });
  assert.equal(badCoord.result.isError, true);
  assert.match(badCoord.result.content[0].text, /WGS84/);

  const unknownTool = await noKeyHandler.handlePayload({
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: { name: 'nonexistent_tool', arguments: {} },
  });
  assert.equal(unknownTool.error.code, -32602);
});

test('stdio binary speaks newline-delimited JSON-RPC end-to-end', async () => {
  const mock = await startMockApiServer();
  try {
    const child = spawn(process.execPath, [BIN_PATH], {
      env: {
        ...process.env,
        GEOCODING_API_KEY: 'gapi_test_valid',
        GEOCODING_API_BASE_URL: mock.baseUrl,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const lines = [];
    let partial = '';
    const gotTwo = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for stdio responses')), 5000);
      child.stdout.on('data', (chunk) => {
        partial += chunk.toString('utf8');
        let idx;
        while ((idx = partial.indexOf('\n')) !== -1) {
          const line = partial.slice(0, idx).trim();
          partial = partial.slice(idx + 1);
          if (line) lines.push(JSON.parse(line));
          if (lines.length === 2) {
            clearTimeout(timer);
            resolve();
          }
        }
      });
    });

    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'geocode_address', arguments: { q: '10 Downing Street' } } })}\n`);

    await gotTwo;
    child.kill();

    assert.equal(lines[0].id, 1);
    assert.equal(lines[0].result.protocolVersion, '2024-11-05');
    assert.equal(lines[1].id, 2);
    assert.equal(JSON.parse(lines[1].result.content[0].text).results[0].components.postcode, 'SW1A 2AA');
  } finally {
    await mock.close();
  }
});

test('stdio binary also supports Content-Length header framing end-to-end', async () => {
  const child = spawn(process.execPath, [BIN_PATH], {
    env: { ...process.env, GEOCODING_API_KEY: 'gapi_test_valid' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const gotFrame = new Promise((resolve, reject) => {
    let raw = '';
    const timer = setTimeout(() => reject(new Error('timed out waiting for Content-Length frame')), 5000);
    child.stdout.on('data', (chunk) => {
      raw += chunk.toString('utf8');
      const sep = raw.indexOf('\r\n\r\n');
      if (sep !== -1) {
        const m = raw.slice(0, sep).match(/Content-Length:\s*(\d+)/i);
        const len = Number(m[1]);
        const body = raw.slice(sep + 4);
        if (Buffer.byteLength(body, 'utf8') >= len) {
          clearTimeout(timer);
          resolve(JSON.parse(body));
        }
      }
    });
  });

  const reqJson = JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'ping' });
  child.stdin.write(`Content-Length: ${Buffer.byteLength(reqJson, 'utf8')}\r\n\r\n${reqJson}`);
  const resp = await gotFrame;
  child.kill();
  assert.equal(resp.id, 99);
  assert.deepEqual(resp.result, {});
});
