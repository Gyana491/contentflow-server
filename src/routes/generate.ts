import { Hono } from 'hono';
import { ContentService } from '../services/content-service';
import { requireAuth, AuthContext, optionalAuth } from '../middleware/auth';
import prisma from '../lib/prisma';

const generate = new Hono();

// Generate LinkedIn post - temporarily using optional auth for testing
generate.post('/', optionalAuth, async (c: AuthContext) => {
  try {
    const body = await c.req.json();
    const { topic, contentType, tone, scheduledTime } = body;

    if (!topic) {
      return c.json(
        { error: 'Topic is required' },
        400
      );
    }

    const contentService = ContentService.getInstance();
    
    // First check if the Mastra server is available
    const serverStatus = await contentService.checkServerConnection();
    if (!serverStatus.connected) {
      return c.json(
        { 
          error: 'Mastra server is not available',
          details: serverStatus.error,
          suggestion: 'Please ensure the Mastra server is running on http://localhost:4111'
        },
        503
      );
    }

    console.log('Available workflows:', serverStatus.workflows);

    const result = await contentService.generateLinkedInPost({
      topic,
      contentType,
      tone,
      scheduledTime,
    });

    console.log('Generated content result:', JSON.stringify(result, null, 2));

    // Save the generated content to database as a draft (only if user is authenticated)
    let savedPost = null;
    if (c.user) {
      savedPost = await prisma.post.create({
        data: {
          userId: c.user.id,
          content: result.data.linkedinPost,
          hashtags: result.data.hashtags,
          contentType: contentType?.toUpperCase() || 'ARTICLE',
          tone: tone?.toUpperCase() || 'PROFESSIONAL',
          status: 'DRAFT',
          isPublished: false,
          title: topic
        }
      });
    }

    // Return the result with database post ID (if available)
    return c.json({
      ...result,
      databasePostId: savedPost?.id || null,
      userAuthenticated: !!c.user
    });

  } catch (error) {
    console.error('Error generating LinkedIn post:', error);
    
    // Provide more specific error responses
    let statusCode = 500;
    let errorMessage = 'Failed to generate LinkedIn post';
    let details = error instanceof Error ? error.message : 'Unknown error';

    if (error instanceof Error) {
      if (error.message.includes('Mastra server is not available')) {
        statusCode = 503;
        errorMessage = 'Mastra server is not available';
      } else if (error.message.includes('workflow not found')) {
        statusCode = 404;
        errorMessage = 'Content generation workflow not found';
      } else if (error.message.includes('Cannot connect')) {
        statusCode = 503;
        errorMessage = 'Cannot connect to Mastra server';
      }
    }

    return c.json(
      { 
        error: errorMessage,
        details: details,
        suggestion: 'Please check the Mastra server configuration and ensure the contentGenerationWorkflow is registered'
      }
    );
  }
});

export default generate; 