import { Hono } from 'hono';
import prisma from '../lib/prisma';
import {
  createLinkedInPost,
  registerImageUpload,
  uploadImageToLinkedIn,
  getLinkedInProfile,
  LinkedInApiError
} from '../services/linkedin-api';

const linkedin = new Hono();

// Publish LinkedIn post (text only)
linkedin.post('/publish', async (c) => {
  try {
    const body = await c.req.json();
    const { linkedInAuthId, postData, content, contentType, tone, hashtags } = body;

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    if (!postData) {
      return c.json({ error: 'Post data is required' }, 400);
    }

    // Get LinkedIn auth record from database
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId },
      include: { user: true }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    // Create the post using LinkedIn API
    const result = await createLinkedInPost(linkedInAuth.accessToken, postData);

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = (contentType || 'article').toUpperCase() as any;
    const toneUpper = (tone || 'professional').toUpperCase() as any;
    
    console.log('Converted enum values:', {
      contentType: contentTypeUpper,
      tone: toneUpper
    });

    // Save the post to database
    const savedPost = await prisma.post.create({
      data: {
        userId: linkedInAuth.userId,
        content: content || postData.specificContent['com.linkedin.ugc.ShareContent'].shareCommentary.text,
        hashtags: hashtags || [],
        contentType: contentTypeUpper,
        tone: toneUpper,
        status: 'PUBLISHED',
        isPublished: true,
        publishedAt: new Date(),
        linkedInPostId: result.id,
        linkedInUrl: `https://www.linkedin.com/feed/update/${result.id}/`
      }
    });

    console.log('Post saved to database with user ID:', linkedInAuth.userId);

    return c.json({
      success: true,
      postId: result.id,
      databasePostId: savedPost.id,
      message: 'Post published successfully and saved to database'
    });

  } catch (error) {
    console.error('LinkedIn publish error:', error);
    
    if (error instanceof LinkedInApiError) {
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      }, 500);
    }

    return c.json(
      { error: 'Failed to publish post to LinkedIn' },
      500
    );
  }
});

