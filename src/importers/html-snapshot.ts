import { App, TFile, normalizePath, requestUrl, Notice } from 'obsidian';
import { sanitizeUrl, isValidUrl, urlToFilename } from '../utils/sanitize';
import { getAttachmentFolderPath, downloadAndSaveImage, extractImageUrls } from '../utils/images';

/**
 * Resolves a relative URL to an absolute URL
 * 
 * @param url - The URL to resolve (may be relative or absolute)
 * @param baseUrl - The base URL for resolving relative URLs
 * @returns The absolute URL
 */
function resolveUrl(url: string, baseUrl: string): string {
	try {
		return new URL(url, baseUrl).href;
	} catch {
		return url;
	}
}

/**
 * Extracts CSS URLs from HTML (both link tags and @import in style tags)
 * 
 * Finds all external stylesheet references in the HTML, including:
 * - `<link rel="stylesheet">` tags
 * - `@import` statements in `<style>` tags
 * 
 * @param html - The HTML content to search
 * @param baseUrl - The base URL for resolving relative CSS URLs
 * @returns Array of absolute CSS URLs
 */
function extractCssUrls(html: string, baseUrl: string): string[] {
	const cssUrls: string[] = [];
	
	// Find external stylesheet links
	const linkRegex = /<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/gi;
	let match;
	while ((match = linkRegex.exec(html)) !== null) {
		const href = match[1];
		if (href && !href.startsWith('data:')) {
			cssUrls.push(resolveUrl(href, baseUrl));
		}
	}
	
	// Find @import statements in style tags
	const importRegex = /@import\s+(?:url\()?["']([^"']+)["']\)?/gi;
	while ((match = importRegex.exec(html)) !== null) {
		const url = match[1];
		if (url && !url.startsWith('data:')) {
			cssUrls.push(resolveUrl(url, baseUrl));
		}
	}
	
	return cssUrls;
}


/**
 * Downloads a resource (CSS, image, font, etc.) and saves it to the vault
 * 
 * @param app - The Obsidian App instance
 * @param url - The URL of the asset to download
 * @param attachmentFolderPath - The folder path where the asset should be saved
 * @param filename - The filename for the asset
 * @returns The vault path to the saved asset, or null if download/save failed
 */
async function downloadAsset(
	app: App,
	url: string,
	attachmentFolderPath: string,
	filename: string
): Promise<string | null> {
	try {
		const sanitizedUrl = sanitizeUrl(url);
		if (!sanitizedUrl) {
			return null;
		}

		const response = await requestUrl({
			url: sanitizedUrl,
			method: 'GET',
		});

		if (response.status < 200 || response.status >= 300) {
			return null;
		}

		const filePath = attachmentFolderPath
			? normalizePath(attachmentFolderPath + '/' + filename)
			: filename;

		// @ts-ignore - arrayBuffer property exists on requestUrl response but may not be in types
		const arrayBuffer = (response as any).arrayBuffer;
		if (!arrayBuffer) {
			// For text-based assets, convert to ArrayBuffer
			const text = response.text || '';
			const encoder = new TextEncoder();
			const buffer = encoder.encode(text).buffer;
			return await saveAssetBuffer(app, buffer, filePath);
		}

		return await saveAssetBuffer(app, arrayBuffer, filePath);
	} catch {
		// Silently fail - asset download is optional
		return null;
	}
}

/**
 * Saves an asset buffer to a file in the vault
 * 
 * @param app - The Obsidian App instance
 * @param arrayBuffer - The asset data as an ArrayBuffer
 * @param filePath - The vault path where the file should be saved
 * @returns The vault path to the saved file, or null if saving failed
 */
async function saveAssetBuffer(app: App, arrayBuffer: ArrayBuffer, filePath: string): Promise<string | null> {
	try {
		let assetFile = app.vault.getAbstractFileByPath(filePath) as TFile;
		
		if (!assetFile) {
			assetFile = await app.vault.createBinary(filePath, arrayBuffer);
		} else {
			await app.vault.modifyBinary(assetFile, arrayBuffer);
		}

		return assetFile.path;
	} catch {
		// Silently fail - asset saving is optional
		return null;
	}
}

/**
 * Generates a safe filename from a URL
 * 
 * Extracts the filename from the URL path and sanitizes it for filesystem use.
 * 
 * @param url - The asset URL
 * @param defaultExt - Default file extension if one cannot be determined
 * @param index - Optional index to append for uniqueness
 * @returns A safe filename string
 */
function assetUrlToFilename(url: string, defaultExt: string, index?: number): string {
	try {
		const urlObj = new URL(url);
		const pathname = urlObj.pathname;
		const extMatch = pathname.match(/\.([a-z0-9]+)(\?|$)/i);
		const ext = extMatch ? extMatch[1] : defaultExt;
		
		const pathParts = pathname.split('/').filter(p => p);
		const lastPart = pathParts[pathParts.length - 1] || 'asset';
		const baseName = lastPart.split('.')[0].replace(/[^a-z0-9-]/gi, '-').substring(0, 50);
		
		return index !== undefined ? `${baseName}-${index}.${ext}` : `${baseName}.${ext}`;
	} catch {
		return index !== undefined ? `asset-${index}.${defaultExt}` : `asset.${defaultExt}`;
	}
}

