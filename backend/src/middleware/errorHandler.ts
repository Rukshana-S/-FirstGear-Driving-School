import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'API route not found.',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed.',
      details: err.issues.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  // Handle PostgreSQL constraint errors safely without leaking internals
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const pgErr = err as { code?: string; detail?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({
        success: false,
        message: 'A record with this unique value already exists.',
      });
      return;
    }
    if (pgErr.code === '23503') {
      res.status(400).json({
        success: false,
        message: 'Referenced record does not exist or cannot be deleted because it is in use.',
      });
      return;
    }
    if (pgErr.code === '23514') {
      res.status(400).json({
        success: false,
        message: 'Submitted values violate a database constraint.',
      });
      return;
    }
    if (pgErr.code === '42P01' || pgErr.code === '42703') {
      console.error('[DB SCHEMA ERROR]', pgErr.code);
      res.status(503).json({
        success: false,
        message: 'Database schema is not initialized. Please run database migrations.',
      });
      return;
    }
    if (pgErr.code === 'ECONNREFUSED' || pgErr.code === '57P01') {
      res.status(503).json({
        success: false,
        message: 'Database service is currently unavailable.',
      });
      return;
    }
  }

  console.error('[API ERROR]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    success: false,
    message: 'Internal server error.',
  });
}
