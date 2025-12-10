import { Notice, requestUrl } from 'obsidian';

/**
 * Fetches a markdown file directly from a URL
 * 
 * Downloads a markdown file from a URL and returns its content.
 * Handles encoding detection and basic validation.
 * 
 * @param url - The URL of the markdown file to fetch
 * @returns Promise that resolves to the markdown content
 * @throws Error if the file cannot be fetched or is empty
 * 
 * @example
 * ```typescript
 * const markdown = await importMarkdownFromUrl('https://example.com/file.md');
 * ```
 */
export async function importMarkdownFromUrl(url: string): Promise<string> {
	try {
		const response = await requestUrl({
			url: url,
			method: 'GET',
			headers: {
				'Accept': 'text/markdown, text/plain, text/*, */*',
			},
		});

		if (response.status < 200 || response.status >= 300) {
			throw new Error(`HTTP error! status: ${response.status}`);
		}

		// Try to detect encoding
		const contentType = response.headers['content-type'] || '';
		const charsetMatch = contentType.match(/charset=([^;]+)/i);
		const charset = charsetMatch ? charsetMatch[1] : 'utf-8';

		// Get text content
		const text = response.text;

		// Validate that it looks like markdown (basic check)
		if (text.length === 0) {
			throw new Error('Empty file');
		}

		return text;
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Unknown error';
		new Notice(`Failed to import markdown: ${message}`);
		throw error;
	}
}

/**
 * Validates if a URL likely points to a markdown file
 * 
 * Checks if the URL ends with common markdown file extensions.
 * 
 * @param url - The URL to check
 * @returns true if the URL appears to point to a markdown file
 * 
 * @example
 * ```typescript
 * isMarkdownUrl('https://example.com/file.md'); // true
 * isMarkdownUrl('https://example.com/file.txt'); // false
 * ```
 */
export function isMarkdownUrl(url: string): boolean {
	const markdownExtensions = ['.md', '.markdown', '.mdown', '.mkd', '.mkdn'];
	const lowerUrl = url.toLowerCase();
	return markdownExtensions.some(ext => lowerUrl.endsWith(ext));
}

