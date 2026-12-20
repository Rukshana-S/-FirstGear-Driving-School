import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { AuthenticatedRequest, AuthTokenPayload, Role } from '../types';
import { HttpError } from './errorHandler';

export function signAuthToken(payload: AuthTokenPayload): string {
  if (!env.jwtSecret) {
    throw new HttpError(503, 'Authentication secret is not configured in backend/.env.');
  }
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '12h' });
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new HttpError(401, 'Authentication required.'));
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    next(new HttpError(401, 'Authentication token missing.'));
    return;
  }

  try {
    if (!env.jwtSecret) {
      next(new HttpError(503, 'Authentication secret is not configured in backend/.env.'));
      return;
    }
    const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
    req.user = decoded;
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired authentication token.'));
  }
}

export function requireRoles(...allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new HttpError(401, 'Authentication required.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new HttpError(403, 'You do not have permission to perform this action.'));
      return;
    }

    next();
  };
}
