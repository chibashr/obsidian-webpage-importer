import { App, Modal, Setting, TFolder } from 'obsidian';

/**
 * Options for importing content
 */
export interface ImportOptions {
	/** Whether to insert into current note or create a new note */
	action: 'insert' | 'new-note';
	/** Filename for new note (only used if action is 'new-note') */
	filename?: string;
	/** Folder for new note (only used if action is 'new-note') */
	folder?: TFolder;
}

/**
 * Result from URL input dialog
 */
export interface ImportUrlResult {
	/** The URL to import from */
	url: string;
	/** Type of import: webpage (markdown) or html-snapshot */
	importType: 'webpage' | 'html-snapshot';
}

/**
 * Modal dialog for URL input with import type selection
 * 
 * Allows users to enter a URL and choose between importing as markdown
 * or as an HTML snapshot.
 */
export class UrlInputModal extends Modal {
	/** The result object that will be passed to onSubmit */
	result: ImportUrlResult;
	/** Callback function called when user submits the dialog */
	onSubmit: (result: ImportUrlResult) => void;

	/**
	 * Creates a new URL input modal
	 * 
	 * @param app - The Obsidian App instance
	 * @param onSubmit - Callback function called when user submits
	 */
	constructor(app: App, onSubmit: (result: ImportUrlResult) => void) {
		super(app);
		this.onSubmit = onSubmit;
		this.result = {
			url: '',
			importType: 'webpage', // Default to webpage import
		};
	}

	/**
	 * Called when the modal is opened
	 * Creates the dialog UI with URL input and import type selection
	 */
	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: 'Import from URL' });

		new Setting(contentEl)
			.setName('URL')
			.addText((text) => {
				text.inputEl.style.width = '100%';
				text.setPlaceholder('https://example.com');
				text.inputEl.addEventListener('keydown', (evt) => {
					if (evt.key === 'Enter') {
						evt.preventDefault();
						const input = contentEl.querySelector('input[type="text"]') as HTMLInputElement;
						if (input) {
							this.result.url = input.value;
							this.onSubmit(this.result);
						}
					}
				});
				text.onChange((value) => {
					this.result.url = value;
				});
			});

		// Import type selection
		const importTypeSetting = new Setting(contentEl)
			.setName('Import Type')
			.setDesc('Choose how to process the URL');

		importTypeSetting.addDropdown((dropdown) => {
			dropdown
				.addOption('webpage', 'Webpage as Markdown')
				.addOption('html-snapshot', 'Webpage as HTML Snapshot')
				.setValue(this.result.importType)
				.onChange((value) => {
					this.result.importType = value as 'webpage' | 'html-snapshot';
				});
		});

		new Setting(contentEl)
			.addButton((btn) =>
				btn
					.setButtonText('Import')
					.setCta()
					.onClick(() => {
						const input = contentEl.querySelector('input[type="text"]') as HTMLInputElement;
						if (input) {
							this.result.url = input.value;
							this.onSubmit(this.result);
						}
					})
			)
			.addButton((btn) =>
				btn
					.setButtonText('Cancel')
					.onClick(() => {
						this.close();
					})
			);
	}

	/**
	 * Called when the modal is closed
	 * Cleans up the dialog UI
	 */
	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}

/**
 * Modal dialog for choosing import options
 * 
 * Allows users to choose whether to insert content into the current note
 * or create a new note, and if creating a new note, specify the filename and folder.
 */
export class ImportOptionsModal extends Modal {
	/** The result object that will be passed to onSubmit */
	result: ImportOptions;
	/** Callback function called when user submits the dialog */
	onSubmit: (result: ImportOptions) => void;
	/** Default filename suggestion for new notes */
	defaultFilename: string;
	/** Default folder suggestion for new notes */
	defaultFolder: TFolder | null;

	/**
	 * Creates a new import options modal
	 * 
	 * @param app - The Obsidian App instance
	 * @param defaultFilename - Default filename to suggest
	 * @param defaultFolder - Default folder to suggest
	 * @param onSubmit - Callback function called when user submits
	 */
	constructor(
		app: App,
		defaultFilename: string,
		defaultFolder: TFolder | null,
		onSubmit: (result: ImportOptions) => void
	) {
		super(app);
		this.onSubmit = onSubmit;
		this.defaultFilename = defaultFilename;
		this.defaultFolder = defaultFolder;
		this.result = {
			action: 'insert',
		};
	}

	/**
	 * Called when the modal is opened
	 * Creates the dialog UI with action selection and filename/folder inputs
	 */
	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl('h2', { text: 'Import Options' });

		let filenameInput: HTMLInputElement;
		let folderInput: HTMLInputElement;

		new Setting(contentEl)
			.setName('Action')
			.addDropdown((dropdown) => {
				dropdown
					.addOption('insert', 'Insert into current note')
					.addOption('new-note', 'Create new note')
					.onChange((value) => {
						this.result.action = value as 'insert' | 'new-note';
						filenameInput.disabled = value === 'insert';
						folderInput.disabled = value === 'insert';
					});
			});

		new Setting(contentEl)
			.setName('Filename')
			.addText((text) => {
				filenameInput = text.inputEl;
				text.setPlaceholder('Enter filename');
				text.setValue(this.defaultFilename);
				text.inputEl.disabled = this.result.action === 'insert';
				text.onChange((value) => {
					this.result.filename = value;
				});
			});

		new Setting(contentEl)
			.setName('Folder')
			.addDropdown((dropdown) => {
				folderInput = dropdown.selectEl as any;
				folderInput.disabled = this.result.action === 'insert';
				
				const folders = this.app.vault.getAllFolders();
				dropdown.addOption('', 'Root');
				
				folders.forEach((folder) => {
					dropdown.addOption(folder.path, folder.path);
				});

				if (this.defaultFolder) {
					dropdown.setValue(this.defaultFolder.path);
					this.result.folder = this.defaultFolder;
				}

				dropdown.onChange((value) => {
					if (value) {
						const folder = this.app.vault.getAbstractFileByPath(value) as TFolder;
						this.result.folder = folder || undefined;
					} else {
						this.result.folder = undefined;
					}
				});
			});

		new Setting(contentEl)
			.addButton((btn) =>
				btn
					.setButtonText('Import')
					.setCta()
					.onClick(() => {
						this.onSubmit(this.result);
					})
			)
			.addButton((btn) =>
				btn
					.setButtonText('Cancel')
					.onClick(() => {
						this.close();
					})
			);
	}

	/**
	 * Called when the modal is closed
	 * Cleans up the dialog UI
	 */
	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}
}


