// Official zero-dependency Model Context Protocol (MCP) server for GeocodingAPI.dev.
// Supports JSON-RPC 2.0 over stdio (newline-delimited JSON and Content-Length framing)
// across protocol versions 2024-11-05, 2025-03-26, and 2025-06-18.

export const SERVER_INFO = {
  name: 'geocodingapi-mcp',
  version: '0.1.0',
};

export const SUPPORTED_PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18'];

const READONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const MCP_TOOLS = [
  {
    name: 'geocode_address',
    title: 'Forward Geocode Address or Place',
    description:
      'Convert a street address, postcode, city, or landmark into WGS84 coordinates, parsed postal components, calibrated confidence (0..1), and match_quality ("primary" vs "coarse_fallback").',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Address, postcode, city, or place name to geocode.' },
        country: { type: 'string', description: 'Optional ISO 3166-1 alpha-2 country hint (e.g. US, CA, DE, GB).' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum candidates returned (default 1).' },
        lang: { type: 'string', description: 'Optional language code (en, de, fr, ja).' },
        lat: { type: 'number', minimum: -90, maximum: 90, description: 'Optional proximity bias latitude.' },
        lon: { type: 'number', minimum: -180, maximum: 180, description: 'Optional proximity bias longitude.' },
      },
      required: ['q'],
      additionalProperties: false,
    },
  },
  {
    name: 'reverse_geocode',
    title: 'Reverse Geocode Coordinates',
    description:
      'Convert WGS84 decimal latitude and longitude into the nearest rooftop street address, locality, postcode, and country.',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number', minimum: -90, maximum: 90, description: 'WGS84 decimal latitude.' },
        lon: { type: 'number', minimum: -180, maximum: 180, description: 'WGS84 decimal longitude.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum candidates returned (default 1).' },
        lang: { type: 'string', description: 'Optional language code (en, de, fr, ja).' },
      },
      required: ['lat', 'lon'],
      additionalProperties: false,
    },
  },
  {
    name: 'autocomplete_address',
    title: 'Autocomplete Address or Place Prefix',
    description:
      'Return low-latency typeahead suggestions for partial street addresses, postcodes, cities, and points of interest.',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Partial address or place query string.' },
        country: { type: 'string', description: 'Optional ISO 3166-1 alpha-2 country filter (e.g. US, GB, AU).' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: 'Maximum suggestions returned (default 5).' },
        lat: { type: 'number', minimum: -90, maximum: 90, description: 'Optional proximity bias latitude.' },
        lon: { type: 'number', minimum: -180, maximum: 180, description: 'Optional proximity bias longitude.' },
        radius: { type: 'integer', minimum: 1, maximum: 500000, description: 'Optional bias radius in meters.' },
      },
      required: ['q'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_places',
    title: 'Search Points of Interest',
    description:
      'Search OpenStreetMap points of interest by name or keyword with optional proximity coordinates, category, and country filter.',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Place name or keyword (e.g. coffee, pharmacy, museum).' },
        lat: { type: 'number', minimum: -90, maximum: 90, description: 'Optional reference WGS84 latitude.' },
        lon: { type: 'number', minimum: -180, maximum: 180, description: 'Optional reference WGS84 longitude.' },
        category: { type: 'string', description: 'Optional OSM category slug from list_place_categories.' },
        country: { type: 'string', description: 'Optional ISO 3166-1 alpha-2 country filter.' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum places returned (default 10).' },
      },
      required: ['q'],
      additionalProperties: false,
    },
  },
  {
    name: 'find_nearby_places',
    title: 'Find Nearby Points of Interest',
    description:
      'Find nearby OpenStreetMap points of interest sorted by distance within a meter radius around (lat, lon).',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number', minimum: -90, maximum: 90, description: 'Center WGS84 latitude.' },
        lon: { type: 'number', minimum: -180, maximum: 180, description: 'Center WGS84 longitude.' },
        radius: { type: 'integer', minimum: 1, maximum: 50000, description: 'Search radius in meters (default 1000).' },
        category: { type: 'string', description: 'Optional OSM category slug (e.g. cafe, pharmacy, hospital).' },
        limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Maximum places returned (default 10).' },
      },
      required: ['lat', 'lon'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_place_categories',
    title: 'List Place Categories',
    description:
      'List all supported OpenStreetMap place category slugs accepted by search_places and find_nearby_places.',
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
];

