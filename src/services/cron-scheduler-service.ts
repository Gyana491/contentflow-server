import { Cron } from 'croner';
import prisma from '../lib/prisma';
import { createLinkedInPost, getLinkedInProfile } from './linkedin-api';

interface ScheduledPost {
  id: string;
  userId: string;
  content: string;
  hashtags: string[];
  contentType: string;
  tone: string;
  status: string;
  imageUrl: string | null;
  imageAssetUrn: string | null;
  imageTitle: string | null;
  imageDescription: string | null;
  scheduledPost: {
    id: string;
    scheduledAt: Date;
    timezone: string;
    status: string;
  } | null;
  linkedInAuth: {
    id: string;
    accessToken: string;
    expiresIn: number;
    lastRefreshed: Date;
  };
}

export class CronSchedulerService {
  private static instance: CronSchedulerService;
  private cronJob: Cron | null = null;
  private isRunning = false;
  private lastRunTime: Date | null = null;
  private totalPostsProcessed = 0;
  private totalPostsPublished = 0;
  private totalPostsFailed = 0;

  private constructor() {}

  public static getInstance(): CronSchedulerService {
    if (!CronSchedulerService.instance) {
      CronSchedulerService.instance = new CronSchedulerService();
    }
    return CronSchedulerService.instance;
  }

  public start(): void {
    if (this.isRunning) {
      console.log('Cron scheduler is already running');
      return;
    }

    console.log('Starting cron scheduler service...');
    this.isRunning = true;
    
    // Run every minute to check for scheduled posts
    this.cronJob = new Cron('* * * * *', async () => {
      await this.processScheduledPosts();
    }, {
      timezone: 'UTC',
      name: 'linkedin-post-scheduler'
    });

    // Also process immediately on startup
    this.processScheduledPosts();
    
    console.log('Cron scheduler started successfully');
  }

