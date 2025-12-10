import { App, PluginSettingTab, Setting, TFolder } from 'obsidian';
import WebImporterPlugin from '../main';

/**
 * Plugin settings interface
 * 
 * Defines all configurable options for the Web Importer plugin.
 */
export interface WebImporterSettings {
	/** Default folder path for new imported notes (empty string = root) */
	defaultImportLocation: string;
	/** Default codeblock rendering type: 'live' for iframe or 'snapshot' for HTML file */
	defaultCodeblockType: 'live' | 'snapshot';
	/** Whether webpage import functionality is enabled */
	enableWebpageImport: boolean;
	/** Whether codeblock renderers are enabled */
	enableCodeblockRenderers: boolean;
	/** Whether to automatically download images when importing webpages */
	downloadImages: boolean;
}

/**
 * Default settings values
 * 
 * Used when the plugin is first installed or when settings are reset.
 */
export const DEFAULT_SETTINGS: WebImporterSettings = {
	defaultImportLocation: '',
	defaultCodeblockType: 'live',
	enableWebpageImport: true,
	enableCodeblockRenderers: true,
	downloadImages: true,
};

/**
 * Settings tab for the Web Importer plugin
 * 
 * Provides a UI in Obsidian's settings for configuring plugin options.
 * Includes an autocomplete-enabled folder picker for default import location.
 */
export class WebImporterSettingTab extends PluginSettingTab {
	/** Reference to the plugin instance */
	plugin: WebImporterPlugin;

	/**
	 * Creates a new settings tab
	 * 
	 * @param app - The Obsidian App instance
	 * @param plugin - The WebImporterPlugin instance
	 */
	constructor(app: App, plugin: WebImporterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	/**
	 * Displays the settings UI
	 * 
	 * Called by Obsidian when the settings tab is opened.
	 * Creates all setting controls including the autocomplete folder picker.
	 */
	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		containerEl.createEl('h2', { text: 'Web Importer Settings' });

		// Default import location with autocomplete
		const importLocationSetting = new Setting(containerEl)
			.setName('Default import location')
			.setDesc('Default folder for new imported notes (autocomplete enabled)');

		const inputContainer = importLocationSetting.controlEl.createDiv({
			cls: 'web-importer-autocomplete-container',
		});

		const input = inputContainer.createEl('input', {
			type: 'text',
			cls: 'web-importer-autocomplete-input',
			value: this.plugin.settings.defaultImportLocation,
			attr: { placeholder: 'Example: Notes/Imports' },
		});

		const suggestionsEl = inputContainer.createEl('div', {
			cls: 'web-importer-autocomplete-suggestions',
		});

		let currentSuggestions: TFolder[] = [];
		let selectedIndex = -1;

		const updateSuggestions = (query: string) => {
			suggestionsEl.empty();
			currentSuggestions = [];
			selectedIndex = -1;

			if (!query || query.trim().length === 0) {
				const allFolders = this.app.vault.getAllFolders();
				currentSuggestions = allFolders.slice(0, 10);
			} else {
				const queryLower = query.toLowerCase();
				const allFolders = this.app.vault.getAllFolders();
				currentSuggestions = allFolders.filter(folder => 
					folder.path.toLowerCase().includes(queryLower)
				).slice(0, 10);
			}

			if (currentSuggestions.length > 0) {
				currentSuggestions.forEach((folder, index) => {
					const suggestion = suggestionsEl.createEl('div', {
						cls: 'web-importer-autocomplete-suggestion',
						text: folder.path,
					});

					if (index === selectedIndex) {
						suggestion.classList.add('is-selected');
					}

					suggestion.addEventListener('click', () => {
						input.value = folder.path;
						this.plugin.settings.defaultImportLocation = folder.path;
						this.plugin.saveSettings();
						suggestionsEl.empty();
						currentSuggestions = [];
						input.focus();
					});

					suggestion.addEventListener('mouseenter', () => {
						suggestionsEl.querySelectorAll('.is-selected').forEach(el => {
							el.classList.remove('is-selected');
						});
						suggestion.classList.add('is-selected');
						selectedIndex = index;
					});
				});
			}
		};

		input.addEventListener('input', (e) => {
			const value = (e.target as HTMLInputElement).value;
			this.plugin.settings.defaultImportLocation = value;
			this.plugin.saveSettings();
			updateSuggestions(value);
		});

		input.addEventListener('keydown', (e) => {
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				selectedIndex = Math.min(selectedIndex + 1, currentSuggestions.length - 1);
				updateSuggestions(input.value);
				const selected = suggestionsEl.querySelectorAll('.web-importer-autocomplete-suggestion')[selectedIndex] as HTMLElement;
				if (selected) {
					selected.scrollIntoView({ block: 'nearest' });
				}
			} else if (e.key === 'ArrowUp') {
				e.preventDefault();
				selectedIndex = Math.max(selectedIndex - 1, -1);
				updateSuggestions(input.value);
			} else if (e.key === 'Enter' && selectedIndex >= 0 && currentSuggestions[selectedIndex]) {
				e.preventDefault();
				input.value = currentSuggestions[selectedIndex].path;
				this.plugin.settings.defaultImportLocation = currentSuggestions[selectedIndex].path;
				this.plugin.saveSettings();
				suggestionsEl.empty();
				currentSuggestions = [];
				selectedIndex = -1;
			} else if (e.key === 'Escape') {
				suggestionsEl.empty();
				currentSuggestions = [];
				selectedIndex = -1;
			}
		});

		document.addEventListener('click', (e) => {
			if (!inputContainer.contains(e.target as Node)) {
				suggestionsEl.empty();
				currentSuggestions = [];
			}
		});

		updateSuggestions(this.plugin.settings.defaultImportLocation);

		new Setting(containerEl)
			.setName('Default codeblock type')
			.setDesc('Default rendering type for webpage codeblocks')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('live', 'Live (iframe)')
					.addOption('snapshot', 'Snapshot (HTML file)')
					.setValue(this.plugin.settings.defaultCodeblockType)
					.onChange(async (value) => {
						this.plugin.settings.defaultCodeblockType = value as 'live' | 'snapshot';
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName('Enable webpage import')
			.setDesc('Allow importing webpages as markdown')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableWebpageImport)
					.onChange(async (value) => {
						this.plugin.settings.enableWebpageImport = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName('Enable codeblock renderers')
			.setDesc('Enable rendering of webpage codeblocks')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableCodeblockRenderers)
					.onChange(async (value) => {
						this.plugin.settings.enableCodeblockRenderers = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName('Download images when importing')
			.setDesc('Automatically download and save images to attachments folder when importing webpages')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.downloadImages)
					.onChange(async (value) => {
						this.plugin.settings.downloadImages = value;
						await this.plugin.saveSettings();
					})
			);
	}
}

