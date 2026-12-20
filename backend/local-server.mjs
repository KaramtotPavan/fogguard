/**
 * Local HTTP server wrapping the exact AWS Lambda handlers for rapid local testing & demoing.
 */

import http from 'node:http';
import { handler as corridorStatusHandler } from './src/handlers/corridorStatus.mjs';
import { handler as reportHazardHandler } from './src/handlers/reportHazard.mjs';
import { handler as resetCorridorHandler } from './src/handlers/resetCorridor.mjs';
import { handler as routeVisibilityHandler } from './src/handlers/routeVisibility.mjs';
import { handler as sosAlertHandler } from './src/handlers/sosAlert.mjs';
import { handler as telemetryHandler } from './src/handlers/telemetry.mjs';
import { CORS_HEADERS, jsonResponse } from './src/lib/http.mjs';

const PORT = Number(process.env.PORT || 4000);

const ROUTES = {
  'GET /route-visibility': routeVisibilityHandler,
  'POST /telemetry': telemetryHandler,
  'GET /corridor-status': corridorStatusHandler,
  'POST /report': reportHazardHandler,
  'POST /sos': sosAlertHandler,
  'POST /reset': resetCorridorHandler,
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const routeKey = `${req.method} ${parsedUrl.pathname}`;
  const handler = ROUTES[routeKey];

  if (!handler) {
    const notFound = jsonResponse(404, { error: `Unknown route: ${routeKey}` });
    res.writeHead(notFound.statusCode, notFound.headers);
    res.end(notFound.body);
    return;
  }

  try {
    const rawBody = req.method === 'POST' ? await readBody(req) : '';
    const queryStringParameters = Object.fromEntries(parsedUrl.searchParams.entries());
    const result = await handler({
      body: rawBody,
      queryStringParameters,
    });
    res.writeHead(result.statusCode, result.headers);
    res.end(result.body);
  } catch (err) {
    console.error('Handler error:', err);
    const errRes = jsonResponse(500, { error: 'Internal server error' });
    res.writeHead(errRes.statusCode, errRes.headers);
    res.end(errRes.body);
  }
});

server.listen(PORT, () => {
  console.log(`FogGuard local Lambda API running at http://localhost:${PORT}`);
});
