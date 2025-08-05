# ContentFlow API Documentation

## Base URL
```
http://localhost:8080
```

## Authentication
Most endpoints require authentication via Bearer token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

---

## Health Check

### GET /
Returns server health status.

**Response:**
```json
{
  "message": "ContentFlow API Server",
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

---

## Authentication Endpoints

### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response (201):**
```json
{
  "message": "User registered successfully",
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

**Error Responses:**
- `400` - Validation error
- `409` - User already exists

---

### POST /api/auth/login
Authenticate user and get access token.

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

**Error Responses:**
- `400` - Validation error
- `401` - Invalid credentials or account deactivated

---

### POST /api/auth/verify-email
Verify user email with verification token.

**Request Body:**
```json
{
  "token": "verification_token"
}
```

**Response:**
```json
{
  "message": "Email verified successfully",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "emailVerified": true
  }
}
```

**Error Responses:**
- `400` - Invalid or expired token

---

### POST /api/auth/forgot-password
Request password reset email.

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "message": "Password reset link sent to your email",
  "resetToken": "reset_token_here" // Only in development
}
```

---

### POST /api/auth/reset-password
Reset password using reset token.

**Request Body:**
```json
{
  "token": "reset_token",
  "password": "new_password123"
}
```

**Response:**
```json
{
  "message": "Password reset successfully",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

**Error Responses:**
- `400` - Invalid or expired reset token

---

### GET /api/auth/me
Get current user profile (requires authentication).

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "emailVerified": true,
    "timezone": "UTC",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Error Responses:**
- `401` - Missing or invalid authorization header

---

### POST /api/auth/resend-verification
Resend email verification.

**Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response:**
```json
{
  "message": "Verification email sent",
  "verificationToken": "token_here" // Only in development
}
```

**Error Responses:**
- `400` - Email already verified
- `404` - User not found

---

## LinkedIn OAuth Endpoints

### GET /api/auth/linkedin/authorize
Get LinkedIn OAuth authorization URL.

**Response:**
```json
{
  "authUrl": "https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=...&redirect_uri=...&scope=openid%20profile%20w_member_social%20email&state=..."
}
```

---

### POST /api/auth/linkedin/token
Exchange authorization code for access token.

**Request Body:**
```json
{
  "code": "authorization_code",
  "state": "csrf_state"
}
```

**Response:**
```json
{
  "access_token": "linkedin_access_token",
  "expires_in": 3600,
  "refresh_token": "linkedin_refresh_token",
  "scope": "openid profile w_member_social email"
}
```

**Error Responses:**
- `400` - Authorization code required
- `500` - Token exchange failed

---

### POST /api/auth/linkedin/refresh
Refresh LinkedIn access token.

**Request Body:**
```json
{
  "refreshToken": "linkedin_refresh_token"
}
```

**Response:**
```json
{
  "access_token": "new_linkedin_access_token",
  "expires_in": 3600,
  "refresh_token": "new_linkedin_refresh_token",
  "scope": "openid profile w_member_social email"
}
```

**Error Responses:**
- `400` - Refresh token required
- `500` - Token refresh failed

---

### POST /api/auth/linkedin/profile
Get LinkedIn user profile using access token.

**Request Body:**
```json
{
  "accessToken": "linkedin_access_token"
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
  "profilePicture": "https://example.com/picture.jpg",
  "locale": "en_US"
}
```

**Error Responses:**
- `400` - Access token required
- `500` - Profile fetch failed

---

## LinkedIn Content Endpoints

### POST /api/linkedin/publish
Publish text-only post to LinkedIn.

**Request Body:**
```json
{
  "linkedInAuthId": "linkedin_auth_id",
  "postData": {
    "author": "urn:li:person:linkedin_user_id",
    "lifecycleState": "PUBLISHED",
    "specificContent": {
      "com.linkedin.ugc.ShareContent": {
        "shareCommentary": {
          "text": "Your LinkedIn post content here"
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
  "postId": "linkedin_post_id",
  "message": "Post published successfully"
}
```

**Error Responses:**
- `400` - Missing required fields
- `401` - LinkedIn token expired
- `404` - LinkedIn connection not found
- `500` - LinkedIn API error

---

### POST /api/linkedin/publish-with-image
Publish LinkedIn post with image (multipart form data).

**Request Body (Form Data):**
```
linkedInAuthId: linkedin_auth_id
content: Your LinkedIn post content here
imageFile: [binary file data]
```

**Response:**
```json
{
  "success": true,
  "postId": "linkedin_post_id",
  "message": "Post published successfully",
  "hasImage": true
}
```

**Error Responses:**
- `400` - Missing required fields
- `401` - LinkedIn token expired
- `404` - LinkedIn connection not found
- `500` - LinkedIn API error

---

### GET /api/linkedin/profile
Get LinkedIn profile information.

**Query Parameters:**
- `linkedInAuthId` (required) - LinkedIn auth ID

**Response:**
```json
{
  "success": true,
  "profile": {
    "id": "linkedin_user_id",
    "firstName": "John",
    "lastName": "Doe",
    "headline": "Software Engineer",
    "vanityName": "johndoe",
    "profilePicture": "https://example.com/picture.jpg",
    "geoLocation": {
      "name": "San Francisco, CA"
    }
  }
}
```

**Error Responses:**
- `400` - LinkedIn auth ID required
- `401` - LinkedIn token expired
- `404` - LinkedIn connection not found
- `500` - LinkedIn API error

---

### GET /api/linkedin/posts
Get LinkedIn posts for a user.

**Query Parameters:**
- `linkedInAuthId` (required) - LinkedIn auth ID
- `authorId` (required) - LinkedIn author ID

**Response:**
```json
{
  "success": true,
  "posts": [
    {
      "id": "post_id",
      "author": "urn:li:person:linkedin_user_id",
      "content": "Post content",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

**Error Responses:**
- `400` - Missing required parameters
- `401` - LinkedIn token expired
- `404` - LinkedIn connection not found
- `500` - LinkedIn API error

---

## Content Generation Endpoints

### POST /api/generate
Generate LinkedIn post content using AI.

**Request Body:**
```json
{
  "topic": "Artificial Intelligence in Healthcare",
  "contentType": "article",
  "tone": "professional",
  "scheduledTime": "2024-01-01T10:00:00.000Z"
}
```

**Request Parameters:**
- `topic` (required) - The main topic for content generation
- `contentType` (optional) - Type of content: `article`, `trend`, `news`, `tutorial`
- `tone` (optional) - Tone of content: `professional`, `casual`, `inspiring`, `informative`
- `scheduledTime` (optional) - Scheduled posting time

**Response:**
```json
{
  "success": true,
  "data": {
    "linkedinPost": "Generated LinkedIn post content...",
    "hashtags": ["#AI", "#Healthcare", "#Innovation"],
    "topic": "Artificial Intelligence in Healthcare"
  },
  "runId": "workflow_run_id"
}
```

**Error Responses:**
- `400` - Topic is required
- `503` - Mastra server not available
- `404` - Content generation workflow not found
- `500` - Content generation failed

---

## Content Fetching Endpoints

### POST /api/fetch-content
Fetch and extract content from a URL.

**Request Body:**
```json
{
  "url": "https://example.com/article"
}
```

**Response:**
```json
{
  "content": "Extracted text content from the URL...",
  "url": "https://example.com/article"
}
```

**Error Responses:**
- `400` - URL is required or invalid URL format
- `500` - Failed to fetch content

---

## Protected Routes

### GET /api/protected
Example protected route (requires authentication).

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "message": "Protected route accessed successfully",
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

**Error Responses:**
- `401` - Authorization required or invalid token

---

## Error Responses

All endpoints may return the following error responses:

### 400 Bad Request
```json
{
  "error": "Validation error message"
}
```

### 401 Unauthorized
```json
{
  "error": "Authorization required"
}
```

### 404 Not Found
```json
{
  "error": "Route not found"
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error"
}
```

---

## Data Models

### User Model
```typescript
interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  timezone: string;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

### LinkedInAuth Model
```typescript
interface LinkedInAuth {
  id: string;
  userId: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope: string;
  connectedAt: Date;
  lastRefreshed: Date;
  linkedInId: string;
  firstName: string;
  lastName: string;
  name?: string;
  profilePicture?: string;
  email?: string;
  emailVerified: boolean;
  locale?: string;
  headline?: string;
  vanityName?: string;
  industry?: string;
  location?: string;
  profileFetchedAt?: Date;
}
```

### Post Model
```typescript
interface Post {
  id: string;
  userId: string;
  workflowRunId?: string;
  title?: string;
  content: string;
  hashtags: string[];
  contentType: 'ARTICLE' | 'TREND' | 'NEWS' | 'TUTORIAL';
  tone: 'PROFESSIONAL' | 'CASUAL' | 'INSPIRING' | 'INFORMATIVE';
  status: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'FAILED';
  isPublished: boolean;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  linkedInPostId?: string;
  linkedInUrl?: string;
}
```

### WorkflowRun Model
```typescript
interface WorkflowRun {
  id: string;
  userId: string;
  runId: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SUSPENDED';
  inputData: any;
  result?: any;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
}
```

---

## Environment Variables

The following environment variables are required:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/contentflow
DIRECT_URL=postgresql://user:password@localhost:5432/contentflow

# JWT
JWT_SECRET=your-secret-key-change-in-production

# LinkedIn OAuth
LINKEDIN_CLIENT_ID=your_linkedin_client_id
LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
LINKEDIN_REDIRECT_URI=https://localhost:3000/auth/callback/linkedin

# Mastra Server
MASTRA_BASE_URL=http://localhost:4111

# Server
PORT=8080
NODE_ENV=development
```

---

## Rate Limiting

Currently, no rate limiting is implemented. Consider implementing rate limiting for production use.

## CORS Configuration

The API is configured to accept requests from:
- `http://localhost:3000`
- `https://localhost:3000`

Allowed methods: GET, POST, PUT, DELETE, OPTIONS
Allowed headers: Content-Type, Authorization
Credentials: true

---

## Notes

1. **Email Verification**: Currently set to auto-verify emails for development. In production, implement proper email verification flow.

2. **Password Reset**: Password reset tokens are returned in development mode only. Implement proper email sending in production.

3. **LinkedIn Token Management**: Tokens are stored in the database and checked for expiration before API calls.

4. **Content Generation**: Requires a running Mastra server on the configured base URL.

5. **File Uploads**: Image uploads for LinkedIn posts use multipart form data.

6. **Error Handling**: All endpoints include comprehensive error handling with appropriate HTTP status codes.

7. **Database**: Uses PostgreSQL with Prisma ORM for data persistence.

8. **Authentication**: JWT-based authentication with 7-day token expiration. 