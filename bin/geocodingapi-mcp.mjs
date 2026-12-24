#!/usr/bin/env node
import { startStdioServer } from '../src/server.mjs';

function parseCliOptions(argv, env) {
  let apiKey = (env.GEOCODING_API_KEY || '').trim();
  let baseUrl = (env.GEOCODING_API_BASE_URL || 'https://api.geocodingapi.dev').trim();

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === '--api-key' || arg === '-k') && argv[i + 1]) {
      apiKey = argv[i + 1].trim();
      i += 1;
    } else if (arg.startsWith('--api-key=')) {
      apiKey = arg.slice('--api-key='.length).trim();
    } else if (arg === '--base-url' && argv[i + 1]) {
      baseUrl = argv[i + 1].trim();
      i += 1;
    } else if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length).trim();
    } else if (arg === '--version' || arg === '-v') {
      process.stdout.write('0.1.0\n');
      process.exit(0);
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write(
        [
          'geocodingapi-mcp — Official MCP stdio server for GeocodingAPI.dev',
          '',
          'Usage:',
          '  GEOCODING_API_KEY=gapi_... npx -y github:geocodingapidev/geocodingapi-mcp',
          '  geocodingapi-mcp --api-key gapi_...',
          '',
          'Environment variables:',
          '  GEOCODING_API_KEY       Your gapi_ API key from https://www.geocodingapi.dev/dashboard',
          '  GEOCODING_API_BASE_URL  Optional API base URL (default: https://api.geocodingapi.dev)',
          '',
        ].join('\n')
      );
      process.exit(0);
    }
  }

  return { apiKey, baseUrl };
}

const opts = parseCliOptions(process.argv.slice(2), process.env);
startStdioServer(opts);
