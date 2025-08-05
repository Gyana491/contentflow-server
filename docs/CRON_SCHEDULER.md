# Cron Scheduler Implementation

This document describes the cron-based scheduler implementation for handling scheduled LinkedIn posts in the ContentFlow application.

## Overview

The cron scheduler replaces the previous interval-based scheduler with a more robust and reliable solution using the `croner` package. It runs every minute to check for scheduled posts and publishes them to LinkedIn at their scheduled time.

## Features

- **Cron-based scheduling**: Uses `croner` package for reliable cron job execution
- **Database integration**: Works seamlessly with existing Prisma schema
- **Error handling**: Comprehensive error handling and logging
- **Statistics tracking**: Tracks processing statistics and success rates
- **Manual triggering**: Support for manual testing and debugging
- **Status monitoring**: Real-time status and health monitoring

## Architecture

### Core Components

1. **CronSchedulerService** (`src/services/cron-scheduler-service.ts`)
   - Singleton service managing the cron job
   - Handles post processing and publishing
   - Tracks statistics and status

2. **Cron Job Configuration**
   - Schedule: `* * * * *` (every minute)
   - Timezone: UTC
   - Name: `linkedin-post-scheduler`

3. **Database Integration**
   - Uses existing `Post` and `ScheduledPost` models
   - No schema modifications required
   - Maintains data consistency

## API Endpoints

### Scheduler Management

#### GET `/api/linkedin/scheduler-status`
Get the current status of the cron scheduler.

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

#### POST `/api/linkedin/trigger-scheduler`
Manually trigger the scheduler for testing.

**Response:**
```json
{
  "success": true,
  "message": "Cron scheduler triggered successfully"
}
```

#### GET `/api/linkedin/scheduler-stats`
Get scheduler statistics.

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

### Testing Endpoints

#### GET `/api/posts/test-scheduler`
Test the cron scheduler functionality.

**Response:**
```json
{
  "success": true,
  "message": "Cron scheduler test completed",
  "scheduler": {
    "status": {...},
    "stats": {...},
    "testPostCreated": true,
    "testPostProcessed": true
  }
}
```

## How It Works

### 1. Scheduling Process
1. User schedules a post via the frontend
2. Post is saved to database with `status: 'SCHEDULED'`
3. `ScheduledPost` record is created with `status: 'PENDING'`

### 2. Cron Job Execution
1. Cron job runs every minute
2. Queries database for posts with:
   - `status: 'SCHEDULED'`
   - `isPublished: false`
   - `scheduledAt <= now`
   - `scheduledPost.status: 'PENDING'`

### 3. Publishing Process
1. For each scheduled post:
   - Validate LinkedIn token
   - Get LinkedIn profile for author URN
   - Create post payload (with image if available)
   - Publish to LinkedIn API
   - Update database status to `'PUBLISHED'`
   - Update scheduled post status to `'PUBLISHED'`

### 4. Error Handling
- Failed posts are marked with `status: 'FAILED'`
- Scheduled post status is updated to `'FAILED'`
- Errors are logged with timestamps
- Statistics are updated accordingly

## Configuration

### Environment Variables
No additional environment variables are required. The scheduler uses existing database and LinkedIn configurations.

### Cron Schedule
The default schedule is `* * * * *` (every minute). This can be modified in the `CronSchedulerService` constructor.

### Timezone
The scheduler runs in UTC timezone. All scheduled times are stored and processed in UTC.

## Monitoring and Debugging

### Logs
The scheduler provides detailed logging:
- Startup and shutdown messages
- Processing runs with timestamps
- Individual post processing results
- Error details and stack traces

### Statistics
Track performance metrics:
- Total posts processed
- Success/failure rates
- Processing times
- Error counts

### Manual Testing
Use the test endpoints to verify functionality:
- Database connectivity
- Scheduler operation
- Post processing
- Error handling

## Benefits Over Interval-based Scheduler

1. **Reliability**: Croner provides robust cron job execution
2. **Precision**: Exact timing based on cron expressions
3. **Monitoring**: Built-in status and statistics tracking
4. **Error Handling**: Comprehensive error management
5. **Testing**: Dedicated test endpoints for validation
6. **Scalability**: Better performance under load
7. **Maintainability**: Cleaner code structure and separation of concerns

## Troubleshooting

### Common Issues

1. **Scheduler not starting**
   - Check server logs for startup errors
   - Verify croner package installation
   - Check database connectivity

2. **Posts not being published**
   - Verify LinkedIn token validity
   - Check scheduled post status in database
   - Review error logs for specific failures

3. **Database connection issues**
   - Test database connectivity with `/api/posts/test-db`
   - Verify Prisma schema and migrations
   - Check environment variables

### Debugging Steps

1. Check scheduler status: `GET /api/linkedin/scheduler-status`
2. Test scheduler: `GET /api/posts/test-scheduler`
3. Review server logs for detailed error information
4. Verify database records manually
5. Test LinkedIn API connectivity

## Future Enhancements

- **Multiple cron schedules**: Support for different posting frequencies
- **Retry logic**: Automatic retry for failed posts
- **Notification system**: Email/SMS notifications for failures
- **Dashboard integration**: Real-time monitoring dashboard
- **Performance optimization**: Batch processing for multiple posts
- **Timezone support**: User-specific timezone handling 