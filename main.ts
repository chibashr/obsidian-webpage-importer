import { Plugin } from 'obsidian';
import { DEFAULT_SETTINGS, WebImporterSettings, WebImporterSettingTab } from './src/settings';
import { importWebpageCommand } from './src/commands';
import { renderLiveWebpage } from './src/renderers/live-view';
import { renderSnapshotWebpage } from './src/renderers/snapshot';
import { renderWebpageFile } from './src/renderers/webpage-file';

/**
 * Web Importer Plugin for Obsidian
 * 
 * Allows users to import webpages as clean markdown, import markdown files from URLs,
 * and render live websites or HTML snapshots in codeblocks.
 * 
 * @example
 * ```typescript
 * // The plugin automatically registers commands and codeblock processors
 * // when loaded by Obsidian
 * ```
 */
export default class WebImporterPlugin extends Plugin {
	/** Plugin settings */
	settings: WebImporterSettings;

	/**
	 * Called when the plugin is loaded
	 * Registers commands, ribbon button, and codeblock processors
	 */
	async onload(): Promise<void> {
		await this.loadSettings();

		// Register commands
		this.addCommand({
			id: 'import-webpage',
			name: 'Import Webpage as Markdown',
			callback: () => importWebpageCommand(this.app, this),
		});

		// Add ribbon button
		this.addRibbonIcon('globe', 'Import Webpage', () => {
			importWebpageCommand(this.app, this);
		});

		// Register codeblock processors if enabled
		if (this.settings.enableCodeblockRenderers) {
			// Live webpage renderer (iframe)
			this.registerMarkdownCodeBlockProcessor('webpage', (source, el, ctx) => {
				renderLiveWebpage(source, el, ctx, this.app);
			});

			// Alias for webpage
			this.registerMarkdownCodeBlockProcessor('website', (source, el, ctx) => {
				renderLiveWebpage(source, el, ctx, this.app);
			});

			// HTML snapshot renderer
			this.registerMarkdownCodeBlockProcessor('webpage-snapshot', async (source, el, ctx) => {
				await renderSnapshotWebpage(source, el, ctx, this.app);
			});

			// Alias for webpage-snapshot
			this.registerMarkdownCodeBlockProcessor('html-snapshot', async (source, el, ctx) => {
				await renderSnapshotWebpage(source, el, ctx, this.app);
			});

			// Renderer for saved .webpage files
			this.registerMarkdownCodeBlockProcessor('webpage-file', async (source, el, ctx) => {
				await renderWebpageFile(source, el, ctx, this.app);
			});
		}

		// Add settings tab
		this.addSettingTab(new WebImporterSettingTab(this.app, this));
	}

	/**
	 * Called when the plugin is unloaded
	 * Performs any necessary cleanup
	 */
	onunload(): void {
		// Cleanup if needed
	}

	/**
	 * Loads plugin settings from disk
	 * Merges saved settings with default settings
	 */
	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	/**
	 * Saves plugin settings to disk
	 */
	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

