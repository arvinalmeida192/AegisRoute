import type { Request, Response, NextFunction } from 'express';

import { verifyFirebaseIdToken } from '../../auth/verifyFirebaseToken.js';
import { isFirebaseConfigured } from '../../config/firebase.js';
import { sendProblem, problemFromRequest } from '../../utils/problemJson.js';
import type { UserRole } from '../../types/user.js';
import { UserProfileService } from '../../services/user/UserProfileService.js';

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

async function attachAuth(req: Request): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;

  const verified = await verifyFirebaseIdToken(token);
  const profile = await UserProfileService.ensureProfile({
    uid: verified.uid,
    email: verified.email,
    role: verified.role,
  });

  req.auth = {
    sub: verified.uid,
    email: profile.email,
    role: verified.role,
  };
  return true;
}

export function requireAuth() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!isFirebaseConfigured()) {
      sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/service-unavailable',
        title: 'service-unavailable',
        status: 503,
        detail: 'Authentication service is not configured',
      }));
      return;
    }

    try {
      const ok = await attachAuth(req);
      if (!ok) {
        sendProblem(res, problemFromRequest(req, {
          type: 'https://aegisroute.dev/errors/unauthorized',
          title: 'Unauthorized',
          status: 401,
          detail: 'Valid Firebase bearer token required',
        }));
        return;
      }
      next();
    } catch {
      sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Invalid or expired token',
      }));
    }
  };
}

export function requireAdminRoles(...roles: Array<'municipal_admin' | 'system_admin'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Authentication required',
      }));
      return;
    }
    if (!roles.includes(req.auth.role as 'municipal_admin' | 'system_admin')) {
      sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: `Required role: ${roles.join(' or ')}`,
      }));
      return;
    }
    next();
  };
}
