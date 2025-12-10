import { App, TFolder } from 'obsidian';

/**
 * Creates an autocomplete text input for folder paths
 * 
 * Creates an input field with autocomplete functionality that suggests
 * folder paths from the vault as the user types. Supports keyboard navigation
 * (arrow keys, enter, escape) and mouse selection.
 * 
 * @param containerEl - The container element to append the input to
 * @param app - The Obsidian App instance
 * @param value - Initial value for the input
 * @param onChange - Callback function called when the value changes
 * @returns The created HTML input element
 * 
 * @example
 * ```typescript
 * const input = createAutocompleteTextInput(container, app, '', (value) => {
 *   console.log('Selected folder:', value);
 * });
 * ```
 */
export function createAutocompleteTextInput(
	containerEl: HTMLElement,
	app: App,
	value: string,
	onChange: (value: string) => void
): HTMLInputElement {
	const input = containerEl.createEl('input', {
		type: 'text',
		cls: 'web-importer-autocomplete-input',
		value: value,
	});

	const suggestionsEl = containerEl.createEl('div', {
		cls: 'web-importer-autocomplete-suggestions',
	});

	let currentSuggestions: TFolder[] = [];
	let selectedIndex = -1;

	function updateSuggestions(query: string) {
		// Clear previous suggestions
		suggestionsEl.empty();
		currentSuggestions = [];
		selectedIndex = -1;

		if (!query || query.trim().length === 0) {
			// Show all folders
			const allFolders = app.vault.getAllFolders();
			currentSuggestions = allFolders.slice(0, 10); // Limit to 10
		} else {
			// Filter folders by query
			const queryLower = query.toLowerCase();
			const allFolders = app.vault.getAllFolders();
			currentSuggestions = allFolders.filter(folder => 
				folder.path.toLowerCase().includes(queryLower)
			).slice(0, 10);
		}

		// Display suggestions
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
					onChange(folder.path);
					suggestionsEl.empty();
					currentSuggestions = [];
					input.focus();
				});

				suggestion.addEventListener('mouseenter', () => {
					// Remove previous selection
					suggestionsEl.querySelectorAll('.is-selected').forEach(el => {
						el.classList.remove('is-selected');
					});
					suggestion.classList.add('is-selected');
					selectedIndex = index;
				});
			});
		} else {
			suggestionsEl.empty();
		}
	}

	// Update suggestions on input
	input.addEventListener('input', (e) => {
		const value = (e.target as HTMLInputElement).value;
		onChange(value);
		updateSuggestions(value);
	});

	// Handle keyboard navigation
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
			onChange(currentSuggestions[selectedIndex].path);
			suggestionsEl.empty();
			currentSuggestions = [];
			selectedIndex = -1;
		} else if (e.key === 'Escape') {
			suggestionsEl.empty();
			currentSuggestions = [];
			selectedIndex = -1;
		}
	});

	// Hide suggestions when clicking outside
	document.addEventListener('click', (e) => {
		if (!containerEl.contains(e.target as Node)) {
			suggestionsEl.empty();
			currentSuggestions = [];
		}
	});

	// Initial suggestions
	updateSuggestions(value);

	return input;
}

