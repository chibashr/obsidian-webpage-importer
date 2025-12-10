import { sanitizeUrl, isValidUrl } from '../utils/sanitize';

/**
 * Renders a live website in an iframe
 * 
 * Creates an iframe that displays a live webpage. The iframe is sandboxed
 * for security but allows scripts, forms, and popups.
 * 
 * @param source - The URL to display (from codeblock content)
 * @param el - The container element to render into
 * @param ctx - The codeblock context (unused)
 * @param app - The Obsidian App instance (unused)
 * 
 * @example
 * ```markdown
 * ```webpage
 * https://example.com
 * ```
 * ```
 */
export function renderLiveWebpage(
	source: string,
	el: HTMLElement,
	ctx: any,
	app: any
): void {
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

	// Create container
	const container = el.createEl('div', {
		cls: 'web-importer-live-container',
	});

	// Create iframe
	const iframe = container.createEl('iframe', {
		cls: 'web-importer-live-iframe',
		attr: {
			src: sanitizedUrl,
			sandbox: 'allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox',
			loading: 'lazy',
		},
	});

	// Add error handling
	iframe.addEventListener('error', () => {
		container.empty();
		container.createEl('div', {
			text: `Failed to load: ${sanitizedUrl}`,
			cls: 'web-importer-error',
		});
	});

	// Add loading indicator
	const loading = container.createEl('div', {
		text: 'Loading...',
		cls: 'web-importer-loading',
	});

	iframe.addEventListener('load', () => {
		loading.remove();
	});
}

