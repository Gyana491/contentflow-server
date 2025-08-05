import { Hono } from 'hono';

const fetchContent = new Hono();

// Fetch content from URL
fetchContent.post('/', async (c) => {
  try {
    const { url } = await c.req.json();

    if (!url) {
      return c.json(
        { error: 'URL is required' },
        400
      );
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      return c.json(
        { error: 'Invalid URL format' },
        400
      );
    }

    // Fetch content from the URL
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (!response.ok) {
      return c.json(
        { error: `Failed to fetch content: ${response.statusText}` }
      );
    }

    const html = await response.text();

    // Extract text content from HTML
    // This is a simple implementation - you might want to use a more sophisticated HTML parser
    const textContent = extractTextFromHTML(html);

    return c.json({
      content: textContent,
      url: url,
    });

  } catch (error) {
    console.error('Error fetching content:', error);
    return c.json(
      { error: 'Failed to fetch content from URL' },
      500
    );
  }
});

function extractTextFromHTML(html: string): string {
  // Remove script and style elements
  let text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ') // Remove all HTML tags
    .replace(/\s+/g, ' ') // Replace multiple spaces with single space
    .replace(/&nbsp;/g, ' ') // Replace &nbsp; with space
    .replace(/&amp;/g, '&') // Replace &amp; with &
    .replace(/&lt;/g, '<') // Replace &lt; with <
    .replace(/&gt;/g, '>') // Replace &gt; with >
    .replace(/&quot;/g, '"') // Replace &quot; with "
    .replace(/&#39;/g, "'") // Replace &#39; with '
    .trim();

  // Limit content length to avoid overwhelming the AI
  if (text.length > 10000) {
    text = text.substring(0, 10000) + '...';
  }

  return text;
}

export default fetchContent; 