function clampInt(val, fallback, min, max) {
  const n = Number.parseInt(String(val ?? fallback), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function buildRequestUrl(baseUrl, path, params) {
  const root = (baseUrl || 'https://api.geocodingapi.dev').replace(/\/+$/, '');
  const u = new URL(`${root}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      u.searchParams.set(k, String(v));
    }
  }
  return u.toString();
}

export class GeocodingMcpHandler {
  constructor({ apiKey = '', baseUrl = 'https://api.geocodingapi.dev', fetchImpl = globalThis.fetch } = {}) {
    this.apiKey = String(apiKey || '').trim();
    this.baseUrl = String(baseUrl || 'https://api.geocodingapi.dev').replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  async callApi(path, params = {}) {
    if (!this.apiKey) {
      throw new Error(
        'Missing GEOCODING_API_KEY. Create a free gapi_ key (100 calls/day free) at https://www.geocodingapi.dev/dashboard and set GEOCODING_API_KEY in your MCP server env.'
      );
    }
    const url = buildRequestUrl(this.baseUrl, path, params);
    const resp = await this.fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': `${SERVER_INFO.name}/${SERVER_INFO.version}`,
        'X-Api-Key': this.apiKey,
      },
    });
    const text = await resp.text();
    if (!resp.ok) {
      let msg = text;
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.message === 'string') {
          msg = `${parsed.error || resp.status}: ${parsed.message}`;
        }
      } catch {
        // keep raw text
      }
      throw new Error(`GeocodingAPI HTTP ${resp.status} — ${msg}`);
    }
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }

  async executeTool(toolName, rawArgs) {
    const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};

    switch (toolName) {
      case 'geocode_address': {
        const q = String(args.q ?? args.query ?? '').trim();
        if (!q) throw new Error('Argument "q" is required.');
        return this.callApi('/v1/geocode', {
          q,
          country: typeof args.country === 'string' ? args.country.trim().toUpperCase() : '',
          limit: clampInt(args.limit, 1, 1, 50),
          lang: typeof args.lang === 'string' ? args.lang.trim() : '',
          lat: typeof args.lat === 'number' && Number.isFinite(args.lat) ? args.lat : '',
          lon: typeof args.lon === 'number' && Number.isFinite(args.lon) ? args.lon : '',
        });
      }

      case 'reverse_geocode': {
        const lat = Number(args.lat);
        const lon = Number(args.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          throw new Error('Valid numeric WGS84 "lat" (-90..90) and "lon" (-180..180) are required.');
        }
        return this.callApi('/v1/reverse', {
          lat,
          lon,
          limit: clampInt(args.limit, 1, 1, 50),
          lang: typeof args.lang === 'string' ? args.lang.trim() : '',
        });
      }

      case 'autocomplete_address': {
        const q = String(args.q ?? args.query ?? '').trim();
        if (!q) throw new Error('Argument "q" is required.');
        return this.callApi('/v1/autocomplete', {
          q,
          country: typeof args.country === 'string' ? args.country.trim().toUpperCase() : '',
          limit: clampInt(args.limit, 5, 1, 20),
          lat: typeof args.lat === 'number' && Number.isFinite(args.lat) ? args.lat : '',
          lon: typeof args.lon === 'number' && Number.isFinite(args.lon) ? args.lon : '',
          radius: typeof args.radius === 'number' && Number.isFinite(args.radius) ? clampInt(args.radius, 50000, 1, 500000) : '',
        });
      }

      case 'search_places': {
        const q = String(args.q ?? args.query ?? '').trim();
        if (!q) throw new Error('Argument "q" is required.');
        return this.callApi('/v1/places/search', {
          q,
          category: typeof args.category === 'string' ? args.category.trim() : '',
          country: typeof args.country === 'string' ? args.country.trim().toUpperCase() : '',
          lat: typeof args.lat === 'number' && Number.isFinite(args.lat) ? args.lat : '',
          lon: typeof args.lon === 'number' && Number.isFinite(args.lon) ? args.lon : '',
          limit: clampInt(args.limit, 10, 1, 50),
        });
      }

      case 'find_nearby_places': {
        const lat = Number(args.lat);
        const lon = Number(args.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
          throw new Error('Valid numeric WGS84 "lat" (-90..90) and "lon" (-180..180) are required.');
        }
        return this.callApi('/v1/places/nearby', {
          lat,
          lon,
          radius: clampInt(args.radius, 1000, 1, 50000),
          category: typeof args.category === 'string' ? args.category.trim() : '',
          limit: clampInt(args.limit, 10, 1, 100),
        });
      }

      case 'list_place_categories': {
        return this.callApi('/v1/places/categories');
      }

      default:
        return null;
    }
  }

  async handleMessage(rawMsg) {
    if (!rawMsg || typeof rawMsg !== 'object' || Array.isArray(rawMsg)) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request.' } };
    }
    if (rawMsg.jsonrpc !== '2.0' || typeof rawMsg.method !== 'string' || !rawMsg.method) {
      return { jsonrpc: '2.0', id: rawMsg.id ?? null, error: { code: -32600, message: 'Invalid Request.' } };
    }

    const isNotification = rawMsg.id === undefined;
    const id = rawMsg.id ?? null;
    const method = rawMsg.method;
    const params = rawMsg.params && typeof rawMsg.params === 'object' ? rawMsg.params : {};

    if (method.startsWith('notifications/')) {
      return null;
    }

    if (method === 'initialize') {
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '2025-06-18';
      const negotiated = SUPPORTED_PROTOCOLS.includes(requested) ? requested : '2025-06-18';
      if (isNotification) return null;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiated,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }

    if (method === 'ping') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      if (!MCP_TOOLS.some((t) => t.name === toolName)) {
        return isNotification
          ? null
          : { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool "${toolName}".` } };
      }
      try {
        const text = await this.executeTool(toolName, params.arguments);
        return isNotification
          ? null
          : { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } };
      } catch (err) {
        return isNotification
          ? null
          : {
              jsonrpc: '2.0',
              id,
              result: {
                isError: true,
                content: [{ type: 'text', text: err instanceof Error ? err.message : 'Tool execution failed.' }],
              },
            };
      }
    }

    return isNotification
      ? null
      : { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  }

  async handlePayload(parsed) {
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request.' } };
      }
      const out = [];
      for (const item of parsed) {
        const res = await this.handleMessage(item);
        if (res !== null) out.push(res);
      }
      return out.length > 0 ? out : null;
    }
    return this.handleMessage(parsed);
  }
}

