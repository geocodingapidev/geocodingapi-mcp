# geocodingapi-mcp

[![CI](https://github.com/geocodingapidev/geocodingapi-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/geocodingapidev/geocodingapi-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Official **Model Context Protocol (MCP)** server for [GeocodingAPI.dev](https://www.geocodingapi.dev) — giving AI agents and IDE assistants 6 read-only geospatial tools for global forward geocoding, reverse geocoding, address autocomplete, and OpenStreetMap point-of-interest search across 200+ countries.

- **Zero runtime dependencies** (pure Node.js 18+ built-in `fetch` + stdio JSON-RPC 2.0)
- **Calibrated precision signals** on every geocoded result: `confidence` (`0..1`) and `match_quality` (`"primary"` rooftop/exact match vs `"coarse_fallback"` locality/postcode fallback) so agents never hallucinate or silently save a city centroid as a street address
- **Two connection modes**:
  1. **Local Stdio via `npx`** (`npx -y github:geocodingapidev/geocodingapi-mcp`) — works in every desktop MCP host including Claude Desktop, Cursor, Windsurf, VS Code, Zed, and Cline
  2. **Hosted Streamable HTTP** (`https://mcp.geocodingapi.dev/mcp`) — zero local process for HTTP-capable MCP clients

---

## 1. Get an API Key

Create a free `gapi_` key (`100 calls/day` free, no credit card required) at **[https://www.geocodingapi.dev/dashboard](https://www.geocodingapi.dev/dashboard)**.

---

## 2. Quick Setup

### Option A — Local Stdio via `npx` (Claude Desktop, Cursor, Windsurf, VS Code, Cline)

Add to `claude_desktop_config.json`, `.cursor/mcp.json`, or `.vscode/mcp.json`:

```json
{
  "mcpServers": {
    "geocodingapi": {
      "command": "npx",
      "args": ["-y", "github:geocodingapidev/geocodingapi-mcp"],
      "env": {
        "GEOCODING_API_KEY": "gapi_YOUR_API_KEY"
      }
    }
  }
}
```

### Option B — Hosted Streamable HTTP (`https://mcp.geocodingapi.dev/mcp`)

For clients that support remote Streamable HTTP MCP servers directly:

```json
{
  "mcpServers": {
    "geocodingapi": {
      "url": "https://mcp.geocodingapi.dev/mcp",
      "headers": {
        "X-Api-Key": "gapi_YOUR_API_KEY"
      }
    }
  }
}
```

### Claude Code CLI

```bash
claude mcp add --transport http geocodingapi https://mcp.geocodingapi.dev/mcp \
  --header "X-Api-Key: gapi_YOUR_API_KEY"
```

---

## 3. Exposed MCP Tools

| Tool | Backing Endpoint | Description |
|---|---|---|
| `geocode_address` | `GET /v1/geocode` | Forward geocode an address, postcode, city, or landmark into `(lat, lon)`, parsed postal `components`, `confidence`, and `match_quality` |
| `reverse_geocode` | `GET /v1/reverse` | Reverse geocode WGS84 `(lat, lon)` coordinates to the nearest street address, city, postcode, and country |
| `autocomplete_address` | `GET /v1/autocomplete` | Low-latency typeahead suggestions for partial addresses and place names |
| `search_places` | `GET /v1/places/search` | Search OpenStreetMap points of interest by keyword, category, country, or proximity coordinates |
| `find_nearby_places` | `GET /v1/places/nearby` | Find points of interest within a meter `radius` (`1..50000`) around `(lat, lon)` |
| `list_place_categories` | `GET /v1/places/categories` | List all supported OpenStreetMap POI category slugs (`cafe`, `pharmacy`, `hospital`, `hotel`, etc.) |

All 6 tools carry MCP annotations `readOnlyHint: true`, `destructiveHint: false`, and `idempotentHint: true`.

---

## 4. Local Development & Testing

```bash
git clone https://github.com/geocodingapidev/geocodingapi-mcp.git
cd geocodingapi-mcp
npm test
```

---

## Links

- MCP Interactive Docs & Live JSON-RPC Playground: [https://www.geocodingapi.dev/mcp](https://www.geocodingapi.dev/mcp)
- REST API Reference: [https://www.geocodingapi.dev/docs](https://www.geocodingapi.dev/docs)
- OpenAPI 3.0 Spec: [https://www.geocodingapi.dev/openapi.yaml](https://www.geocodingapi.dev/openapi.yaml)
- Go SDK (`pkg.go.dev`): [https://github.com/geocodingapidev/geocodingapi-go](https://github.com/geocodingapidev/geocodingapi-go)
- OpenStreetMap ODbL Attribution Notice: [https://www.geocodingapi.dev/odbl.json](https://www.geocodingapi.dev/odbl.json)

## License

MIT — see [LICENSE](LICENSE).