/**
 * Extracts font URLs from CSS
 * 
 * Finds all font file references (woff, woff2, ttf, otf, eot) in CSS url() declarations.
 * 
 * @param css - The CSS content to search
 * @param baseUrl - The base URL for resolving relative font URLs
 * @returns Array of absolute font URLs
 */
function extractFontUrls(css: string, baseUrl: string): string[] {
	const fontUrls: string[] = [];
	const urlRegex = /url\(["']?([^"')]+)["']?\)/gi;
	let match;

	while ((match = urlRegex.exec(css)) !== null) {
		const url = match[1];
		// Check if it's a font file (woff, woff2, ttf, otf, eot)
		if (url.match(/\.(woff|woff2|ttf|otf|eot)(\?|$)/i)) {
			if (!url.startsWith('data:')) {
				fontUrls.push(resolveUrl(url, baseUrl));
			}
		}
	}

	return fontUrls;
}

/**
 * Imports a webpage as a static HTML snapshot file with all assets
 * 
 * Downloads the webpage HTML and all its assets (CSS, images, fonts),
 * saves them to the vault, and creates a self-contained HTML file.
 * Returns markdown that references the saved .webpage file.
 * 
 * The snapshot is saved as a .webpage file in the attachments folder,
 * with all external resources downloaded and paths updated to local references.
 * 
 * @param url - The URL of the webpage to snapshot
 * @param app - The Obsidian App instance
 * @param activeFile - The currently active file (for determining attachment folder)
 * @returns Promise that resolves to markdown content referencing the snapshot
 * @throws Error if the URL is invalid or the webpage cannot be fetched
 * 
 * @example
 * ```typescript
 * const markdown = await importWebpageAsHtmlSnapshot(
 *   'https://example.com',
 *   app,
 *   activeFile
 * );
 * // Returns markdown with ```webpage-file codeblock
 * ```
 */
