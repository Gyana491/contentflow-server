import { Hono } from 'hono';
import { requireAuth, AuthContext } from '../middleware/auth';
import prisma from '../lib/prisma';

const posts = new Hono();

// Test cron scheduler functionality
posts.get('/test-scheduler', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    const { CronSchedulerService } = await import('../services/cron-scheduler-service');
    const scheduler = CronSchedulerService.getInstance();

    // Get scheduler status
    const status = scheduler.getStatus();
    const stats = scheduler.getStats();

    // Test creating a scheduled post for immediate publishing
    const testPost = await prisma.post.create({
      data: {
        userId: c.user.id,
        content: 'Test post for cron scheduler verification - ' + new Date().toISOString(),
        hashtags: ['#test', '#cron', '#scheduler'],
        contentType: 'ARTICLE',
        tone: 'PROFESSIONAL',
        status: 'SCHEDULED',
        isPublished: false,
        scheduledPost: {
          create: {
            userId: c.user.id,
            scheduledAt: new Date(Date.now() - 60000), // 1 minute ago
            timezone: 'UTC',
            status: 'PENDING'
          }
        }
      },
      include: {
        scheduledPost: true
      }
    });

    // Trigger the scheduler to process the test post
    await scheduler.triggerProcessing();

    // Get updated stats
    const updatedStats = scheduler.getStats();

    // Clean up the test post
    await prisma.post.delete({
      where: { id: testPost.id }
    });

    return c.json({
      success: true,
      message: 'Cron scheduler test completed',
      scheduler: {
        status,
        stats: updatedStats,
        testPostCreated: true,
        testPostProcessed: true
      }
    });

  } catch (error) {
    console.error('Cron scheduler test error:', error);
    
    return c.json({ 
      error: 'Cron scheduler test failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Test database connection and schema
posts.get('/test-db', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    // Test database connection
    const user = await prisma.user.findUnique({
      where: { id: c.user.id }
    });

    if (!user) {
      return c.json({ error: 'User not found in database' }, 404);
    }

    // Test creating a simple post
    const testPost = await prisma.post.create({
      data: {
        userId: c.user.id,
        content: 'Test post for database verification',
        hashtags: ['#test', '#database'],
        contentType: 'ARTICLE',
        tone: 'PROFESSIONAL',
        status: 'DRAFT',
        isPublished: false
      }
    });

    // Clean up the test post
    await prisma.post.delete({
      where: { id: testPost.id }
    });

    return c.json({
      success: true,
      message: 'Database connection and schema are working correctly',
      user: {
        id: user.id,
        email: user.email
      },
      testPostCreated: true
    });

  } catch (error) {
    console.error('Database test error:', error);
    
    return c.json({ 
      error: 'Database test failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Create a test post (for debugging)
posts.post('/', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    const body = await c.req.json();
    const { content, contentType, tone, hashtags } = body;

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = (contentType || 'article').toUpperCase() as any;
    const toneUpper = (tone || 'professional').toUpperCase() as any;

    // Create a test post in database
    const post = await prisma.post.create({
      data: {
        userId: c.user.id,
        content: content || 'Test post content',
        hashtags: hashtags || ['#test'],
        contentType: contentTypeUpper,
        tone: toneUpper,
        status: 'DRAFT',
        isPublished: false
      },
      include: {
        scheduledPost: true
      }
    });

    return c.json({
      success: true,
      post: post
    });

  } catch (error) {
    console.error('Create test post error:', error);
    
    return c.json({ 
      error: 'Failed to create test post',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Get user's posts
posts.get('/user', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    console.log('Fetching posts for user:', c.user.id);

    // Get user's posts from database
    const posts = await prisma.post.findMany({
      where: {
        userId: c.user.id
      },
      include: {
        scheduledPost: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    console.log(`Found ${posts.length} posts for user ${c.user.id}`);

    return c.json({
      success: true,
      posts: posts
    });

  } catch (error) {
    console.error('Get user posts error:', error);
    
    return c.json({ 
      error: 'Failed to fetch user posts',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Get a specific post by ID
posts.get('/:id', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    const postId = c.req.param('id');

    const post = await prisma.post.findFirst({
      where: {
        id: postId,
        userId: c.user.id
      },
      include: {
        scheduledPost: true
      }
    });

    if (!post) {
      return c.json({ error: 'Post not found' }, 404);
    }

    return c.json({
      success: true,
      post: post
    });

  } catch (error) {
    console.error('Get post error:', error);
    
    return c.json({ 
      error: 'Failed to fetch post',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Update a post
posts.put('/:id', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    const postId = c.req.param('id');
    const body = await c.req.json();
    const { content, title, hashtags, contentType, tone } = body;

    const post = await prisma.post.findFirst({
      where: {
        id: postId,
        userId: c.user.id
      }
    });

    if (!post) {
      return c.json({ error: 'Post not found' }, 404);
    }

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = contentType ? contentType.toUpperCase() as any : post.contentType;
    const toneUpper = tone ? tone.toUpperCase() as any : post.tone;

    const updatedPost = await prisma.post.update({
      where: {
        id: postId
      },
      data: {
        content: content || post.content,
        title: title || post.title,
        hashtags: hashtags || post.hashtags,
        contentType: contentTypeUpper,
        tone: toneUpper,
        updatedAt: new Date()
      },
      include: {
        scheduledPost: true
      }
    });

    return c.json({
      success: true,
      post: updatedPost
    });

  } catch (error) {
    console.error('Update post error:', error);
    
    return c.json({ 
      error: 'Failed to update post',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

// Delete a post
posts.delete('/:id', requireAuth, async (c: AuthContext) => {
  try {
    if (!c.user) {
      return c.json({ error: 'User authentication required' }, 401);
    }

    const postId = c.req.param('id');

    const post = await prisma.post.findFirst({
      where: {
        id: postId,
        userId: c.user.id
      }
    });

    if (!post) {
      return c.json({ error: 'Post not found' }, 404);
    }

    await prisma.post.delete({
      where: {
        id: postId
      }
    });

    return c.json({
      success: true,
      message: 'Post deleted successfully'
    });

  } catch (error) {
    console.error('Delete post error:', error);
    
    return c.json({ 
      error: 'Failed to delete post',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500);
  }
});

export default posts; 