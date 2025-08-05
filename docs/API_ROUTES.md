# API Routes Documentation

This document describes all the API routes available in the Hono.js server.

## Authentication Routes (`/api/auth`)

### POST /api/auth/register
Register a new user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response:**
```json
{
  "message": "User registered successfully",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "emailVerified": false
  },
  "token": "jwt_token_here"
}
```

### POST /api/auth/login
Login user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "message": "Login successful",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "emailVerified": true
  },
  "token": "jwt_token_here"
}
```

### POST /api/auth/verify-email
Verify email with token.

**Request Body:**
```json
{
  "token": "verification_token"
}
```

### POST /api/auth/forgot-password
Request password reset.

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

### POST /api/auth/reset-password
Reset password with token.

**Request Body:**
```json
{
  "token": "reset_token",
  "password": "new_password"
}
```

### GET /api/auth/me
Get current user profile.

**Headers:**
```
Authorization: Bearer jwt_token_here
```

### POST /api/auth/resend-verification
Resend email verification.

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

## LinkedIn OAuth Routes (`/api/auth/linkedin`)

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

### POST /api/auth/linkedin/profile
Get LinkedIn profile using access token or LinkedIn Auth ID.

**Request Body:**
```json
{
  "accessToken": "access_token_here"
}
```
OR
```json
{
  "linkedInAuthId": "linkedin_auth_id_here"
}
```

**Response:**
```json
{
  "id": "linkedin_user_id",
  "firstName": "John",
  "lastName": "Doe",
  "name": "John Doe",
  "email": "john.doe@example.com",
  "emailVerified": true,
  "profilePicture": "https://example.com/photo.jpg",
  "locale": "en_US",
  "headline": "Software Engineer",
  "industry": "Technology",
  "location": "San Francisco, CA"
}
```

### POST /api/auth/linkedin/complete
Complete LinkedIn OAuth flow and store user and LinkedIn data in database.

**Request Body:**
```json
{
  "accessToken": "access_token_here",
  "profile": {
    "id": "linkedin_user_id",
    "firstName": "John",
    "lastName": "Doe",
    "email": "john.doe@example.com"
  }
}
```

**Response:**
```json
{
  "message": "LinkedIn connection completed successfully",
  "user": {
    "id": "user_id",
    "email": "john.doe@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "emailVerified": true
  },
  "linkedInAuth": {
    "id": "linkedin_auth_id",
    "linkedInId": "linkedin_user_id",
    "firstName": "John",
    "lastName": "Doe",
    "email": "john.doe@example.com",
    "profilePicture": "https://example.com/photo.jpg",
    "connectedAt": "2024-01-15T10:00:00Z",
    "profileFetchedAt": "2024-01-15T10:00:00Z"
  }
}
```

### GET /api/auth/linkedin/status/:linkedInAuthId
Get LinkedIn connection status and profile data.

**Response:**
```json
{
  "isConnected": true,
  "user": {
    "id": "user_id",
    "email": "john.doe@example.com",
    "firstName": "John",
    "lastName": "Doe"
  },
  "linkedInAuth": {
    "id": "linkedin_auth_id",
    "linkedInId": "linkedin_user_id",
    "connectedAt": "2024-01-15T10:00:00Z",
    "profileFetchedAt": "2024-01-15T10:00:00Z",
    "lastRefreshed": "2024-01-15T10:00:00Z"
  },
  "profile": {
    "id": "linkedin_user_id",
    "firstName": "John",
    "lastName": "Doe",
    "email": "john.doe@example.com",
    "profilePicture": "https://example.com/photo.jpg"
  }
}
```

## LinkedIn Content Routes (`/api/linkedin`)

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

### POST /api/linkedin/publish-with-image
Publish a post with image to LinkedIn.

**Request Body:** (FormData)
- `accessToken`: LinkedIn access token
- `content`: Post text content
- `imageFile`: Image file to upload

### GET /api/linkedin/profile
Get LinkedIn profile information.

**Query Parameters:**
- `accessToken`: LinkedIn access token

### GET /api/linkedin/posts
Get LinkedIn posts for a user.

**Query Parameters:**
- `accessToken`: LinkedIn access token
- `authorId`: LinkedIn user ID

## Content Generation Routes (`/api/generate`)

### POST /api/generate
Generate LinkedIn post using Mastra workflows.

**Request Body:**
```json
{
  "topic": "AI in healthcare",
  "contentType": "article",
  "tone": "professional",
  "scheduledTime": "2024-01-15T10:00:00Z"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "linkedinPost": "Generated LinkedIn post content...",
    "hashtags": ["#AI", "#Healthcare", "#Innovation"],
    "topic": "AI in healthcare"
  },
  "runId": "workflow_run_id"
}
```

**Error Response:**
```json
{
  "error": "Mastra server is not available",
  "details": "Connection failed",
  "suggestion": "Please ensure the Mastra server is running on http://localhost:4111"
}
```

## Content Fetching Routes (`/api/fetch-content`)

### POST /api/fetch-content
Fetch and extract text content from a URL.

**Request Body:**
```json
{
  "url": "https://example.com/article"
}
```

**Response:**
```json
{
  "content": "Extracted text content from the webpage...",
  "url": "https://example.com/article"
}
```

**Error Response:**
```json
{
  "error": "Failed to fetch content: 404 Not Found"
}
```

## Environment Variables

Make sure to set the following environment variables:

```env
# Database
DATABASE_URL="your_database_url"

