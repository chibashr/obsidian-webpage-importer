import { App, TFile, normalizePath, requestUrl } from 'obsidian';
import { sanitizeUrl, isValidUrl, urlToFilename } from '../utils/sanitize';

/**
 * Renders a static HTML snapshot
 * 
 * Fetches HTML from a URL, saves it to the attachments folder, and displays
 * it in an iframe. The HTML file is saved with a .html extension.
 * 
 * @param source - The URL to snapshot (from codeblock content)
 * @param el - The container element to render into
 * @param ctx - The codeblock context (unused)
 * @param app - The Obsidian App instance
 * @returns Promise that resolves when rendering is complete
 * 
 * @example
 * ```markdown
 * ```webpage-snapshot
 * https://example.com
 * ```
 * ```
 */
export async function renderSnapshotWebpage(
	source: string,
	el: HTMLElement,
	ctx: any,
	app: App
): Promise<void> {
	const url = source.trim();
	
	if (!url || !isValidUrl(url)) {
		el.createEl('div', {
			text: `Invalid URL: ${url}`,
			cls: 'web-importer-error',
		});
		return;
	}

	const sanitizedUrl = sanitizeUrl(url);
	if (!sanitizedUrl) {
		el.createEl('div', {
			text: `Could not sanitize URL: ${url}`,
			cls: 'web-importer-error',
		});
		return;
	}

	try {
		// Fetch HTML content using Obsidian's requestUrl (handles CORS)
		const response = await requestUrl({
			url: sanitizedUrl,
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
			},
		});

		if (response.status < 200 || response.status >= 300) {
			throw new Error(`HTTP error! status: ${response.status}`);
		}

		const html = response.text;

		// Get attachment folder path
		const activeFile = app.workspace.getActiveFile();
		let attachmentFolderPath: string;

		if (activeFile) {
			// Get attachment folder from vault config
			// @ts-ignore - getConfig exists at runtime but may not be in Obsidian types
			const attachmentFolder = (app.vault as any).getConfig?.('attachmentFolderPath') || '';
			
			if (attachmentFolder) {
				// Resolve relative paths
				if (attachmentFolder.startsWith('./')) {
					const noteFolder = activeFile.parent?.path || '';
					attachmentFolderPath = normalizePath(noteFolder + '/' + attachmentFolder.slice(2));
				} else {
					attachmentFolderPath = normalizePath(attachmentFolder);
				}
			} else {
				// Use same folder as current note
				attachmentFolderPath = activeFile.parent?.path || '';
			}
		} else {
			attachmentFolderPath = '';
		}

		// Generate filename
		const filename = urlToFilename(sanitizedUrl) + '.html';
		const filePath = attachmentFolderPath 
			? normalizePath(attachmentFolderPath + '/' + filename)
			: filename;

		// Check if file already exists
		let htmlFile = app.vault.getAbstractFileByPath(filePath) as TFile;
		
		if (!htmlFile) {
			// Create the file
			htmlFile = await app.vault.create(filePath, html);
		} else {
			// Update existing file
			await app.vault.modify(htmlFile, html);
		}

		// Create container for displaying HTML
		const container = el.createEl('div', {
			cls: 'web-importer-snapshot-container',
		});

		// Add link to the HTML file
		const linkContainer = container.createEl('div', {
			cls: 'web-importer-snapshot-link',
		});

		linkContainer.createEl('span', {
			text: 'Snapshot saved: ',
		});

		const link = linkContainer.createEl('a', {
			text: htmlFile.name,
			attr: {
				href: htmlFile.path,
			},
		});

		link.addEventListener('click', (evt) => {
			evt.preventDefault();
			app.workspace.openLinkText(htmlFile.path, '', false);
		});

		// Create iframe to display the HTML
		const iframe = container.createEl('iframe', {
			cls: 'web-importer-snapshot-iframe',
			attr: {
				sandbox: 'allow-same-origin allow-scripts',
			},
		});

		// Load HTML content into iframe using blob URL
		const blob = new Blob([html], { type: 'text/html' });
		const blobUrl = URL.createObjectURL(blob);
		iframe.src = blobUrl;

		// Clean up blob URL when iframe is removed
		const observer = new MutationObserver(() => {
			if (!el.contains(iframe)) {
				URL.revokeObjectURL(blobUrl);
				observer.disconnect();
			}
		});
		observer.observe(el, { childList: true, subtree: true });

	} catch (error) {
		const message = error instanceof Error ? error.message : 'Unknown error';
		el.createEl('div', {
			text: `Failed to create snapshot: ${message}`,
			cls: 'web-importer-error',
		});
	}
}

