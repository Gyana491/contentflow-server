# LinkedIn API Routes

This document describes the LinkedIn API routes available in the Hono.js server.

## OAuth Routes

### GET /api/auth/linkedin/authorize
Get the LinkedIn OAuth authorization URL.

**Response:**
```json
{
  "authUrl": "https://www.linkedin.com/oauth/v2/authorization?..."
}
```

### POST /api/auth/linkedin/token
Exchange authorization code for access token.

**Request Body:**
```json
{
  "code": "authorization_code",
  "state": "csrf_token"
}
```

**Response:**
```json
{
  "access_token": "access_token_here",
  "expires_in": 3600,
  "refresh_token": "refresh_token_here",
  "scope": "openid profile w_member_social email"
}
```

### POST /api/auth/linkedin/refresh
Refresh access token using refresh token.

**Request Body:**
```json
{
  "refreshToken": "refresh_token_here"
}
```

**Response:**
```json
{
  "access_token": "new_access_token_here",
  "expires_in": 3600,
  "refresh_token": "new_refresh_token_here",
  "scope": "openid profile w_member_social email"
}
```

### POST /api/auth/linkedin/profile
Get LinkedIn profile using access token.

**Request Body:**
```json
{
  "accessToken": "access_token_here"
}
```

**Response:**
```json
{
  "id": "user_id",
  "firstName": "John",
  "lastName": "Doe",
  "name": "John Doe",
  "email": "john.doe@example.com",
  "emailVerified": true,
  "profilePicture": "https://...",
  "locale": "en_US"
}
```

## Content Publishing Routes

### POST /api/linkedin/publish
Publish a text-only post to LinkedIn.

**Request Body:**
```json
{
  "accessToken": "access_token_here",
  "postData": {
    "author": "urn:li:person:user_id",
    "lifecycleState": "PUBLISHED",
    "specificContent": {
      "com.linkedin.ugc.ShareContent": {
        "shareCommentary": {
          "text": "Your post content here"
        },
        "shareMediaCategory": "NONE"
      }
    },
    "visibility": {
      "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
    }
  }
}
```

**Response:**
```json
{
  "success": true,
  "postId": "post_id_here",
  "message": "Post published successfully"
}
```

### POST /api/linkedin/publish-with-image
Publish a post with image to LinkedIn.

**Request Body:** (FormData)
- `linkedInAuthId`: LinkedIn auth ID from database
- `userId`: User ID
- `content`: Post text content
- `imageFile`: Image file to upload
- `contentType`: Content type (article, trend, news, tutorial)
- `tone`: Tone (professional, casual, inspiring, informative)
- `hashtags`: JSON string of hashtags array

**Response:**
```json
{
  "success": true,
  "postId": "post_id_here",
  "databasePostId": "database_post_id",
  "message": "Post published successfully and saved to database",
  "hasImage": true,
  "imageAssetUrn": "urn:li:digitalmediaAsset:...",
  "imageUrl": "linkedin://asset/..."
}
```

### POST /api/linkedin/schedule
Schedule a text-only post to LinkedIn.

**Request Body:**
```json
{
  "linkedInAuthId": "linkedin_auth_id",
  "userId": "user_id",
  "content": "Post content",
  "contentType": "article",
  "tone": "professional",
  "hashtags": "[]",
  "scheduledAt": "2024-01-01T10:00:00.000Z",
  "timezone": "UTC"
}
```

**Response:**
```json
{
  "success": true,
  "databasePostId": "database_post_id",
  "scheduledPostId": "scheduled_post_id",
  "message": "Post scheduled successfully and saved to database",
  "scheduledAt": "2024-01-01T10:00:00.000Z",
  "hasImage": false
}
```

### POST /api/linkedin/schedule-with-image
Schedule a post with image to LinkedIn.

**Request Body:** (FormData)
- `linkedInAuthId`: LinkedIn auth ID from database
- `userId`: User ID
- `content`: Post text content
- `imageFile`: Image file to upload
- `contentType`: Content type (article, trend, news, tutorial)
- `tone`: Tone (professional, casual, inspiring, informative)
- `hashtags`: JSON string of hashtags array
- `scheduledAt`: ISO date string for scheduled time
- `timezone`: Timezone string

