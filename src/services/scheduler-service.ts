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

export class SchedulerService {
  private static instance: SchedulerService;
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning = false;

  private constructor() {}

  public static getInstance(): SchedulerService {
    if (!SchedulerService.instance) {
      SchedulerService.instance = new SchedulerService();
    }
    return SchedulerService.instance;
  }

  public start(): void {
    if (this.isRunning) {
      console.log('Scheduler is already running');
      return;
    }

    console.log('Starting scheduler service...');
    this.isRunning = true;
    
    // Check for scheduled posts every minute
    this.intervalId = setInterval(async () => {
      await this.processScheduledPosts();
    }, 60000); // 1 minute

    // Also process immediately on startup
    this.processScheduledPosts();
  }

  public stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    console.log('Scheduler service stopped');
  }

  public async processScheduledPosts(): Promise<void> {
    try {
      console.log('Checking for scheduled posts...');
      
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
      console.log(`Publishing scheduled post ${post.id}...`);

      // Check if LinkedIn token is still valid
      const lastRefreshed = new Date(post.linkedInAuth.lastRefreshed);
      const expiresAt = new Date(lastRefreshed.getTime() + post.linkedInAuth.expiresIn * 1000);
      
      if (new Date() >= expiresAt) {
        console.error(`LinkedIn token expired for post ${post.id}`);
        await this.markPostAsFailed(post.id, 'LinkedIn token expired');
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
            status: 'PUBLISHED'
          }
        });
      }

      console.log(`Successfully published scheduled post ${post.id} to LinkedIn`);

    } catch (error) {
      console.error(`Failed to publish scheduled post ${post.id}:`, error);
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
          status: 'FAILED'
        }
      });

      console.log(`Marked post ${postId} as failed: ${errorMessage}`);
    } catch (error) {
      console.error(`Failed to mark post ${postId} as failed:`, error);
    }
  }
}

export default SchedulerService; 