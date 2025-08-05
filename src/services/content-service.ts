import { MastraClient } from "@mastra/client-js";

export interface ContentGenerationInput {
  topic: string;
  contentType?: 'article' | 'trend' | 'news' | 'tutorial';
  tone?: 'professional' | 'casual' | 'inspiring' | 'informative';
  scheduledTime?: string;
}

export interface ContentGenerationResult {
  linkedinPost: string;
  hashtags: string[];
  topic: string;
}

export interface WorkflowRunResult {
  success: boolean;
  data: ContentGenerationResult;
  runId: string;
}

export interface ServerConnectionStatus {
  connected: boolean;
  workflows?: Record<string, any>;
  error?: string;
}

/**
 * ContentService provides methods to interact with Mastra workflows for content generation.
 * 
 * This service implements the complete Mastra workflow execution process:
 * 1. Create workflow run
 * 2. Start workflow with input data
 * 3. Handle results and errors
 * 
 * Supports three execution patterns:
 * - Async execution (startAsync) - Wait for completion
 * - Watching execution (start + watch) - Monitor progress
 * - Long-running execution (start + poll) - For complex workflows
 */
export class ContentService {
  private static instance: ContentService;
  private workflow: any;
  private mastraClient: MastraClient;

  private constructor() {
    this.mastraClient = new MastraClient({
      // Required
      baseUrl: process.env.MASTRA_BASE_URL || "http://localhost:4111",
     
      // Optional configurations for development
      retries: 3, // Number of retry attempts
      backoffMs: 300, // Initial retry backoff time
      maxBackoffMs: 5000, // Maximum retry backoff time
      headers: {
        // Custom headers for development
        "X-Development": "true",
      },
    });

    try {
      this.workflow = this.mastraClient.getWorkflow("contentGenerationWorkflow");
    } catch (error) {
      console.error('Failed to get workflow:', error);
      throw new Error('Workflow "contentGenerationWorkflow" not found. Please ensure the Mastra server is running and the workflow is registered.');
    }
  }

  public static getInstance(): ContentService {
    if (!ContentService.instance) {
      ContentService.instance = new ContentService();
    }
    return ContentService.instance;
  }

  /**
   * Generate LinkedIn post using async workflow execution.
   * This method waits for the workflow to complete and returns the final result.
   * 
   * Pattern: createRun() -> startAsync() -> get result
   * 
   * @param input - Content generation parameters
   * @returns Promise<WorkflowRunResult> - The generated content and run ID
   */
  async generateLinkedInPost(input: ContentGenerationInput): Promise<WorkflowRunResult> {
    try {
      // First, let's check if the workflow exists and get its details
      const workflowDetails = await this.workflow.details();
      console.log('Workflow details:', workflowDetails);

      // Create a new workflow run
      const run = await this.workflow.createRun();
      console.log('Created workflow run:', run);

      // Start the workflow with input data and wait for completion
      const result = await this.workflow.startAsync({
        runId: run.runId,
        inputData: {
          topic: input.topic,
          contentType: input.contentType || 'article',
          tone: input.tone || 'professional',
          scheduledTime: input.scheduledTime,
        },
      });

      console.log('Workflow result:', JSON.stringify(result, null, 2));

      // Extract the result from the workflow
      const workflowResult = result.result;
      
      console.log('Workflow result extracted:', JSON.stringify(workflowResult, null, 2));
      
      if (!workflowResult) {
        console.error('Workflow result structure:', result);
        throw new Error('Workflow did not produce expected output. Check the workflow configuration.');
      }

      return {
        success: true,
        data: workflowResult,
        runId: run.runId,
      };

    } catch (error) {
      console.error('Error in ContentService.generateLinkedInPost:', error);
      
      // Provide more specific error messages
      if (error instanceof Error) {
        if (error.message.includes('getWorkflow')) {
          throw new Error('Mastra workflow not found. Please ensure the Mastra server is running on http://localhost:4111 and the "contentGenerationWorkflow" is registered.');
        }
        if (error.message.includes('network') || error.message.includes('fetch')) {
          throw new Error('Cannot connect to Mastra server. Please ensure the server is running on http://localhost:4111');
        }
        throw error;
      }
      
      throw new Error('An unexpected error occurred while generating content');
    }
  }

