import { Hono } from 'hono';
import { cors } from 'hono/cors';
import authRoutes from './routes/auth';
import linkedinRoutes from './routes/linkedin';
import linkedinAuthRoutes from './routes/linkedin-auth';
import generateRoutes from './routes/generate';
import fetchContentRoutes from './routes/fetch-content';
import statusRoutes from './routes/status';
import postsRoutes from './routes/posts';
import CronSchedulerService from './services/cron-scheduler-service';

const app = new Hono();

// CORS middleware
app.use('*', cors({
  origin: ['http://localhost:3000', 'https://localhost:3000'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// Health check
app.get('/', (c) => {
  return c.json({ 
    message: 'ContentFlow API Server',
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// Authentication routes
app.route('/api/auth', authRoutes);

// LinkedIn routes
app.route('/api/linkedin', linkedinRoutes);

// LinkedIn OAuth routes
app.route('/api/auth/linkedin', linkedinAuthRoutes);

// Content generation routes
app.route('/api/generate', generateRoutes);
app.route('/api/fetch-content', fetchContentRoutes);

// Posts routes
app.route('/api/posts', postsRoutes);

// Status routes
app.route('/api/status', statusRoutes);

// Protected routes example
app.get('/api/protected', async (c) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authorization required' }, 401);
  }

  const { authenticateToken } = await import('./utils/auth');
  const token = authHeader.substring(7);
  const user = await authenticateToken(token);

  if (!user) {
    return c.json({ error: 'Invalid token' }, 401);
  }

  return c.json({ 
    message: 'Protected route accessed successfully',
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    }
  });
});

// Error handling
app.onError((err, c) => {
  console.error('Server error:', err);
  return c.json({ error: 'Internal server error' }, 500);
});

// 404 handler
app.notFound((c) => {
  return c.json({ error: 'Route not found' }, 404);
});

// Start the server on port 8080
const port = parseInt(process.env.PORT || '8080');
console.log(`Server is running on port ${port}`);

// Start the cron scheduler service
const cronScheduler = CronSchedulerService.getInstance();
cronScheduler.start();

export default {
  port,
  fetch: app.fetch,
};
