# Build Instructions

## Prerequisites

1. Install Node.js (version 16 or higher)
2. Ensure npm is available in your PATH

## Building the Plugin

1. Open a terminal in the plugin directory
2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the plugin:
   ```bash
   npm run build
   ```

This will create `main.js` which Obsidian needs to load the plugin.

## Development Mode

For development with auto-rebuild on file changes:
```bash
npm run dev
```

## Notes

- Mercury Parser is optional - the plugin will work without it using Turndown as a fallback
- If Mercury Parser fails to load, the plugin will automatically use the basic HTML-to-Markdown conversion
- The plugin requires Obsidian 0.15.0 or higher