# JWT
JWT_SECRET="your_jwt_secret"

# LinkedIn OAuth
LINKEDIN_CLIENT_ID="your_linkedin_client_id"
LINKEDIN_CLIENT_SECRET="your_linkedin_client_secret"
LINKEDIN_REDIRECT_URI="https://localhost:3000/auth/callback/linkedin"

# Mastra
MASTRA_BASE_URL="http://localhost:4111"
```

## Error Handling

All routes return consistent error responses:

```json
{
  "error": "Error message",
  "details": "Additional error details (if available)",
  "suggestion": "Helpful suggestion (if available)"
}
```

## Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `404` - Not Found
- `409` - Conflict
- `500` - Internal Server Error
- `503` - Service Unavailable

## Usage Examples

### 1. User Registration and Authentication
1. Register: `POST /api/auth/register`
2. Login: `POST /api/auth/login`
3. Use JWT token in Authorization header for protected routes

### 2. LinkedIn Integration
1. Get auth URL: `GET /api/auth/linkedin/authorize`
2. Exchange code for token: `POST /api/auth/linkedin/token`
3. Get profile: `POST /api/auth/linkedin/profile`
4. Publish content: `POST /api/linkedin/publish`

### 3. Content Generation
1. Generate content: `POST /api/generate`
2. Fetch content from URL: `POST /api/fetch-content`
3. Use generated content for LinkedIn posts

### 4. Content Publishing
1. Get LinkedIn profile: `GET /api/linkedin/profile`
2. Create post data with author URN
3. Publish: `POST /api/linkedin/publish` or `POST /api/linkedin/publish-with-image`

## Posts Routes (`/api/posts`)

### GET /api/posts/test-scheduler
Test cron scheduler functionality.

**Headers:**
- `Authorization: Bearer <token>`

**Response:**
```json
{
  "success": true,
  "message": "Cron scheduler test completed",
  "scheduler": {
    "status": {
      "isRunning": true,
      "lastRunTime": "2024-01-01T10:00:00.000Z",
      "totalPostsProcessed": 1,
      "totalPostsPublished": 0,
      "totalPostsFailed": 0,
      "nextRunTime": "2024-01-01T10:01:00.000Z"
    },
    "stats": {
      "totalPostsProcessed": 1,
      "totalPostsPublished": 0,
      "totalPostsFailed": 0,
      "successRate": 0.0
    },
    "testPostCreated": true,
    "testPostProcessed": true
  }
}
```

### GET /api/posts/test-db
Test database connection and schema.

**Headers:**
- `Authorization: Bearer <token>`

**Response:**
```json
{
  "success": true,
  "message": "Database connection and schema are working correctly",
  "user": {
    "id": "user_id",
    "email": "user@example.com"
  },
  "testPostCreated": true
}
```

### GET /api/posts/user
Get user's posts from database.

**Headers:**
- `Authorization: Bearer <token>`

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