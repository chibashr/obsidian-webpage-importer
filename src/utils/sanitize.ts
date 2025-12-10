/**
 * URL sanitization utilities for security
 * 
 * Provides functions to validate and sanitize URLs before use to prevent
 * security issues like XSS attacks or protocol-based exploits.
 */

/**
 * Validates if a URL is safe to use
 * 
 * Only allows http and https protocols. Rejects javascript:, data:, file:, etc.
 * 
 * @param urlString - The URL string to validate
 * @returns true if the URL is valid and uses http/https protocol, false otherwise
 * 
 * @example
 * ```typescript
 * isValidUrl('https://example.com'); // true
 * isValidUrl('javascript:alert(1)'); // false
 * isValidUrl('not-a-url'); // false
 * ```
 */
export function isValidUrl(urlString: string): boolean {
	try {
		const url = new URL(urlString);
		// Only allow http and https protocols
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}

/**
 * Sanitizes a URL string
 * 
 * Trims whitespace and adds https:// protocol if missing.
 * Validates the URL and returns null if invalid.
 * 
 * @param urlString - The URL string to sanitize
 * @returns Sanitized URL string or null if invalid
 * 
 * @example
 * ```typescript
 * sanitizeUrl('example.com'); // 'https://example.com'
 * sanitizeUrl('  https://example.com  '); // 'https://example.com'
 * sanitizeUrl('javascript:alert(1)'); // null
 * ```
 */
export function sanitizeUrl(urlString: string): string | null {
	if (!urlString || typeof urlString !== 'string') {
		return null;
	}

	// Trim whitespace
	urlString = urlString.trim();

	// Add protocol if missing
	if (!urlString.match(/^https?:\/\//i)) {
		urlString = 'https://' + urlString;
	}

	if (!isValidUrl(urlString)) {
		return null;
	}

	return urlString;
}

/**
 * Generates a safe filename from a URL
 * 
 * Extracts the domain name and adds a timestamp to create a unique,
 * filesystem-safe filename. Removes special characters and limits length.
 * 
 * @param url - The URL to convert to a filename
 * @returns A safe filename string (e.g., 'example-com-2024-01-01T12-00-00')
 * 
 * @example
 * ```typescript
 * urlToFilename('https://example.com/page'); 
 * // Returns something like 'example-com-2024-01-01T12-00-00'
 * ```
 */
export function urlToFilename(url: string): string {
	try {
		const urlObj = new URL(url);
		let domain = urlObj.hostname.replace(/^www\./, '');
		domain = domain.replace(/[^a-z0-9-]/gi, '-');
		
		const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
		return `${domain}-${timestamp}`;
	} catch {
		const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
		return `webpage-${timestamp}`;
	}
}