export function startStdioServer(options = {}) {
  const handler = new GeocodingMcpHandler(options);
  let buffer = Buffer.alloc(0);
  let useContentLength = false;

  const writeResponse = (payload) => {
    if (payload === null || payload === undefined) return;
    const json = JSON.stringify(payload);
    if (useContentLength) {
      const byteLen = Buffer.byteLength(json, 'utf8');
      process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  };

  const dispatchJsonText = (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      writeResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON.' } });
      return;
    }
    Promise.resolve(handler.handlePayload(parsed))
      .then(writeResponse)
      .catch((err) => {
        writeResponse({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32603, message: err instanceof Error ? err.message : 'Internal error.' },
        });
      });
  };

  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);

    while (buffer.length > 0) {
      const headerProbe = buffer.subarray(0, Math.min(buffer.length, 32)).toString('utf8');
      if (/^Content-Length:/i.test(headerProbe)) {
        useContentLength = true;
        const sepIdx = buffer.indexOf('\r\n\r\n');
        if (sepIdx === -1) break;
        const headerText = buffer.subarray(0, sepIdx).toString('utf8');
        const match = headerText.match(/Content-Length:\s*(\d+)/i);
        if (!match) {
          buffer = buffer.subarray(sepIdx + 4);
          continue;
        }
        const len = Number.parseInt(match[1], 10);
        const bodyStart = sepIdx + 4;
        if (buffer.length < bodyStart + len) break;
        const bodyText = buffer.subarray(bodyStart, bodyStart + len).toString('utf8');
        buffer = buffer.subarray(bodyStart + len);
        dispatchJsonText(bodyText);
      } else {
        const nlIdx = buffer.indexOf(0x0a);
        if (nlIdx === -1) break;
        const lineText = buffer.subarray(0, nlIdx).toString('utf8');
        buffer = buffer.subarray(nlIdx + 1);
        dispatchJsonText(lineText);
      }
    }
  });
}
