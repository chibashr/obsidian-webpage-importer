import { Notice, requestUrl, App, TFile } from 'obsidian';
import { sanitizeUrl } from '../utils/sanitize';

/**
 * Type definition for TurndownService
 * @remarks Turndown is imported from a local copy and doesn't have TypeScript types
 */
interface TurndownService {
	turndown(input: string | HTMLElement): string;
	addRule(key: string, rule: {
		filter: string | string[] | ((node: any, options: any) => boolean);
		replacement: (content: string, node: any, options: any) => string;
	}): TurndownService;
}

/**
 * Type definition for Readability article result
 */
interface ReadabilityArticle {
	title: string | null;
	content: string;
	textContent: string;
}

/**
 * Type definition for Readability constructor
 */
type ReadabilityConstructor = new (doc: Document) => {
	parse(): ReadabilityArticle | null;
};

/**
 * Type definition for JSDOM constructor
 */
type JSDOMConstructor = new (html: string, options?: { url?: string }) => {
	window: {
		document: Document;
	};
};

// Import from local copy - must be bundled, not required
// @ts-ignore - turndown doesn't have types, but we define our own interface above
import TurndownServiceClass from '../utils/turndown.js';

// Type assertion for the constructor - convert through unknown first to avoid type conflicts
const TurndownService = TurndownServiceClass as unknown as new (options?: any) => TurndownService;
import {
	getAttachmentFolderPath,
	downloadAndSaveImage,
	extractImageUrls,
	replaceImageUrlsInMarkdown,
} from '../utils/images';

/**
 * Dynamically imports Mozilla Readability library
 * @returns Readability constructor if available, null otherwise
 * @remarks Readability doesn't have TypeScript types, so we use a type definition
 */
async function getReadability(): Promise<ReadabilityConstructor | null> {
	try {
		// @ts-ignore - @mozilla/readability doesn't have TypeScript types
		const { Readability } = await import('@mozilla/readability');
		return Readability as ReadabilityConstructor;
	} catch {
		// Silently fail - will use fallback conversion
		return null;
	}
}

/**
 * Dynamically imports JSDOM library for HTML parsing
 * @returns JSDOM constructor if available, null otherwise
 * @remarks JSDOM doesn't have complete TypeScript types, so we use a type definition
 */
async function getJSDOM(): Promise<JSDOMConstructor | null> {
	try {
		// @ts-ignore - jsdom doesn't have complete TypeScript types
		const { JSDOM } = await import('jsdom');
		return JSDOM as JSDOMConstructor;
	} catch {
		// Silently fail - will use fallback conversion
		return null;
	}
}

/**
 * Cleans HTML by removing scripts, styles, JSON data, and other non-content elements
 * 
 * Removes potentially dangerous or unnecessary content from HTML before processing.
 * This improves security and reduces noise in the extracted content.
 * 
 * @param html - The HTML string to clean
 * @returns The cleaned HTML string
 */
function cleanHtml(html: string): string {
	// Remove script tags and their content (including inline scripts)
	// This prevents XSS attacks and removes tracking/analytics code
	html = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
	
	// Remove style tags and their content
	// Styles are not needed for markdown conversion
	html = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
	
	// Remove JSON-LD and other JSON data in script tags
	// These are structured data but not readable content
	html = html.replace(/<script[^>]*type=["']application\/json["'][^>]*>[\s\S]*?<\/script>/gi, '');
	html = html.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');
	
	// Remove inline event handlers (onclick, onload, etc.)
	// These are security risks and not needed for static content
	html = html.replace(/\s+on\w+\s*=\s*["'][^"']*["']/gi, '');
	
	// Remove HTML comments
	html = html.replace(/<!--[\s\S]*?-->/g, '');
	
	// Remove noscript tags
	html = html.replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '');
	
	// Remove window.NREUM and similar tracking code patterns
	// These are New Relic and other analytics tracking codes
	html = html.replace(/\(window\.\w+\|\|\([^)]+\)\)\.init[^;]*;?/g, '');
	html = html.replace(/window\.\w+\s*=\s*\{[^}]*\};?/g, '');
	
	// Remove large JSON-like objects in the HTML
	// These are often configuration objects that add noise
	html = html.replace(/\{[^{}]*"locale"[^{}]*"featureFlags"[^{}]*\}[\s\S]{100,}/g, '');
	
	return html;
}

/**
 * Cleans markdown by removing JavaScript code blocks and JSON data
 * 
 * Removes code blocks and lines that appear to be tracking code, analytics,
 * or other non-content JavaScript/JSON that got converted from HTML.
 * 
 * @param markdown - The markdown string to clean
 * @returns The cleaned markdown string
 */
