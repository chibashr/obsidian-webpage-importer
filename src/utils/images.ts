import { App, TFile, normalizePath, requestUrl } from 'obsidian';
import { sanitizeUrl } from './sanitize';

/**
 * Gets the attachment folder path for the current note
 * 
 * Resolves the attachment folder path based on Obsidian's vault configuration.
 * Handles both absolute and relative paths (relative to note folder).
 * 
 * @param app - The Obsidian App instance
 * @param activeFile - The currently active file, or null if no file is active
 * @returns The attachment folder path, or empty string if no folder is configured
 * 
 * @example
 * ```typescript
 * const path = getAttachmentFolderPath(app, activeFile);
 * // Returns something like 'Attachments' or './attachments'
 * ```
 */
export function getAttachmentFolderPath(app: App, activeFile: TFile | null): string {
	if (activeFile) {
		// Get attachment folder from vault config
		// @ts-ignore - getConfig exists at runtime but may not be in Obsidian types
		const attachmentFolder = (app.vault as any).getConfig?.('attachmentFolderPath') || '';
		
		if (attachmentFolder) {
			// Resolve relative paths
			if (attachmentFolder.startsWith('./')) {
				const noteFolder = activeFile.parent?.path || '';
				return normalizePath(noteFolder + '/' + attachmentFolder.slice(2));
			} else {
				return normalizePath(attachmentFolder);
			}
		} else {
			// Use same folder as current note
			return activeFile.parent?.path || '';
		}
	}
	return '';
}

/**
 * Saves an image buffer to a file in the vault
 * 
 * Creates a new file or updates an existing one with the image data.
 * 
 * @param app - The Obsidian App instance
 * @param arrayBuffer - The image data as an ArrayBuffer
 * @param attachmentFolderPath - The folder path where the image should be saved
 * @param index - Index number for the image (used in filename generation)
 * @param filename - The filename for the image
 * @returns The vault path to the saved image file, or null if saving failed
 */
async function saveImageBuffer(
	app: App,
	arrayBuffer: ArrayBuffer,
	attachmentFolderPath: string,
	index: number,
	filename: string
): Promise<string | null> {
	try {
		const filePath = attachmentFolderPath
			? normalizePath(attachmentFolderPath + '/' + filename)
			: filename;

		// Check if file already exists
		let imageFile = app.vault.getAbstractFileByPath(filePath) as TFile;
		
		if (!imageFile) {
			// Create the file
			imageFile = await app.vault.createBinary(filePath, arrayBuffer);
		} else {
			// Update existing file
			await app.vault.modifyBinary(imageFile, arrayBuffer);
		}

		// Return relative path for markdown reference
		return imageFile.path;
	} catch {
		// Silently fail - image saving is optional
		return null;
	}
}

/**
 * Generates a safe filename from an image URL
 * 
 * Extracts the filename from the URL path, sanitizes it, and adds an index
 * to ensure uniqueness. Falls back to a default name if extraction fails.
 * 
 * @param url - The image URL
 * @param index - Index number to append to the filename for uniqueness
 * @returns A safe filename string (e.g., 'image-0.png')
 */
function imageUrlToFilename(url: string, index: number = 0): string {
	try {
		const urlObj = new URL(url);
		const pathname = urlObj.pathname;
		const extMatch = pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?|$)/i);
		const ext = extMatch ? extMatch[1] : 'png';
		
		// Get filename from URL or generate one
		const pathParts = pathname.split('/').filter(p => p);
		const lastPart = pathParts[pathParts.length - 1] || 'image';
		const baseName = lastPart.split('.')[0].replace(/[^a-z0-9-]/gi, '-').substring(0, 50);
		
		return `${baseName}-${index}.${ext}`;
	} catch {
		return `image-${index}.png`;
	}
}

/**
 * Downloads and saves an image to the attachments folder
 * 
 * Downloads an image from a URL and saves it to the vault's attachment folder.
 * Handles both binary and text-based image formats.
 * 
 * @param app - The Obsidian App instance
 * @param imageUrl - The URL of the image to download
 * @param attachmentFolderPath - The folder path where the image should be saved
 * @param index - Index number for the image (used in filename generation)
 * @returns The vault path to the saved image file, or null if download/save failed
 * 
 * @example
 * ```typescript
 * const path = await downloadAndSaveImage(app, 'https://example.com/image.png', 'Attachments', 0);
 * // Returns something like 'Attachments/image-0.png'
 * ```
 */
