import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

export type TokenPayload = { sub: string; username: string; sid?: string; fid?: string };
export type AuthRequest = Request & { user?: TokenPayload };

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return next(new HttpError(401, 'Oturum gerekli.'));

  try {
    req.user = jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload;
    next();
  } catch {
    next(new HttpError(401, 'Oturum süresi dolmuş veya geçersiz.'));
  }
}