  /**
   * Generate LinkedIn post with workflow progress monitoring.
   * This method allows you to watch workflow transitions in real-time.
   * 
   * Pattern: createRun() -> watch() -> start() -> get result
   * 
   * @param input - Content generation parameters
   * @param onProgress - Optional callback to monitor workflow progress
   * @returns Promise<WorkflowRunResult> - The generated content and run ID
   */
  async generateLinkedInPostWithWatching(input: ContentGenerationInput, onProgress?: (record: any) => void): Promise<WorkflowRunResult> {
    try {
      // Create a new workflow run
      const run = await this.workflow.createRun();
      console.log('Created workflow run:', run);

      // Set up workflow watching if callback provided
      if (onProgress) {
        this.workflow.watch({ runId: run.runId }, onProgress);
      }

      // Start the workflow with input data
      const result = await this.workflow.start({
        runId: run.runId,
        inputData: {
          topic: input.topic,
          contentType: input.contentType || 'article',
          tone: input.tone || 'professional',
          scheduledTime: input.scheduledTime,
        },
      });

      console.log('Workflow result:', result);

      // Extract the result from the workflow
      const workflowResult = result.result;
      
      if (!workflowResult) {
        console.error('Workflow result structure:', result);
        throw new Error('Workflow did not produce expected output. Check the workflow configuration.');
      }

      return {
        success: true,
        data: workflowResult,
        runId: run.runId,
      };

    } catch (error) {
      console.error('Error in ContentService.generateLinkedInPostWithWatching:', error);
      throw error;
    }
  }

  /**
   * Start a long-running content generation workflow.
   * This method starts the workflow and returns immediately, allowing you to poll for results later.
   * 
   * Pattern: createRun() -> start() -> return runId -> poll for results
   * 
   * @param input - Content generation parameters
   * @returns Promise<{runId: string, status: string}> - The run ID and initial status
   */
  async generateLinkedInPostLongRunning(input: ContentGenerationInput): Promise<{ runId: string; status: string }> {
    try {
      // Create a new workflow run
      const run = await this.workflow.createRun();
      console.log('Created workflow run:', run);

      // Start the workflow without waiting for completion
      await this.workflow.start({
        runId: run.runId,
        inputData: {
          topic: input.topic,
          contentType: input.contentType || 'article',
          tone: input.tone || 'professional',
          scheduledTime: input.scheduledTime,
        },
      });

      return {
        runId: run.runId,
        status: 'started'
      };

    } catch (error) {
      console.error('Error in ContentService.generateLinkedInPostLongRunning:', error);
      throw error;
    }
  }

  async getWorkflowDetails() {
    try {
      return await this.workflow.details();
    } catch (error) {
      console.error('Error getting workflow details:', error);
      throw error;
    }
  }

  async watchWorkflow(runId: string, callback: (record: any) => void) {
    try {
      this.workflow.watch({ runId }, callback);
    } catch (error) {
      console.error('Error watching workflow:', error);
      throw error;
    }
  }

  async getWorkflowRunResult(runId: string) {
    try {
      return await this.workflow.runExecutionResult(runId);
    } catch (error) {
      console.error('Error getting workflow run result:', error);
      throw error;
    }
  }