**Response:**
```json
{
  "success": true,
  "databasePostId": "database_post_id",
  "scheduledPostId": "scheduled_post_id",
  "message": "Post with image scheduled successfully and saved to database",
  "scheduledAt": "2024-01-01T10:00:00.000Z",
  "hasImage": true,
  "imageAssetUrn": "urn:li:digitalmediaAsset:...",
  "imageUrl": "linkedin://asset/..."
}
```

## Profile and Content Retrieval Routes

### GET /api/linkedin/profile
Get LinkedIn profile information.

**Query Parameters:**
- `accessToken`: LinkedIn access token

**Response:**
```json
{
  "success": true,
  "profile": {
    "id": "user_id",
    "firstName": "John",
    "lastName": "Doe",
    "headline": "Software Engineer",
    "vanityName": "johndoe",
    "profilePicture": "https://...",
    "geoLocation": {...}
  }
}
```

### GET /api/linkedin/posts
Get LinkedIn posts for a user.

**Query Parameters:**
- `accessToken`: LinkedIn access token
- `authorId`: LinkedIn user ID

**Response:**
```json
{
  "success": true,
  "posts": {
    "elements": [...]
  }
}
```

### GET /api/linkedin/user-posts
Get user's posts from database.

**Query Parameters:**
- `linkedInAuthId`: LinkedIn auth ID

**Response:**
```json
{
  "success": true,
  "posts": [
    {
      "id": "post_id",
      "content": "Post content",
      "status": "PUBLISHED",
      "isPublished": true,
      "publishedAt": "2024-01-01T10:00:00.000Z",
      "linkedInPostId": "linkedin_post_id",
      "linkedInUrl": "https://www.linkedin.com/feed/update/...",
      "scheduledPost": {
        "id": "scheduled_post_id",
        "scheduledAt": "2024-01-01T10:00:00.000Z",
        "timezone": "UTC",
        "status": "PUBLISHED"
      }
    }
  ]
}
```

### GET /api/linkedin/scheduler-status
Get the status of the cron scheduler service.

**Response:**
```json
{
  "success": true,
  "scheduler": {
    "isRunning": true,
    "lastRunTime": "2024-01-01T10:00:00.000Z",
    "totalPostsProcessed": 5,
    "totalPostsPublished": 4,
    "totalPostsFailed": 1,
    "nextRunTime": "2024-01-01T10:01:00.000Z",
    "stats": {
      "totalPostsProcessed": 5,
      "totalPostsPublished": 4,
      "totalPostsFailed": 1,
      "successRate": 80.0
    }
  }
}
```

### POST /api/linkedin/trigger-scheduler
Manually trigger the cron scheduler service (for testing).

**Response:**
```json
{
  "success": true,
  "message": "Cron scheduler triggered successfully"
}
```

### GET /api/linkedin/scheduler-stats
Get statistics from the cron scheduler service.

**Response:**
```json
{
  "success": true,
  "stats": {
    "totalPostsProcessed": 5,
    "totalPostsPublished": 4,
    "totalPostsFailed": 1,
    "successRate": 80.0
  }
}
```

## Environment Variables

Make sure to set the following environment variables:

```env
LINKEDIN_CLIENT_ID=your_linkedin_client_id
LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
LINKEDIN_REDIRECT_URI=https://localhost:3000/auth/callback/linkedin
```

## Error Handling

All routes return consistent error responses:

```json
{
  "error": "Error message",
  "details": "Additional error details (if available)"
}
```

## Usage Examples

### 1. OAuth Flow
1. Call `/api/auth/linkedin/authorize` to get the authorization URL
2. Redirect user to the authorization URL
3. User authorizes and gets redirected back with a code
4. Call `/api/auth/linkedin/token` with the code to get access token
5. Use the access token for API calls

### 2. Publishing Content
1. Get user's LinkedIn profile using `/api/linkedin/profile`
2. Use the profile ID to create the author URN: `urn:li:person:${profile.id}`
3. Call `/api/linkedin/publish` or `/api/linkedin/publish-with-image` with the post data

### 3. Token Refresh
When the access token expires, use `/api/auth/linkedin/refresh` with the refresh token to get a new access token. 