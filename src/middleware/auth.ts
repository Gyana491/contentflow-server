import { Context, Next } from 'hono';
import { authenticateToken } from '../utils/auth';

export interface AuthContext extends Context {
  user?: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    emailVerified: boolean;
    isActive: boolean;
    timezone: string;
    createdAt: Date;
  };
}

export const requireAuth = async (c: AuthContext, next: Next) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header required' }, 401);
    }

    const token = authHeader.substring(7);
    const user = await authenticateToken(token);

    if (!user) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }

    // Attach user to context
    c.user = user;
    await next();
  } catch (error) {
    return c.json({ error: 'Authentication failed' }, 401);
  }
};

export const optionalAuth = async (c: AuthContext, next: Next) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const user = await authenticateToken(token);
      if (user) {
        c.user = user;
      }
    }
    await next();
  } catch (error) {
    // Continue without authentication
    await next();
  }
}; 