  /**
   * Watch workflow execution with the exact pattern from Mastra documentation.
   * Pattern: createRun() -> watch() -> start() -> handle result
   * 
   * @param input - Content generation parameters
   * @param onRecord - Callback function to handle workflow transitions
   * @returns Promise<WorkflowRunResult> - The generated content and run ID
   */
  async watchWorkflowExecution(input: ContentGenerationInput, onRecord: (record: any) => void): Promise<WorkflowRunResult> {
    try {
      console.log('=== Watching Workflow Execution ===');
      
      // Create a new workflow run
      const run = await this.workflow.createRun();
      console.log('Created workflow run:', run);

      // Set up workflow watching BEFORE starting the workflow
      this.workflow.watch({ runId: run.runId }, onRecord);

      // Start the workflow with input data
      const result = await this.workflow.start({
        runId: run.runId,
        inputData: {
          topic: input.topic,
          contentType: input.contentType || 'article',
          tone: input.tone || 'professional',
          scheduledTime: input.scheduledTime,
        },
      });

      console.log('Workflow result:', result);

      // Extract the result from the workflow
      const workflowResult = result.result;
      
      if (!workflowResult) {
        console.error('Workflow result structure:', result);
        throw new Error('Workflow did not produce expected output. Check the workflow configuration.');
      }

      return {
        success: true,
        data: workflowResult,
        runId: run.runId,
      };

    } catch (error) {
      console.error('Error in ContentService.watchWorkflowExecution:', error);
      throw error;
    }
  }

  /**
   * Resume a suspended workflow step.
   * Pattern: createRun() -> watch() -> resume() -> handle result
   * 
   * @param runId - The workflow run ID to resume
   * @param step - The step ID to resume
   * @param resumeData - Data to pass to the resumed step
   * @param onRecord - Optional callback to monitor workflow transitions
   * @returns Promise<WorkflowRunResult> - The generated content and run ID
   */
  async resumeWorkflowExecution(
    runId: string, 
    step: string, 
    resumeData: Record<string, any>,
    onRecord?: (record: any) => void
  ): Promise<WorkflowRunResult> {
    try {
      console.log('=== Resuming Workflow Execution ===');
      console.log('Resuming workflow:', { runId, step, resumeData });

      // Set up workflow watching if callback provided
      if (onRecord) {
        this.workflow.watch({ runId }, onRecord);
      }

      // Resume the workflow step
      const result = await this.workflow.resume({
        runId: runId,
        step: step,
        resumeData: resumeData,
      });

      console.log('Workflow resume result:', result);

      // Extract the result from the workflow
      const workflowResult = result.result;
      
      if (!workflowResult) {
        console.error('Workflow result structure:', result);
        throw new Error('Workflow did not produce expected output. Check the workflow configuration.');
      }

      return {
        success: true,
        data: workflowResult,
        runId: runId,
      };

    } catch (error) {
      console.error('Error in ContentService.resumeWorkflowExecution:', error);
      throw error;
    }
  }

  /**
   * Resume workflow execution asynchronously (wait for completion).
   * Pattern: createRun() -> resumeAsync() -> get result
   * 
   * @param runId - The workflow run ID to resume
   * @param step - The step ID to resume
   * @param resumeData - Data to pass to the resumed step
   * @returns Promise<WorkflowRunResult> - The generated content and run ID
   */
  async resumeWorkflowExecutionAsync(
    runId: string, 
    step: string, 
    resumeData: Record<string, any>
  ): Promise<WorkflowRunResult> {
    try {
      console.log('=== Resuming Workflow Execution Async ===');
      console.log('Resuming workflow async:', { runId, step, resumeData });

      // Resume the workflow step and wait for completion
      const result = await this.workflow.resumeAsync({
        runId: runId,
        step: step,
        resumeData: resumeData,
      });

      console.log('Workflow resume async result:', result);

      // Extract the result from the workflow
      const workflowResult = result.result;
      
      if (!workflowResult) {
        console.error('Workflow result structure:', result);
        throw new Error('Workflow did not produce expected output. Check the workflow configuration.');
      }

      return {
        success: true,
        data: workflowResult,
        runId: runId,
      };

    } catch (error) {
      console.error('Error in ContentService.resumeWorkflowExecutionAsync:', error);
      throw error;
    }
  }

  // Add a method to check if the Mastra server is available
  async checkServerConnection(): Promise<ServerConnectionStatus> {
    try {
      const workflows = await this.mastraClient.getWorkflows();
      console.log('Available workflows:', workflows);
      return {
        connected: true,
        workflows: workflows
      };
    } catch (error) {
      console.error('Mastra server connection failed:', error);
      return {
        connected: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
} 