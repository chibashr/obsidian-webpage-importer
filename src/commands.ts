import { App, Notice, TFile, TFolder, MarkdownView } from 'obsidian';
import { importWebpageAsMarkdown } from './importers/webpage';
import { importWebpageAsHtmlSnapshot } from './importers/html-snapshot';
import { UrlInputModal, ImportOptionsModal } from './utils/dialog';
import { urlToFilename } from './utils/sanitize';
import WebImporterPlugin from '../main';

/**
 * Unified command to import content from a URL
 * 
 * Supports importing webpages as markdown or HTML snapshots.
 * Shows a dialog for URL input and import type selection, then prompts
 * the user to choose whether to insert into current note or create a new note.
 * 
 * @param app - The Obsidian App instance
 * @param plugin - The WebImporterPlugin instance
 * @param defaultImportType - Default import type to pre-select in the dialog
 * @returns Promise that resolves when the import process completes or is cancelled
 * 
 * @example
 * ```typescript
 * await importFromUrlCommand(app, plugin, 'webpage');
 * ```
 */
export async function importFromUrlCommand(
	app: App,
	plugin: WebImporterPlugin,
	defaultImportType: 'webpage' | 'html-snapshot' = 'webpage'
): Promise<void> {
	const urlModal = new UrlInputModal(app, async (result) => {
		urlModal.close();

		if (!result.url) {
			return;
		}

		// Check if the selected import type is enabled
		if ((result.importType === 'webpage' || result.importType === 'html-snapshot') && !plugin.settings.enableWebpageImport) {
			new Notice('Webpage import is disabled in settings');
			return;
		}

		try {
			let markdown: string;
			const activeFile = app.workspace.getActiveFile();

			if (result.importType === 'webpage') {
				new Notice('Importing webpage as markdown...');
				markdown = await importWebpageAsMarkdown(
					result.url,
					app,
					activeFile,
					plugin.settings.downloadImages
				);
			} else {
				// html-snapshot
				new Notice('Importing webpage as HTML snapshot...');
				markdown = await importWebpageAsHtmlSnapshot(
					result.url,
					app,
					activeFile
				);
			}

			// Get default filename from URL
			const defaultFilename = urlToFilename(result.url);

			// Get default folder
			let defaultFolder: TFolder | null = null;
			if (plugin.settings.defaultImportLocation) {
				const folder = app.vault.getAbstractFileByPath(
					plugin.settings.defaultImportLocation
				);
				if (folder instanceof TFolder) {
					defaultFolder = folder;
				}
			}

			// Show import options dialog
			const optionsModal = new ImportOptionsModal(
				app,
				defaultFilename,
				defaultFolder,
				async (options) => {
					optionsModal.close();

					if (options.action === 'insert') {
						// Insert into current note
						const activeView = app.workspace.getActiveViewOfType(MarkdownView);
						if (activeView && activeView.editor) {
							const cursor = activeView.editor.getCursor();
							activeView.editor.replaceRange(markdown, cursor);
							const successMessage = 
								result.importType === 'webpage' ? 'Webpage imported successfully' :
								'HTML snapshot imported successfully';
							new Notice(successMessage);
						} else {
							new Notice('No active note to insert into');
						}
					} else {
						// Create new note
						const filename = options.filename || defaultFilename;
						const folder = options.folder;
						const filePath = folder ? `${folder.path}/${filename}.md` : `${filename}.md`;

						try {
							const file = await app.vault.create(filePath, markdown);
							await app.workspace.openLinkText(file.path, '', false);
							const successMessage = 
								result.importType === 'webpage' ? 'Webpage imported successfully' :
								'HTML snapshot imported successfully';
							new Notice(successMessage);
						} catch (error) {
							new Notice(`Failed to create note: ${error}`);
						}
					}
				}
			);

			optionsModal.open();
		} catch (error) {
			const errorType = 
				result.importType === 'webpage' ? 'webpage' :
				'HTML snapshot';
			new Notice(`Failed to import ${errorType}: ${error}`);
		}
	});

	// Set default import type if provided
	if (defaultImportType) {
		urlModal.result.importType = defaultImportType;
	}

	urlModal.open();
}

/**
 * Command to import a webpage as markdown
 * 
 * This is a convenience wrapper around `importFromUrlCommand` that defaults
 * to importing as markdown. It's the command registered in the plugin's
 * command palette and ribbon button.
 * 
 * @param app - The Obsidian App instance
 * @param plugin - The WebImporterPlugin instance
 * @returns Promise that resolves when the import process completes or is cancelled
 * 
 * @example
 * ```typescript
 * // Called from plugin command or ribbon button
 * await importWebpageCommand(app, plugin);
 * ```
 */
export async function importWebpageCommand(
	app: App,
	plugin: WebImporterPlugin
): Promise<void> {
	return importFromUrlCommand(app, plugin, 'webpage');
}


