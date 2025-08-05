# ContentFlow Server

A high-performance backend API server for ContentFlow, built with Hono, Prisma, and Mastra AI. This server handles content generation, LinkedIn integration, user authentication, and automated post scheduling.

## 🚀 Features

- **User Authentication**: JWT-based authentication with email/password and LinkedIn OAuth
- **LinkedIn Integration**: Full LinkedIn API integration for posting and profile management
- **AI Content Generation**: Powered by Mastra AI for automated content creation
- **Post Management**: Create, edit, schedule, and publish posts
- **Automated Scheduling**: Cron-based scheduler for automated post publishing
- **Database Management**: PostgreSQL with Prisma ORM
- **Real-time Status**: Health checks and service monitoring

## 🏗️ Architecture

```
server/
├── src/
│   ├── index.ts              # Main server entry point
│   ├── routes/               # API route handlers
│   │   ├── auth.ts           # Authentication routes
│   │   ├── linkedin.ts       # LinkedIn API routes
│   │   ├── linkedin-auth.ts  # LinkedIn OAuth routes
│   │   ├── generate.ts       # Content generation routes
│   │   ├── fetch-content.ts  # Content fetching routes
│   │   ├── posts.ts          # Post management routes
│   │   └── status.ts         # Health check routes
│   ├── services/             # Business logic services
│   │   ├── content-service.ts      # Content generation service
│   │   ├── linkedin-api.ts         # LinkedIn API service
│   │   ├── cron-scheduler-service.ts # Automated scheduling
│   │   └── scheduler-service.ts    # Post scheduling service
│   ├── middleware/           # Request middleware
│   │   └── auth.ts           # Authentication middleware
│   ├── utils/                # Utility functions
│   │   └── auth.ts           # Authentication utilities
│   └── lib/                  # Library configurations
│       ├── prisma.ts         # Prisma client setup
│       └── mastra.ts         # Mastra AI configuration
├── prisma/                   # Database schema and migrations
│   ├── schema.prisma         # Database schema definition
│   └── migrations/           # Database migration files
├── docs/                     # API documentation
│   ├── API_DOCUMENTATION.md  # Complete API reference
│   ├── API_ROUTES.md         # Route documentation
│   ├── LINKEDIN_API_ROUTES.md # LinkedIn integration docs
│   └── CRON_SCHEDULER.md     # Scheduler documentation
└── package.json              # Dependencies and scripts
```

## 🛠️ Tech Stack

- **Runtime**: Bun (JavaScript runtime)
- **Framework**: Hono (Fast web framework)
- **Database**: PostgreSQL with Prisma ORM
- **Authentication**: JWT with bcryptjs
- **AI Integration**: Mastra AI for content generation
- **Scheduling**: Croner for automated tasks
- **CORS**: Cross-origin resource sharing support
- **Validation**: Zod for request validation

## 📋 Prerequisites

- [Bun](https://bun.sh/) runtime installed
- PostgreSQL database
- LinkedIn Developer Account (for LinkedIn integration)
- Mastra AI API credentials

## 🚀 Quick Start

### 1. Install Dependencies

```sh
bun install
```

### 2. Environment Setup

Create a `.env` file in the server directory with the following variables:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/contentflow"
DIRECT_URL="postgresql://username:password@localhost:5432/contentflow"

# JWT Secret
JWT_SECRET="your-jwt-secret-key"

# LinkedIn OAuth
LINKEDIN_CLIENT_ID="your-linkedin-client-id"
LINKEDIN_CLIENT_SECRET="your-linkedin-client-secret"
LINKEDIN_REDIRECT_URI="http://localhost:3000/auth/callback/linkedin"

# Mastra AI
MASTRA_API_KEY="your-mastra-api-key"

# Server Configuration
PORT=8080
NODE_ENV=development
```

### 3. Database Setup

```sh
# Generate Prisma client
bun run db:generate

# Push schema to database
bun run db:push

# Or run migrations
bun run db:migrate
```

### 4. Start Development Server

```sh
bun run dev
```

The server will start on `http://localhost:8080`

## 📚 Available Scripts

| Script | Description |
|--------|-------------|
| `bun run dev` | Start development server with hot reload |
| `bun run start` | Start production server |
| `bun run db:generate` | Generate Prisma client |
| `bun run db:push` | Push schema changes to database |
| `bun run db:migrate` | Run database migrations |
| `bun run db:studio` | Open Prisma Studio |
| `bun run db:reset` | Reset database and run migrations |
| `bun run db:deploy` | Deploy migrations to production |

## 🔌 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user

### LinkedIn Integration
- `GET /api/auth/linkedin/url` - Get LinkedIn OAuth URL
- `GET /api/auth/linkedin/callback` - LinkedIn OAuth callback
- `GET /api/linkedin/profile` - Get LinkedIn profile
- `POST /api/linkedin/posts` - Create LinkedIn post
- `GET /api/linkedin/posts` - Get LinkedIn posts

### Content Generation
- `POST /api/generate/content` - Generate content using AI
- `GET /api/fetch-content` - Fetch generated content

### Posts Management
- `GET /api/posts` - Get user posts
- `POST /api/posts` - Create new post
- `PUT /api/posts/:id` - Update post
- `DELETE /api/posts/:id` - Delete post
- `POST /api/posts/:id/schedule` - Schedule post

### System Status
- `GET /` - Health check
- `GET /api/status` - System status

## 🗄️ Database Schema

The server uses PostgreSQL with the following main models:

- **User**: User accounts and authentication
- **LinkedInAuth**: LinkedIn OAuth tokens and profile data
- **Post**: Generated content and posts
- **ScheduledPost**: Posts scheduled for publication
- **WorkflowRun**: AI content generation workflow runs
- **UserSettings**: User preferences and settings

## 🔄 Automated Features

### Cron Scheduler
The server includes an automated cron scheduler that:
- Publishes scheduled posts at their designated times
- Refreshes LinkedIn access tokens
- Performs maintenance tasks
- Monitors system health

### Content Generation Workflows
- AI-powered content generation using Mastra
- Workflow tracking and error handling
- Result caching and optimization

## 🔒 Security Features

- JWT-based authentication
- Password hashing with bcryptjs
- CORS protection
- Input validation with Zod
- Rate limiting (configurable)
- Secure token storage

## 📖 Documentation

- [API Documentation](./docs/API_DOCUMENTATION.md) - Complete API reference
- [API Routes](./docs/API_ROUTES.md) - Detailed route documentation
- [LinkedIn Integration](./docs/LINKEDIN_API_ROUTES.md) - LinkedIn API setup and usage
- [Cron Scheduler](./docs/CRON_SCHEDULER.md) - Automated scheduling documentation

## 🐛 Troubleshooting

### Common Issues

1. **Database Connection**: Ensure PostgreSQL is running and DATABASE_URL is correct
2. **LinkedIn OAuth**: Verify LinkedIn app credentials and redirect URI
3. **Mastra AI**: Check API key and service availability
4. **Port Conflicts**: Change PORT in .env if 8080 is occupied

### Logs
Check server logs for detailed error information:
```sh
bun run dev
```

