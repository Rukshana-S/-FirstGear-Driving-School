import type { Request } from 'express';

export type Role = 'admin' | 'staff' | 'instructor' | 'learner';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: Role;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}
