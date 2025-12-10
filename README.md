# Web Importer Plugin for Obsidian

A plugin for Obsidian that allows you to import webpages as clean markdown (without ads), import markdown files directly from URLs, and render live websites or HTML snapshots in codeblocks.

## Features

- **Import Webpages as Markdown**: Convert any webpage to clean, readable markdown using Mozilla Readability
- **Import HTML Snapshots**: Save complete webpage snapshots with all assets (CSS, images, fonts) as self-contained HTML files
- **Live Website Rendering**: Display live websites in codeblocks using iframes
- **HTML Snapshot Rendering**: Save and display static HTML snapshots of websites at import time
- **Flexible Import Options**: Choose to insert content into current note or create a new note
- **Configurable Settings**: Customize default import locations and codeblock types
- **Image Download**: Automatically download and save images when importing webpages
- **GitHub Gist Support**: Special handling for GitHub Gists to import raw markdown directly

## Installation

1. Copy this folder to your Obsidian vault's `.obsidian/plugins/` directory
2. Run `npm install` to install dependencies
3. Run `npm run build` to build the plugin
4. Enable the plugin in Obsidian's settings

## Usage

### Importing Webpages

1. Use the ribbon button (globe icon) or command palette
2. Select "Import Webpage as Markdown"
3. Enter the URL of the webpage
4. Choose to insert into current note or create a new note

### Importing HTML Snapshots

1. Use the ribbon button (globe icon) or command palette
2. Select "Import Webpage as Markdown"
3. Enter the URL of the webpage
4. Select "Webpage as HTML Snapshot" as the import type
5. Choose to insert into current note or create a new note

The snapshot will be saved as a `.webpage` file in your attachments folder with all assets downloaded.

### Codeblock Rendering

#### Live Website

Use the `webpage` or `website` codeblock language:

````markdown
```webpage
https://example.com
```
````

#### HTML Snapshot

Use the `webpage-snapshot` or `html-snapshot` codeblock language:

````markdown
```webpage-snapshot
https://example.com
```
````

The snapshot will be fetched and saved to your attachments folder (as configured in Obsidian settings) and displayed in the codeblock.

#### Saved Webpage File

To display a previously saved `.webpage` file, use the `webpage-file` codeblock:

````markdown
```webpage-file
Attachments/example-com-2024-01-01T12-00-00.webpage
```
````

## Settings

Access settings via Obsidian Settings > Web Importer:

- **Default import location**: Default folder for new imported notes (with autocomplete)
- **Default codeblock type**: Choose between live (iframe) or snapshot (HTML file)
- **Enable webpage import**: Toggle webpage import functionality
- **Enable codeblock renderers**: Toggle codeblock rendering functionality
- **Download images**: Automatically download and save images when importing webpages

## Development

See [docs/BUILD_INSTRUCTIONS.md](docs/BUILD_INSTRUCTIONS.md) for detailed build instructions.

### Build

```bash
npm run build
```

### Development Mode

```bash
npm run dev
```

## Author

chibashr

## License

MIT

