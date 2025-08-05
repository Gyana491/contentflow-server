import { Hono } from 'hono';
import { ContentService } from '../services/content-service';

const status = new Hono();

// Health check endpoint
status.get('/', async (c) => {
  try {
    const contentService = ContentService.getInstance();
    const serverStatus = await contentService.checkServerConnection();
    
    return c.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      server: {
        name: 'ContentFlow API Server',
        version: '1.0.0',
        uptime: process.uptime()
      },
      mastra: {
        connected: serverStatus.connected,
        workflows: serverStatus.workflows ? Object.keys(serverStatus.workflows) : [],
        error: serverStatus.error
      }
    });
  } catch (error) {
    console.error('Status check failed:', error);
    
    return c.json({
      status: 'error',
      timestamp: new Date().toISOString(),
      server: {
        name: 'ContentFlow API Server',
        version: '1.0.0',
        uptime: process.uptime()
      },
      mastra: {
        connected: false,
        workflows: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }, 500);
  }
});

export default status; 