export async function importWebpageAsHtmlSnapshot(
	url: string,
	app: App,
	activeFile: TFile | null = null
): Promise<string> {
	const sanitizedUrl = sanitizeUrl(url);
	if (!sanitizedUrl) {
		throw new Error('Invalid URL');
	}

	if (!isValidUrl(sanitizedUrl)) {
		throw new Error(`Invalid URL: ${sanitizedUrl}`);
	}

	try {
		new Notice('Fetching webpage...');
		
		// Fetch HTML content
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
		const baseUrl = sanitizedUrl;
		const attachmentFolderPath = getAttachmentFolderPath(app, activeFile);

		// Map to store original URLs to local paths for asset replacement
		const assetMap = new Map<string, string>();

		// Extract and download CSS files
		new Notice('Downloading CSS and assets...');
		const cssUrls = extractCssUrls(html, baseUrl);
		const cssContents: Array<{ url: string; content: string }> = [];

		// First pass: Download all external CSS files
		// We need to download CSS first to extract font and image URLs from it
		for (let i = 0; i < cssUrls.length; i++) {
			const cssUrl = cssUrls[i];
			try {
				const sanitizedCssUrl = sanitizeUrl(cssUrl);
				if (!sanitizedCssUrl) continue;

				const cssResponse = await requestUrl({
					url: sanitizedCssUrl,
					headers: {
						'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
					},
				});

				if (cssResponse.status >= 200 && cssResponse.status < 300) {
					cssContents.push({ url: cssUrl, content: cssResponse.text });
				}
			} catch {
				// Silently fail - CSS download is optional
			}
		}

		// Extract inline style tags from HTML
		// These are already in the HTML, so we just need to extract them for processing
		const inlineStyleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
		let styleMatch;
		while ((styleMatch = inlineStyleRegex.exec(html)) !== null) {
			const inlineCss = styleMatch[1];
			if (inlineCss.trim()) {
				cssContents.push({ url: baseUrl + '#inline', content: inlineCss });
			}
		}

		// Extract all asset URLs from CSS (fonts, images referenced in CSS)
		// This includes background images, fonts, and other resources
		const allAssetUrls = new Set<string>();
		cssContents.forEach(({ content, url }) => {
			// Extract font URLs
			const fontUrls = extractFontUrls(content, url);
			fontUrls.forEach(fontUrl => allAssetUrls.add(fontUrl));
			
			// Extract image URLs from CSS url() references
			const urlRegex = /url\(["']?([^"')]+)["']?\)/gi;
			let match;
			while ((match = urlRegex.exec(content)) !== null) {
				const assetUrl = match[1];
				if (!assetUrl.startsWith('data:') && !assetUrl.startsWith('http://') && !assetUrl.startsWith('https://')) {
					// Relative URL - resolve it
					const absoluteUrl = resolveUrl(assetUrl, url);
					allAssetUrls.add(absoluteUrl);
				} else if (assetUrl.startsWith('http://') || assetUrl.startsWith('https://')) {
					allAssetUrls.add(assetUrl);
				}
			}
		});

		// Extract image URLs from HTML
		const imageUrls = extractImageUrls(html, baseUrl);
		imageUrls.forEach(imgUrl => allAssetUrls.add(imgUrl));

		// Download all assets (images, fonts, etc.)
		const assetArray = Array.from(allAssetUrls);
		let assetIndex = 0;
		for (const assetUrl of assetArray) {
			if (!assetMap.has(assetUrl)) {
				// Determine file type and extension based on URL
				let ext = 'bin';
				let defaultExt = 'bin';
				if (assetUrl.match(/\.(woff|woff2|ttf|otf|eot)(\?|$)/i)) {
					ext = 'woff2';
					defaultExt = 'woff2';
				} else if (assetUrl.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?|$)/i)) {
					ext = 'png';
					defaultExt = 'png';
				} else if (assetUrl.match(/\.(css)(\?|$)/i)) {
					ext = 'css';
					defaultExt = 'css';
				}
				
				const assetFilename = assetUrlToFilename(assetUrl, defaultExt, assetIndex);
				const localPath = await downloadAsset(app, assetUrl, attachmentFolderPath, assetFilename);
				if (localPath) {
					assetMap.set(assetUrl, localPath);
					assetIndex++;
				}
			}
		}

		// Second pass: Process CSS and replace URLs with local paths
		const inlinedCss: string[] = [];
		cssContents.forEach(({ url, content }) => {
			let processedCss = content;
			// Replace all asset URLs with local paths in CSS
			assetMap.forEach((localPath, originalUrl) => {
				// Replace in url() references (escape special regex characters)
				processedCss = processedCss.replace(
					new RegExp(`url\\(["']?${originalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\)`, 'gi'),
					`url("${localPath}")`
				);
			});
			inlinedCss.push(`/* CSS from ${url} */\n${processedCss}`);
		});

		// Replace external CSS links with empty (we'll add all CSS in one style tag)
		// This removes <link rel="stylesheet"> tags since we're inlining everything
		html = html.replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, () => {
			// Remove external stylesheet links - we'll add inline styles
			return '';
		});

		// Remove inline style tags (we'll add all CSS in one style tag)
		// We're consolidating all CSS into a single <style> tag
		html = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, () => {
			return '';
		});

		// Add all inlined CSS to a style tag in the head
		// This creates a single consolidated stylesheet
		if (inlinedCss.length > 0) {
			const combinedCss = inlinedCss.join('\n\n');
			// Update asset URLs in CSS
			let processedCss = combinedCss;
			assetMap.forEach((localPath, originalUrl) => {
				processedCss = processedCss.replace(new RegExp(originalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), localPath);
			});
			
			// Insert style tag before </head> or at the beginning of <body>
			if (html.includes('</head>')) {
				html = html.replace('</head>', `<style>\n${processedCss}\n</style>\n</head>`);
			} else if (html.includes('<body')) {
				html = html.replace('<body', `<style>\n${processedCss}\n</style>\n<body`);
			} else {
				html = `<style>\n${processedCss}\n</style>\n${html}`;
			}
		}

		// Replace image URLs in HTML with local paths
		assetMap.forEach((localPath, originalUrl) => {
			// Replace in img src attributes
			html = html.replace(
				new RegExp(`(<img[^>]+src=["'])${originalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(["'][^>]*>)`, 'gi'),
				`$1${localPath}$2`
			);
			// Replace in CSS url() references (in case there are any remaining in inline styles)
			html = html.replace(
				new RegExp(`url\\(["']?${originalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\)`, 'gi'),
				`url("${localPath}")`
			);
		});

		// Generate filename with .webpage extension
		const filename = urlToFilename(sanitizedUrl) + '.webpage';
		const filePath = attachmentFolderPath 
			? normalizePath(attachmentFolderPath + '/' + filename)
			: filename;

		// Check if file already exists (update if it does, create if it doesn't)
		let webpageFile = app.vault.getAbstractFileByPath(filePath) as TFile;
		
		if (!webpageFile) {
			// Create the file
			webpageFile = await app.vault.create(filePath, html);
			new Notice(`Webpage snapshot saved: ${webpageFile.name}`);
		} else {
			// Update existing file
			await app.vault.modify(webpageFile, html);
			new Notice(`Webpage snapshot updated: ${webpageFile.name}`);
		}

		// Extract title from HTML for the markdown heading
		const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
		const pageTitle = titleMatch ? titleMatch[1].trim() : urlToFilename(sanitizedUrl);

		// Create markdown with reference to the webpage file
		// Uses a codeblock syntax that will be processed by the webpage-file renderer
		// Format: ```webpage-file\npath/to/file.webpage\n```
		const markdown = `# ${pageTitle}\n\n\`\`\`webpage-file\n${webpageFile.path}\n\`\`\`\n\n---\n\n_Source: [${sanitizedUrl}](${sanitizedUrl})_`;

		return markdown;
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Unknown error';
		throw new Error(`Failed to import HTML snapshot: ${message}`);
	}
}
