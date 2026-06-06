import 'express';

declare global {
  namespace Express {
    interface AuthPayload {
      sub: string;
      email?: string;
      role: 'user' | 'municipal_admin' | 'system_admin' | 'viewer' | 'operator' | 'municipal' | 'admin' | 'emergency_operator' | 'regional_admin' | 'ai_governor';
      tenantId?: string;
    }

    interface TenantContext {
      id: string;
      slug: string;
      name: string;
      regionCode: string | null;
      timezone: string;
      status: 'active' | 'suspended' | 'archived';
      config: Record<string, unknown>;
    }

    interface Request {
      requestId?: string;
      auth?: AuthPayload;
      tenant?: TenantContext;
    }
  }
}

export {};