function cleanMarkdown(markdown: string): string {
	// Remove code blocks that look like JavaScript/JSON noise
	const lines = markdown.split('\n');
	const cleanedLines: string[] = [];
	let inCodeBlock = false;
	let codeBlockContent: string[] = [];
	
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		
		// Check if this is a code block delimiter
		if (line.trim().startsWith('```')) {
			if (inCodeBlock) {
				// End of code block - check if it's noise
				const content = codeBlockContent.join('\n');
				// Consider it noise if it's large and contains tracking/analytics patterns
				const isNoise = content.length > 500 && (
					content.includes('window.') ||
					content.includes('NREUM') || // New Relic tracking
					content.includes('BOOMR') || // Boomerang tracking
					content.includes('dataLayer') || // Google Tag Manager
					(content.match(/["']\w+["']\s*:/g) || []).length > 20 // Looks like large JSON object
				);
				
				if (!isNoise) {
					// Keep legitimate code blocks
					cleanedLines.push('```');
					cleanedLines.push(...codeBlockContent);
					cleanedLines.push(line);
				}
				
				inCodeBlock = false;
				codeBlockContent = [];
			} else {
				// Start of code block
				inCodeBlock = true;
			}
		} else if (inCodeBlock) {
			codeBlockContent.push(line);
		} else {
			// Regular line - remove lines that look like JavaScript
			// These are often tracking code that got converted to markdown
			if (!line.match(/^\s*(\(window\.|window\.\w+\s*=|var\s+\w+\s*=\s*\{|const\s+\w+\s*=\s*\{)/)) {
				cleanedLines.push(line);
			}
		}
	}
	
	// Remove excessive blank lines (more than 3 consecutive)
	return cleanedLines.join('\n').replace(/\n{4,}/g, '\n\n\n');
}

/** Singleton instance of TurndownService */
let turndownService: TurndownService | null = null;

/**
 * Gets or creates the TurndownService instance
 * 
 * TurndownService converts HTML to Markdown. This function ensures
 * we only create one instance and reuse it for performance.
 * 
 * @returns The TurndownService instance
 */
function getTurndownService(): TurndownService {
	if (!turndownService) {
		turndownService = new TurndownService({
			headingStyle: 'atx', // Use # for headings
			codeBlockStyle: 'fenced', // Use ``` for code blocks
			fence: '```',
		});

		// Preserve code blocks with language detection
		turndownService.addRule('codeBlock', {
			filter: 'pre',
			replacement: function (content: string, node: any) {
				const codeNode = (node as Element).querySelector('code');
				if (codeNode) {
					// Try to extract language from class name (e.g., "language-javascript")
					const language = codeNode.className.match(/language-(\w+)/)?.[1] || '';
					return `\n\`\`\`${language}\n${codeNode.textContent}\n\`\`\`\n`;
				}
				return `\n\`\`\`\n${content}\n\`\`\`\n`;
			},
		});
	}
	return turndownService;
}

/**
 * Converts GitHub Gist URL to raw markdown URL
 * 
 * GitHub Gists display HTML pages, but we want the raw markdown content.
 * This function extracts the raw URL from a Gist page URL.
 * 
 * @param url - The GitHub Gist URL (e.g., https://gist.github.com/user/id)
 * @returns The raw markdown URL, or null if not a Gist URL or conversion fails
 */
async function convertGistToRawUrl(url: string): Promise<string | null> {
	const gistMatch = url.match(/gist\.github\.com\/([^\/]+)\/([^\/]+)/);
	if (!gistMatch) {
		return null;
	}

	const username = gistMatch[1];
	const gistId = gistMatch[2];

	try {
		// First, fetch the HTML to find the filename
		const htmlResponse = await requestUrl({
			url: url,
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
			},
		});

		if (htmlResponse.status < 200 || htmlResponse.status >= 300) {
			return null;
		}

		const html = htmlResponse.text;

		// Try to extract filename from the HTML
		// Look for the raw link pattern: /raw/commit-hash/filename or /raw/filename
		const rawLinkMatch = html.match(/href=["']([^"']*\/raw\/[^"']*\/([^"']+\.md))["']/i) ||
		                     html.match(/href=["']([^"']*\/raw\/([^"']+\.md))["']/i);
		if (rawLinkMatch && rawLinkMatch[1]) {
			// Found raw link in HTML
			let rawPath = rawLinkMatch[1];
			// Remove query parameters if any
			rawPath = rawPath.split('?')[0];
			
			if (rawPath.startsWith('http')) {
				return rawPath;
			} else if (rawPath.startsWith('/')) {
				return `https://gist.github.com${rawPath}`;
			} else {
				const filename = rawLinkMatch[2];
				return `https://gist.github.com/${username}/${gistId}/raw/${filename}`;
			}
		}

		// Fallback: try to find filename in meta tags or title
		const filenameMatch = html.match(/<title[^>]*>([^<]+)\.md[^<]*<\/title>/i) ||
		                     html.match(/filename["']?\s*[:=]\s*["']?([^"'\s]+\.md)/i);
		
		if (filenameMatch && filenameMatch[1]) {
			const filename = filenameMatch[1].replace(/\.md$/, '') + '.md';
			return `https://gist.github.com/${username}/${gistId}/raw/${filename}`;
		}

		// Last resort: try common filename patterns
		const commonFilenames = ['README.md', 'gistfile1.md', 'file.md'];
		for (const filename of commonFilenames) {
			try {
				const testResponse = await requestUrl({
					url: `https://gist.github.com/${username}/${gistId}/raw/${filename}`,
				});
				if (testResponse.status >= 200 && testResponse.status < 300) {
					return `https://gist.github.com/${username}/${gistId}/raw/${filename}`;
				}
			} catch {
				// Continue to next filename
			}
		}

		return null;
	} catch {
		// Silently fail - will fall back to HTML conversion
		return null;
	}
}

/**
 * Imports a webpage and converts it to clean markdown
 * 
 * Uses Mozilla Readability to extract the main content from a webpage,
 * then converts it to markdown. Falls back to basic HTML-to-markdown conversion
 * if Readability is unavailable or fails.
 * 
 * Special handling for GitHub Gists: automatically converts Gist URLs to
 * raw markdown URLs for direct import.
 * 
 * @param url - The URL of the webpage to import
 * @param app - The Obsidian App instance
 * @param activeFile - The currently active file (for determining attachment folder)
 * @param downloadImages - Whether to download and save images locally
 * @returns Promise that resolves to the markdown content
 * @throws Error if the URL is invalid or the webpage cannot be fetched
 * 
 * @example
 * ```typescript
 * const markdown = await importWebpageAsMarkdown(
 *   'https://example.com/article',
 *   app,
 *   activeFile,
 *   true
 * );
 * ```
 */
export async function importWebpageAsMarkdown(
	url: string,
	app: App,
	activeFile: TFile | null = null,
	downloadImages: boolean = true
): Promise<string> {
	const sanitizedUrl = sanitizeUrl(url);
	if (!sanitizedUrl) {
		throw new Error('Invalid URL');
	}

	// Special handling for GitHub Gists - convert to raw markdown URL
	// Gists display HTML pages, but we want the raw markdown content
	if (sanitizedUrl.includes('gist.github.com') && !sanitizedUrl.includes('/raw/')) {
		const rawUrl = await convertGistToRawUrl(sanitizedUrl);
		if (rawUrl) {
			// Import as markdown directly
			try {
				const response = await requestUrl({
					url: rawUrl,
					headers: {
						'Accept': 'text/markdown, text/plain, text/*',
					},
				});

				if (response.status >= 200 && response.status < 300) {
					let markdown = response.text;
					
					// Extract and download images from markdown (in case Gist has images)
					if (downloadImages) {
						const imageUrls = extractImageUrls(markdown, sanitizedUrl);
						const imageUrlMap = new Map<string, string>();
						
						if (imageUrls.length > 0 && app && activeFile) {
							const attachmentFolderPath = getAttachmentFolderPath(app, activeFile);
							new Notice(`Downloading ${imageUrls.length} image(s)...`);
							
							for (let i = 0; i < imageUrls.length; i++) {
								const localPath = await downloadAndSaveImage(
									app,
									imageUrls[i],
									attachmentFolderPath,
									i
								);
								if (localPath) {
									imageUrlMap.set(imageUrls[i], localPath);
								}
							}
							
							// Replace image URLs with local paths
							markdown = replaceImageUrlsInMarkdown(markdown, imageUrlMap);
						}
					}
					
					// Add source URL
					markdown += `\n\n---\n\n_Source: [${sanitizedUrl}](${sanitizedUrl})_`;
					
					return markdown;
				}
			} catch {
				// Fall through to regular HTML conversion
			}
		}
	}

	// Try Readability first (if available) - it's free and works well
	// Readability extracts the main article content, removing ads, navigation, etc.
	const Readability = await getReadability();
	const JSDOM = await getJSDOM();
	
	if (Readability && JSDOM) {
		try {
			// Fetch the HTML first using Obsidian's requestUrl (handles CORS)
			const response = await requestUrl({
				url: sanitizedUrl,
				headers: {
					'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
				},
			});

			if (response.status < 200 || response.status >= 300) {
				throw new Error(`HTTP error! status: ${response.status}`);
			}

			let html = response.text;

			// Clean HTML before processing to remove tracking code and scripts
			html = cleanHtml(html);

			// Parse HTML with JSDOM to create a DOM document
			const dom = new JSDOM(html, {
				url: sanitizedUrl, // Base URL for resolving relative links
			});

			// Remove script and style elements from DOM before Readability
			// Readability works better on clean DOM
			const doc = dom.window.document;
			const scripts = doc.querySelectorAll('script, style, noscript');
			scripts.forEach((el: Element) => el.remove());

			// Extract readable content using Readability
			// Readability identifies the main article content and removes boilerplate
			const reader = new Readability(doc);
			const article = reader.parse();

			// Check if Readability successfully extracted content
			if (article && article.content && article.textContent && article.textContent.trim().length > 0) {
				// Convert HTML content to Markdown using Turndown
				const turndown = getTurndownService();
				
				// article.content is already HTML string, convert directly
				let markdown = turndown.turndown(article.content);
				
				// Clean any remaining noise from markdown (tracking code, etc.)
				markdown = cleanMarkdown(markdown);

				// Extract and download images
				if (downloadImages) {
					const imageUrls = extractImageUrls(article.content, sanitizedUrl);
					const imageUrlMap = new Map<string, string>();
					
					if (imageUrls.length > 0 && app && activeFile) {
						const attachmentFolderPath = getAttachmentFolderPath(app, activeFile);
						new Notice(`Downloading ${imageUrls.length} image(s)...`);
						
						for (let i = 0; i < imageUrls.length; i++) {
							const localPath = await downloadAndSaveImage(
								app,
								imageUrls[i],
								attachmentFolderPath,
								i
							);
							if (localPath) {
								imageUrlMap.set(imageUrls[i], localPath);
							}
						}
						
						// Replace image URLs with local paths
						markdown = replaceImageUrlsInMarkdown(markdown, imageUrlMap);
					}
				}

				// Add title if available
				if (article.title) {
					markdown = `# ${article.title}\n\n${markdown}`;
				}

				// Add source URL
				markdown += `\n\n---\n\n_Source: [${article.title || sanitizedUrl}](${sanitizedUrl})_`;

				return markdown;
			}
		} catch {
			// Silently fall back - Readability might fail for some pages
			// (e.g., pages without clear article structure)
		}
	}

	// Fallback: Basic HTML to Markdown conversion using Obsidian's requestUrl
	// This is used if Readability is unavailable or fails
	try {
		const response = await requestUrl({
			url: sanitizedUrl,
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
			},
		});

		if (response.status < 200 || response.status >= 300) {
			throw new Error(`HTTP error! status: ${response.status}`);
		}

		let html = response.text;
		
		// Clean HTML before conversion
		html = cleanHtml(html);
		
		const turndown = getTurndownService();
		let markdown = turndown.turndown(html);
		
		// Clean any remaining noise from markdown
		markdown = cleanMarkdown(markdown);

		// Extract and download images
		if (downloadImages) {
			const imageUrls = extractImageUrls(html, sanitizedUrl);
			const imageUrlMap = new Map<string, string>();
			
			if (imageUrls.length > 0 && app && activeFile) {
				const attachmentFolderPath = getAttachmentFolderPath(app, activeFile);
				new Notice(`Downloading ${imageUrls.length} image(s)...`);
				
				for (let i = 0; i < imageUrls.length; i++) {
					const localPath = await downloadAndSaveImage(
						app,
						imageUrls[i],
						attachmentFolderPath,
						i
					);
					if (localPath) {
						imageUrlMap.set(imageUrls[i], localPath);
					}
				}
				
				// Replace image URLs with local paths
				markdown = replaceImageUrlsInMarkdown(markdown, imageUrlMap);
			}
		}

		// Try to extract title from HTML
		const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
		if (titleMatch) {
			markdown = `# ${titleMatch[1]}\n\n${markdown}`;
		}

		markdown += `\n\n---\n\n_Source: [${sanitizedUrl}](${sanitizedUrl})_`;

		return markdown;
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Unknown error';
		new Notice(`Failed to import webpage: ${message}`);
		throw error;
	}
}

