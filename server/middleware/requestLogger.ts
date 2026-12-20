import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { config } from '../config/index.js';

interface RequestWithId extends Request {
  id?: string;
}

const sensitiveHeaders = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-csrf-token',
]);

const sensitiveBodyFields = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'newpassword',
  'confirmpassword',
  'token',
  'sessiontoken',
  'accesstoken',
  'refreshtoken',
]);

const sensitiveFields = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'newpassword',
  'confirmpassword',
  'token',
  'sessiontoken',
  'accesstoken',
  'refreshtoken',
  'jwt',
  'secret',
  'apikey',
  'api_key',
  'database_url',
  'connectionstring',
  'session_secret',
]);

function redactValue(key: string, value: unknown): unknown {
  if (value == null) return value;
  const lowerKey = String(key).toLowerCase();
  if (sensitiveFields.has(lowerKey)) {
    return '[REDACTED]';
  }
  if (Array.isArray(value)) {
    return value.map((v, i) => redactValue(String(i), v));
  }
  if (typeof value === 'object') {
    const redacted: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      redacted[k] = redactValue(k, v);
    }
    return redacted;
  }
  return value;
}

function safeHeaderValue(name: string, value: string | undefined): string {
  if (!value) return '';
  if (sensitiveHeaders.has(name.toLowerCase())) {
    return '[REDACTED]';
  }
  return value;
}

function safeBody(body: any): any {
  if (!body || typeof body !== 'object') return body;
  return redactValue('body', body);
}

export const requestLogger = (
  req: RequestWithId,
  res: Response,
  next: NextFunction
): void => {
  const requestId = (req.headers['x-request-id'] as string) ||
    crypto.randomUUID();
  req.id = requestId;

  const start = Date.now();
  const safeBodyData = safeBody(req.body);
  const safeHeaders: Record<string, string> = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      safeHeaders[name] = value.map(v => safeHeaderValue(name, v)).join(', ');
    } else {
      safeHeaders[name] = safeHeaderValue(name, value);
    }
  }

  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    requestId,
    timestamp: new Date().toISOString(),
    method: req.method,
    route: req.originalUrl || req.url,
    environment: config.nodeEnv,
    headers: safeHeaders,
    body: Object.keys(safeBodyData).length > 0 ? safeBodyData : undefined,
  }));

  res.on('finish', () => {
    const duration = Date.now() - start;
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      route: req.originalUrl || req.url,
      statusCode: res.statusCode,
      environment: config.nodeEnv,
      durationMs: duration,
    }));
  });

  res.setHeader('X-Request-ID', requestId);
  next();
};