  public stop(): void {
    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }
    this.isRunning = false;
    console.log('Cron scheduler service stopped');
  }

  public getStatus(): {
    isRunning: boolean;
    lastRunTime: Date | null;
    totalPostsProcessed: number;
    totalPostsPublished: number;
    totalPostsFailed: number;
    nextRunTime?: Date;
  } {
    return {
      isRunning: this.isRunning,
      lastRunTime: this.lastRunTime,
      totalPostsProcessed: this.totalPostsProcessed,
      totalPostsPublished: this.totalPostsPublished,
      totalPostsFailed: this.totalPostsFailed,
      nextRunTime: this.cronJob?.nextRun() ?? undefined
    };
  }

  public async processScheduledPosts(): Promise<void> {
    try {
      this.lastRunTime = new Date();
      console.log(`[${this.lastRunTime.toISOString()}] Checking for scheduled posts...`);
      
      const now = new Date();
      const scheduledPosts = await this.getScheduledPosts(now);
      
      console.log(`Found ${scheduledPosts.length} posts to publish`);
      
      for (const post of scheduledPosts) {
        await this.publishScheduledPost(post);
      }
    } catch (error) {
      console.error('Error processing scheduled posts:', error);
    }
  }

  private async getScheduledPosts(now: Date): Promise<ScheduledPost[]> {
    // Get posts that are scheduled to be published now or in the past
    const posts = await prisma.post.findMany({
      where: {
        status: 'SCHEDULED',
        isPublished: false,
        scheduledPost: {
          scheduledAt: {
            lte: now
          },
          status: 'PENDING'
        }
      },
      include: {
        scheduledPost: true,
        user: {
          include: {
            linkedInAuth: true
          }
        }
      }
    });

    return posts.map(post => ({
      id: post.id,
      userId: post.userId,
      content: post.content,
      hashtags: post.hashtags,
      contentType: post.contentType,
      tone: post.tone,
      status: post.status,
      imageUrl: post.imageUrl,
      imageAssetUrn: post.imageAssetUrn,
      imageTitle: post.imageTitle,
      imageDescription: post.imageDescription,
      scheduledPost: post.scheduledPost,
      linkedInAuth: post.user.linkedInAuth!
    }));
  }

  private async publishScheduledPost(post: ScheduledPost): Promise<void> {
    try {
      this.totalPostsProcessed++;
      console.log(`[${new Date().toISOString()}] Publishing scheduled post ${post.id}...`);

      // Check if LinkedIn token is still valid
      const lastRefreshed = new Date(post.linkedInAuth.lastRefreshed);
      const expiresAt = new Date(lastRefreshed.getTime() + post.linkedInAuth.expiresIn * 1000);
      
      if (new Date() >= expiresAt) {
        console.error(`LinkedIn token expired for post ${post.id}`);
        await this.markPostAsFailed(post.id, 'LinkedIn token expired');
        this.totalPostsFailed++;
        return;
      }

      // Get the user's LinkedIn profile to get the author URN
      const profile = await getLinkedInProfile(post.linkedInAuth.accessToken);
      const authorUrn = `urn:li:person:${profile.sub}`;

      // Prepare the post payload
      const postPayload = {
        author: authorUrn,
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: {
              text: post.content
            },
            shareMediaCategory: post.imageAssetUrn ? "IMAGE" : "NONE",
            ...(post.imageAssetUrn && {
              media: [
                {
                  status: "READY",
                  media: post.imageAssetUrn,
                  title: {
                    text: post.imageTitle || "LinkedIn Post Image"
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

      // Create the post on LinkedIn
      const result = await createLinkedInPost(post.linkedInAuth.accessToken, postPayload);

      // Update the post in database
      await prisma.post.update({
        where: { id: post.id },
        data: {
          status: 'PUBLISHED',
          isPublished: true,
          publishedAt: new Date(),
          linkedInPostId: result.id,
          linkedInUrl: `https://www.linkedin.com/feed/update/${result.id}/`
        }
      });

      // Update the scheduled post status
      if (post.scheduledPost) {
        await prisma.scheduledPost.update({
          where: { id: post.scheduledPost.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date()
          }
        });
      }

      this.totalPostsPublished++;
      console.log(`[${new Date().toISOString()}] Successfully published scheduled post ${post.id} to LinkedIn`);

    } catch (error) {
      this.totalPostsFailed++;
      console.error(`[${new Date().toISOString()}] Failed to publish scheduled post ${post.id}:`, error);
      await this.markPostAsFailed(post.id, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  private async markPostAsFailed(postId: string, errorMessage: string): Promise<void> {
    try {
      await prisma.post.update({
        where: { id: postId },
        data: {
          status: 'FAILED'
        }
      });

      // Update the scheduled post status
      await prisma.scheduledPost.updateMany({
        where: { postId },
        data: {
          status: 'FAILED',
          error: errorMessage
        }
      });

      console.log(`[${new Date().toISOString()}] Marked post ${postId} as failed: ${errorMessage}`);
    } catch (error) {
      console.error(`[${new Date().toISOString()}] Failed to mark post ${postId} as failed:`, error);
    }
  }

  // Method to manually trigger processing (for testing)
  public async triggerProcessing(): Promise<void> {
    console.log('Manually triggering scheduled post processing...');
    await this.processScheduledPosts();
  }

  // Method to get statistics
  public getStats(): {
    totalPostsProcessed: number;
    totalPostsPublished: number;
    totalPostsFailed: number;
    successRate: number;
  } {
    const successRate = this.totalPostsProcessed > 0 
      ? (this.totalPostsPublished / this.totalPostsProcessed) * 100 
      : 0;

    return {
      totalPostsProcessed: this.totalPostsProcessed,
      totalPostsPublished: this.totalPostsPublished,
      totalPostsFailed: this.totalPostsFailed,
      successRate: Math.round(successRate * 100) / 100
    };
  }
}

export default CronSchedulerService; 