export async function downloadAndSaveImage(
	app: App,
	imageUrl: string,
	attachmentFolderPath: string,
	index: number
): Promise<string | null> {
	try {
		// Sanitize and resolve image URL
		const sanitizedUrl = sanitizeUrl(imageUrl);
		if (!sanitizedUrl) {
			return null;
		}

		// Download image
		const response = await requestUrl({
			url: sanitizedUrl,
			method: 'GET',
		});

		if (response.status < 200 || response.status >= 300) {
			return null;
		}

		// Generate filename first
		const filename = imageUrlToFilename(sanitizedUrl, index);

		// Get image data - requestUrl returns arrayBuffer for binary data
		// @ts-ignore - arrayBuffer property exists on requestUrl response but may not be in types
		const arrayBuffer = (response as any).arrayBuffer;
		if (!arrayBuffer) {
			// Fallback: try to get as ArrayBuffer from response
			try {
				const blob = new Blob([response.text], { type: 'image/png' });
				const buffer = await blob.arrayBuffer();
				return await saveImageBuffer(app, buffer, attachmentFolderPath, index, filename);
			} catch {
				return null;
			}
		}
		
		return await saveImageBuffer(app, arrayBuffer, attachmentFolderPath, index, filename);
	} catch {
		// Silently fail - image download is optional
		return null;
	}
}

/**
 * Extracts all image URLs from HTML content
 * 
 * Finds all `<img>` tags in the HTML and extracts their `src` attributes.
 * Resolves relative URLs to absolute URLs using the base URL.
 * Skips data URIs.
 * 
 * @param html - The HTML content to search
 * @param baseUrl - The base URL for resolving relative image URLs
 * @returns Array of absolute image URLs found in the HTML
 * 
 * @example
 * ```typescript
 * const urls = extractImageUrls('<img src="/image.png">', 'https://example.com');
 * // Returns ['https://example.com/image.png']
 * ```
 */
export function extractImageUrls(html: string, baseUrl: string): string[] {
	const imageUrls: string[] = [];
	const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
	let match;

	while ((match = imgRegex.exec(html)) !== null) {
		const src = match[1];
		if (src && !src.startsWith('data:')) {
			try {
				// Resolve relative URLs
				const absoluteUrl = new URL(src, baseUrl).href;
				imageUrls.push(absoluteUrl);
			} catch {
				// Skip invalid URLs
			}
		}
	}

	return imageUrls;
}

/**
 * Replaces image URLs in markdown with local file references
 * 
 * Replaces both markdown image syntax `![alt](url)` and HTML `<img>` tags
 * with local vault paths based on the provided URL mapping.
 * 
 * @param markdown - The markdown content containing image references
 * @param imageUrlMap - Map of original image URLs to local vault paths
 * @returns Markdown with image URLs replaced with local paths
 * 
 * @example
 * ```typescript
 * const map = new Map([['https://example.com/img.png', 'Attachments/img-0.png']]);
 * const result = replaceImageUrlsInMarkdown('![Image](https://example.com/img.png)', map);
 * // Returns '![Image](Attachments/img-0.png)'
 * ```
 */
export function replaceImageUrlsInMarkdown(
	markdown: string,
	imageUrlMap: Map<string, string>
): string {
	let result = markdown;
	
	// Replace markdown image syntax: ![alt](url)
	const markdownImageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
	result = result.replace(markdownImageRegex, (match, alt, url) => {
		const localPath = imageUrlMap.get(url);
		if (localPath) {
			return `![${alt}](${localPath})`;
		}
		return match;
	});

	// Replace HTML img tags: <img src="url">
	const htmlImageRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
	result = result.replace(htmlImageRegex, (match, url) => {
		const localPath = imageUrlMap.get(url);
		if (localPath) {
			return match.replace(url, localPath);
		}
		return match;
	});

	return result;
}

