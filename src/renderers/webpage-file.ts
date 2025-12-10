import { App, TFile } from 'obsidian';

/**
 * Renders a saved .webpage file in a codeblock
 * 
 * Loads a previously saved .webpage file from the vault and displays
 * its HTML content in an iframe. The file should have been created
 * by the HTML snapshot importer.
 * 
 * @param source - The vault path to the .webpage file (from codeblock content)
 * @param el - The container element to render into
 * @param ctx - The codeblock context (unused)
 * @param app - The Obsidian App instance
 * @returns Promise that resolves when rendering is complete
 * 
 * @example
 * ```markdown
 * ```webpage-file
 * Attachments/example-com-2024-01-01T12-00-00.webpage
 * ```
 * ```
 */
export async function renderWebpageFile(
	source: string,
	el: HTMLElement,
	ctx: any,
	app: App
): Promise<void> {
	const filePath = source.trim();
	
	if (!filePath) {
		el.createEl('div', {
			text: 'No file path provided',
			cls: 'web-importer-error',
		});
		return;
	}

	try {
		// Get the file
		const webpageFile = app.vault.getAbstractFileByPath(filePath) as TFile;
		
		if (!webpageFile || !(webpageFile instanceof TFile)) {
			el.createEl('div', {
				text: `File not found: ${filePath}`,
				cls: 'web-importer-error',
			});
			return;
		}

		// Read the file content
		const html = await app.vault.read(webpageFile);

		// Create container for displaying HTML
		const container = el.createEl('div', {
			cls: 'web-importer-webpage-container',
		});

		// Add link to the webpage file
		const linkContainer = container.createEl('div', {
			cls: 'web-importer-snapshot-link',
		});

		linkContainer.createEl('span', {
			text: 'Webpage file: ',
		});

		const link = linkContainer.createEl('a', {
			text: webpageFile.name,
			attr: {
				href: webpageFile.path,
			},
		});

		link.addEventListener('click', (evt) => {
			evt.preventDefault();
			app.workspace.openLinkText(webpageFile.path, '', false);
		});

		// Create iframe to display the HTML
		const iframe = container.createEl('iframe', {
			cls: 'web-importer-webpage-iframe',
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
			text: `Failed to render webpage file: ${message}`,
			cls: 'web-importer-error',
		});
	}
}