// Publish LinkedIn post with image
linkedin.post('/publish-with-image', async (c) => {
  try {
    console.log('=== LinkedIn Publish with Image - Starting Process ===');
    
    const formData = await c.req.formData();
    const linkedInAuthId = formData.get('linkedInAuthId') as string;
    const userId = formData.get('userId') as string; // Get user ID from frontend
    const content = formData.get('content') as string;
    const imageFile = formData.get('imageFile') as File;
    const contentType = formData.get('contentType') as string;
    const tone = formData.get('tone') as string;
    const hashtags = formData.get('hashtags') as string;

    console.log('Form data received:', {
      linkedInAuthId: linkedInAuthId ? 'present' : 'missing',
      userId: userId ? 'present' : 'missing',
      contentLength: content?.length || 0,
      hasImageFile: !!imageFile,
      imageFileName: imageFile?.name,
      imageFileSize: imageFile?.size,
      contentType,
      tone,
      hashtags: hashtags ? 'present' : 'missing'
    });

    if (!linkedInAuthId) {
      console.error('LinkedIn auth ID is missing');
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    if (!content) {
      console.error('Post content is missing');
      return c.json({ error: 'Post content is required' }, 400);
    }

    // Get LinkedIn auth record from database
    console.log('Fetching LinkedIn auth record from database...');
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId },
      include: { user: true }
    });

    if (!linkedInAuth) {
      console.error('LinkedIn connection not found in database');
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    console.log('LinkedIn auth found for user:', linkedInAuth.user.email);
    console.log('LinkedIn auth user ID:', linkedInAuth.userId);
    console.log('Frontend user ID:', userId);
    
    // Validate that the user ID matches
    if (userId && userId !== linkedInAuth.userId) {
      console.error('User ID mismatch:', { frontendUserId: userId, linkedInAuthUserId: linkedInAuth.userId });
      return c.json({ error: 'User ID mismatch. Please reconnect your LinkedIn account.' }, 403);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      console.error('LinkedIn token has expired');
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    console.log('LinkedIn token is valid, expires at:', expiresAt);

    // Get the user's LinkedIn profile to get the author URN
    console.log('Fetching LinkedIn profile to get author URN...');
    const profile = await getLinkedInProfile(linkedInAuth.accessToken);
    const authorUrn = `urn:li:person:${profile.sub}`;
    console.log('Author URN:', authorUrn);

    let mediaAsset = null;
    let imageAssetUrn = null;
    let imageUrl = null;

    // If there's an image, upload it first
    if (imageFile) {
      console.log('=== Image Upload Process Starting ===');
      console.log('Image file details:', {
        name: imageFile.name,
        size: imageFile.size,
        type: imageFile.type
      });

      try {
        // Step 1: Register the image upload
        console.log('Step 1: Registering image upload with LinkedIn...');
        const registerResponse = await registerImageUpload(linkedInAuth.accessToken, authorUrn);
        console.log('Image upload registration response:', {
          asset: registerResponse.value.asset,
          uploadUrl: registerResponse.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl ? 'present' : 'missing'
        });

        const uploadUrl = registerResponse.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl;
        imageAssetUrn = registerResponse.value.asset;

        // Step 2: Upload the image binary
        console.log('Step 2: Uploading image binary to LinkedIn...');
        const uploadResponse = await uploadImageToLinkedIn(uploadUrl, imageFile, linkedInAuth.accessToken);
        console.log('Image upload completed successfully');

        mediaAsset = imageAssetUrn;
        
        // Generate a public URL for the image (LinkedIn doesn't provide direct URLs, but we can construct one)
        // Note: LinkedIn doesn't provide direct public URLs for uploaded images
        // We'll store the asset URN for reference
        imageUrl = `linkedin://asset/${imageAssetUrn}`;
        
        console.log('Image upload process completed:', {
          assetUrn: imageAssetUrn,
          imageUrl: imageUrl
        });

      } catch (imageError) {
        console.error('Image upload failed:', imageError);
        console.log('Continuing with text-only post...');
        // Continue with text-only post if image upload fails
      }
    } else {
      console.log('No image file provided, proceeding with text-only post');
    }

    // Prepare the post data
    console.log('Preparing LinkedIn post payload...');
    const postPayload = {
      author: authorUrn,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: {
            text: content
          },
          shareMediaCategory: mediaAsset ? "IMAGE" : "NONE",
          ...(mediaAsset && {
            media: [
              {
                status: "READY",
                media: mediaAsset,
                title: {
                  text: "LinkedIn Post Image"
                }
              }
            ]
          })
        }
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
      }
    };

    console.log('Post payload prepared:', {
      hasImage: !!mediaAsset,
      contentLength: content.length,
      shareMediaCategory: postPayload.specificContent["com.linkedin.ugc.ShareContent"].shareMediaCategory
    });

    // Create the post
    console.log('Creating LinkedIn post...');
    const result = await createLinkedInPost(linkedInAuth.accessToken, postPayload);
    console.log('LinkedIn post created successfully:', {
      postId: result.id,
      activity: result.activity
    });

    // Parse hashtags from string to array
    const hashtagsArray = hashtags ? JSON.parse(hashtags) : [];
    console.log('Parsed hashtags:', hashtagsArray);

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = (contentType || 'article').toUpperCase() as any;
    const toneUpper = (tone || 'professional').toUpperCase() as any;
    
    console.log('Converted enum values:', {
      contentType: contentTypeUpper,
      tone: toneUpper
    });

    // Save the post to database with image data
    console.log('Saving post to database with image data...');
    const savedPost = await prisma.post.create({
      data: {
        userId: linkedInAuth.userId,
        content: content,
        hashtags: hashtagsArray,
        contentType: contentTypeUpper,
        tone: toneUpper,
        status: 'PUBLISHED',
        isPublished: true,
        publishedAt: new Date(),
        linkedInPostId: result.id,
        linkedInUrl: `https://www.linkedin.com/feed/update/${result.id}/`,
        // Image data
        imageUrl: imageUrl,
        imageAssetUrn: imageAssetUrn,
        imageTitle: imageFile?.name || null,
        imageDescription: `Image uploaded for LinkedIn post: ${result.id}`
      }
    });

    console.log('Post with image saved to database with user ID:', linkedInAuth.userId);

    console.log('Post saved to database:', {
      databasePostId: savedPost.id,
      linkedInPostId: savedPost.linkedInPostId,
      hasImage: !!savedPost.imageUrl,
      imageAssetUrn: savedPost.imageAssetUrn
    });
    
    console.log('=== LinkedIn Publish with Image - Process Completed Successfully ===');
    
    return c.json({ 
      success: true, 
      postId: result.id, 
      databasePostId: savedPost.id,
      message: 'Post published successfully and saved to database',
      hasImage: !!mediaAsset,
      imageAssetUrn: imageAssetUrn,
      imageUrl: imageUrl
    });

  } catch (error) {
    console.error('=== LinkedIn Publish with Image - Process Failed ===');
    console.error('Error details:', error);
    
    if (error instanceof LinkedInApiError) {
      console.error('LinkedIn API error:', {
        message: error.message,
        status: error.status,
        code: error.code
      });
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      });
    }

    console.error('General error:', error instanceof Error ? error.message : 'Unknown error');
    return c.json({ 
      error: 'Failed to publish post to LinkedIn',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get LinkedIn profile
linkedin.get('/profile', async (c) => {
  try {
    const linkedInAuthId = c.req.query('linkedInAuthId');

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    // Get LinkedIn auth record from database
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    const profile = await getLinkedInProfile(linkedInAuth.accessToken);
    
    return c.json({
      success: true,
      profile
    });

  } catch (error) {
    console.error('LinkedIn profile error:', error);
    
    if (error instanceof LinkedInApiError) {
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      });
    }

    return c.json({ 
      error: 'Failed to fetch LinkedIn profile',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get LinkedIn posts
linkedin.get('/posts', async (c) => {
  try {
    const linkedInAuthId = c.req.query('linkedInAuthId');
    const authorId = c.req.query('authorId');

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    if (!authorId) {
      return c.json({ error: 'Author ID is required' }, 400);
    }

    // Get LinkedIn auth record from database
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    const { getLinkedInPosts } = await import('../services/linkedin-api');
    const posts = await getLinkedInPosts(linkedInAuth.accessToken, authorId);
    
    return c.json({
      success: true,
      posts
    });

  } catch (error) {
    console.error('LinkedIn posts error:', error);
    
    if (error instanceof LinkedInApiError) {
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      });
    }

    return c.json({ 
      error: 'Failed to fetch LinkedIn posts',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Schedule LinkedIn post (text only)
linkedin.post('/schedule', async (c) => {
  try {
    console.log('=== LinkedIn Schedule Post - Starting Process ===');
    
    const body = await c.req.json();
    const { linkedInAuthId, userId, content, contentType, tone, hashtags, scheduledAt, timezone, imageUrl, imageAssetUrn, imageTitle, imageDescription } = body;

    console.log('Schedule request data:', {
      linkedInAuthId: linkedInAuthId ? 'present' : 'missing',
      userId: userId ? 'present' : 'missing',
      contentLength: content?.length || 0,
      hasImageData: !!(imageUrl || imageAssetUrn),
      scheduledAt,
      timezone
    });

    if (!linkedInAuthId) {
      console.error('LinkedIn auth ID is missing');
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    if (!content) {
      console.error('Post content is missing');
      return c.json({ error: 'Post content is required' }, 400);
    }

    if (!scheduledAt) {
      console.error('Scheduled time is missing');
      return c.json({ error: 'Scheduled time is required' }, 400);
    }

    // Get LinkedIn auth record from database
    console.log('Fetching LinkedIn auth record from database...');
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId },
      include: { user: true }
    });

    if (!linkedInAuth) {
      console.error('LinkedIn connection not found in database');
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    console.log('LinkedIn auth found for user:', linkedInAuth.user.email);
    console.log('LinkedIn auth user ID:', linkedInAuth.userId);
    console.log('Frontend user ID:', userId);
    
    // Validate that the user ID matches
    if (userId && userId !== linkedInAuth.userId) {
      console.error('User ID mismatch:', { frontendUserId: userId, linkedInAuthUserId: linkedInAuth.userId });
      return c.json({ error: 'User ID mismatch. Please reconnect your LinkedIn account.' }, 403);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      console.error('LinkedIn token has expired');
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    console.log('LinkedIn token is valid, expires at:', expiresAt);

    // Parse hashtags from string to array
    const hashtagsArray = hashtags ? JSON.parse(hashtags) : [];
    console.log('Parsed hashtags:', hashtagsArray);

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = (contentType || 'article').toUpperCase() as any;
    const toneUpper = (tone || 'professional').toUpperCase() as any;
    
    console.log('Converted enum values:', {
      contentType: contentTypeUpper,
      tone: toneUpper
    });

    // Create the post in database as scheduled with image data
    console.log('Creating scheduled post in database with image data...');
    const savedPost = await prisma.post.create({
      data: {
        userId: linkedInAuth.userId,
        content: content,
        hashtags: hashtagsArray,
        contentType: contentTypeUpper,
        tone: toneUpper,
        status: 'SCHEDULED',
        isPublished: false,
        // Image data for scheduled posts
        imageUrl: imageUrl || null,
        imageAssetUrn: imageAssetUrn || null,
        imageTitle: imageTitle || null,
        imageDescription: imageDescription || null,
        scheduledPost: {
          create: {
            userId: linkedInAuth.userId,
            scheduledAt: new Date(scheduledAt),
            timezone: timezone || 'UTC',
            status: 'PENDING'
          }
        }
      },
      include: {
        scheduledPost: true
      }
    });

    console.log('Scheduled post saved to database with user ID:', linkedInAuth.userId);

    console.log('Scheduled post saved to database:', {
      databasePostId: savedPost.id,
      scheduledPostId: savedPost.scheduledPost?.id,
      hasImage: !!(savedPost.imageUrl || savedPost.imageAssetUrn),
      scheduledAt: savedPost.scheduledPost?.scheduledAt
    });

    console.log('=== LinkedIn Schedule Post - Process Completed Successfully ===');

    return c.json({
      success: true,
      databasePostId: savedPost.id,
      scheduledPostId: savedPost.scheduledPost?.id,
      message: 'Post scheduled successfully and saved to database',
      scheduledAt: scheduledAt,
      hasImage: !!(imageUrl || imageAssetUrn)
    });

  } catch (error) {
    console.error('=== LinkedIn Schedule Post - Process Failed ===');
    console.error('Error details:', error);
    
    if (error instanceof LinkedInApiError) {
      console.error('LinkedIn API error:', {
        message: error.message,
        status: error.status,
        code: error.code
      });
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      });
    }

    console.error('General error:', error instanceof Error ? error.message : 'Unknown error');
    return c.json({ 
      error: 'Failed to schedule post',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Schedule LinkedIn post with image
linkedin.post('/schedule-with-image', async (c) => {
  try {
    console.log('=== LinkedIn Schedule with Image - Starting Process ===');
    
    const formData = await c.req.formData();
    const linkedInAuthId = formData.get('linkedInAuthId') as string;
    const userId = formData.get('userId') as string;
    const content = formData.get('content') as string;
    const imageFile = formData.get('imageFile') as File;
    const contentType = formData.get('contentType') as string;
    const tone = formData.get('tone') as string;
    const hashtags = formData.get('hashtags') as string;
    const scheduledAt = formData.get('scheduledAt') as string;
    const timezone = formData.get('timezone') as string;

    console.log('Form data received:', {
      linkedInAuthId: linkedInAuthId ? 'present' : 'missing',
      userId: userId ? 'present' : 'missing',
      contentLength: content?.length || 0,
      hasImageFile: !!imageFile,
      imageFileName: imageFile?.name,
      imageFileSize: imageFile?.size,
      contentType,
      tone,
      hashtags: hashtags ? 'present' : 'missing',
      scheduledAt,
      timezone
    });

    if (!linkedInAuthId) {
      console.error('LinkedIn auth ID is missing');
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    if (!content) {
      console.error('Post content is missing');
      return c.json({ error: 'Post content is required' }, 400);
    }

    if (!scheduledAt) {
      console.error('Scheduled time is missing');
      return c.json({ error: 'Scheduled time is required' }, 400);
    }

    // Get LinkedIn auth record from database
    console.log('Fetching LinkedIn auth record from database...');
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId },
      include: { user: true }
    });

    if (!linkedInAuth) {
      console.error('LinkedIn connection not found in database');
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    console.log('LinkedIn auth found for user:', linkedInAuth.user.email);
    console.log('LinkedIn auth user ID:', linkedInAuth.userId);
    console.log('Frontend user ID:', userId);
    
    // Validate that the user ID matches
    if (userId && userId !== linkedInAuth.userId) {
      console.error('User ID mismatch:', { frontendUserId: userId, linkedInAuthUserId: linkedInAuth.userId });
      return c.json({ error: 'User ID mismatch. Please reconnect your LinkedIn account.' }, 403);
    }

    // Check if token is expired
    const lastRefreshed = new Date(linkedInAuth.lastRefreshed);
    const expiresAt = new Date(lastRefreshed.getTime() + linkedInAuth.expiresIn * 1000);
    if (new Date() >= expiresAt) {
      console.error('LinkedIn token has expired');
      return c.json({ error: 'LinkedIn token has expired. Please reconnect your account.' }, 401);
    }

    console.log('LinkedIn token is valid, expires at:', expiresAt);

    // Get the user's LinkedIn profile to get the author URN
    console.log('Fetching LinkedIn profile to get author URN...');
    const profile = await getLinkedInProfile(linkedInAuth.accessToken);
    const authorUrn = `urn:li:person:${profile.sub}`;
    console.log('Author URN:', authorUrn);

    let mediaAsset = null;
    let imageAssetUrn = null;
    let imageUrl = null;

    // If there's an image, upload it first
    if (imageFile) {
      console.log('=== Image Upload Process Starting ===');
      console.log('Image file details:', {
        name: imageFile.name,
        size: imageFile.size,
        type: imageFile.type
      });

      try {
        // Step 1: Register the image upload
        console.log('Step 1: Registering image upload with LinkedIn...');
        const registerResponse = await registerImageUpload(linkedInAuth.accessToken, authorUrn);
        console.log('Image upload registration response:', {
          asset: registerResponse.value.asset,
          uploadUrl: registerResponse.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl ? 'present' : 'missing'
        });

        const uploadUrl = registerResponse.value.uploadMechanism['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest'].uploadUrl;
        imageAssetUrn = registerResponse.value.asset;

        // Step 2: Upload the image binary
        console.log('Step 2: Uploading image binary to LinkedIn...');
        const uploadResponse = await uploadImageToLinkedIn(uploadUrl, imageFile, linkedInAuth.accessToken);
        console.log('Image upload completed successfully');

        mediaAsset = imageAssetUrn;
        
        // Generate a public URL for the image (LinkedIn doesn't provide direct URLs, but we can construct one)
        // Note: LinkedIn doesn't provide direct public URLs for uploaded images
        // We'll store the asset URN for reference
        imageUrl = `linkedin://asset/${imageAssetUrn}`;
        
        console.log('Image upload process completed:', {
          assetUrn: imageAssetUrn,
          imageUrl: imageUrl
        });

      } catch (imageError) {
        console.error('Image upload failed:', imageError);
        console.log('Continuing with text-only scheduled post...');
        // Continue with text-only post if image upload fails
      }
    } else {
      console.log('No image file provided, proceeding with text-only scheduled post');
    }

    // Parse hashtags from string to array
    const hashtagsArray = hashtags ? JSON.parse(hashtags) : [];
    console.log('Parsed hashtags:', hashtagsArray);

    // Convert enum values to uppercase to match database schema
    const contentTypeUpper = (contentType || 'article').toUpperCase() as any;
    const toneUpper = (tone || 'professional').toUpperCase() as any;
    
    console.log('Converted enum values:', {
      contentType: contentTypeUpper,
      tone: toneUpper
    });

    // Create the post in database as scheduled with image data
    console.log('Creating scheduled post in database with image data...');
    const savedPost = await prisma.post.create({
      data: {
        userId: linkedInAuth.userId,
        content: content,
        hashtags: hashtagsArray,
        contentType: contentTypeUpper,
        tone: toneUpper,
        status: 'SCHEDULED',
        isPublished: false,
        // Image data for scheduled posts
        imageUrl: imageUrl,
        imageAssetUrn: imageAssetUrn,
        imageTitle: imageFile?.name || null,
        imageDescription: `Image uploaded for scheduled LinkedIn post`,
        scheduledPost: {
          create: {
            userId: linkedInAuth.userId,
            scheduledAt: new Date(scheduledAt),
            timezone: timezone || 'UTC',
            status: 'PENDING'
          }
        }
      },
      include: {
        scheduledPost: true
      }
    });

    console.log('Scheduled post with image saved to database with user ID:', linkedInAuth.userId);

    console.log('Scheduled post saved to database:', {
      databasePostId: savedPost.id,
      scheduledPostId: savedPost.scheduledPost?.id,
      hasImage: !!savedPost.imageUrl,
      imageAssetUrn: savedPost.imageAssetUrn,
      scheduledAt: savedPost.scheduledPost?.scheduledAt
    });

    console.log('=== LinkedIn Schedule with Image - Process Completed Successfully ===');

    return c.json({
      success: true,
      databasePostId: savedPost.id,
      scheduledPostId: savedPost.scheduledPost?.id,
      message: 'Post with image scheduled successfully and saved to database',
      scheduledAt: scheduledAt,
      hasImage: !!mediaAsset,
      imageAssetUrn: imageAssetUrn,
      imageUrl: imageUrl
    });

  } catch (error) {
    console.error('=== LinkedIn Schedule with Image - Process Failed ===');
    console.error('Error details:', error);
    
    if (error instanceof LinkedInApiError) {
      console.error('LinkedIn API error:', {
        message: error.message,
        status: error.status,
        code: error.code
      });
      return c.json({ 
        error: 'LinkedIn API error',
        details: error.message 
      });
    }

    console.error('General error:', error instanceof Error ? error.message : 'Unknown error');
    return c.json({ 
      error: 'Failed to schedule post with image',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get user's posts from database
linkedin.get('/user-posts', async (c) => {
  try {
    const linkedInAuthId = c.req.query('linkedInAuthId');

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn auth ID is required' }, 400);
    }

    // Get LinkedIn auth record from database
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' }, 404);
    }

    // Get user's posts from database
    const posts = await prisma.post.findMany({
      where: {
        userId: linkedInAuth.userId
      },
      include: {
        scheduledPost: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    return c.json({
      success: true,
      posts: posts
    });

  } catch (error) {
    console.error('Get user posts error:', error);
    
    return c.json({ 
      error: 'Failed to fetch user posts',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get cron scheduler status
linkedin.get('/scheduler-status', async (c) => {
  try {
    const { CronSchedulerService } = await import('../services/cron-scheduler-service');
    const scheduler = CronSchedulerService.getInstance();
    
    const status = scheduler.getStatus();
    const stats = scheduler.getStats();
    
    return c.json({
      success: true,
      scheduler: {
        ...status,
        stats
      }
    });

  } catch (error) {
    console.error('Scheduler status error:', error);
    
    return c.json({ 
      error: 'Failed to get scheduler status',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Manual trigger for cron scheduler (for testing)
linkedin.post('/trigger-scheduler', async (c) => {
  try {
    const { CronSchedulerService } = await import('../services/cron-scheduler-service');
    const scheduler = CronSchedulerService.getInstance();
    
    // Manually trigger the scheduler
    await scheduler.triggerProcessing();
    
    return c.json({
      success: true,
      message: 'Cron scheduler triggered successfully'
    });

  } catch (error) {
    console.error('Cron scheduler trigger error:', error);
    
    return c.json({ 
      error: 'Failed to trigger cron scheduler',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get scheduler statistics
linkedin.get('/scheduler-stats', async (c) => {
  try {
    const { CronSchedulerService } = await import('../services/cron-scheduler-service');
    const scheduler = CronSchedulerService.getInstance();
    
    const stats = scheduler.getStats();
    
    return c.json({
      success: true,
      stats
    });

  } catch (error) {
    console.error('Scheduler stats error:', error);
    
    return c.json({ 
      error: 'Failed to get scheduler statistics',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default linkedin; 