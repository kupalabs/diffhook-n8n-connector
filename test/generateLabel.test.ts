import { describe, it, expect } from 'vitest';
import { generateLabel } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';

describe('generateLabel', () => {
	it('returns hostname for a bare domain', () => {
		expect(generateLabel('https://example.com')).toBe('example.com');
	});

	it('strips a leading "www." prefix', () => {
		expect(generateLabel('https://www.example.com')).toBe('example.com');
	});

	it('appends the first path segment when present', () => {
		expect(generateLabel('https://example.com/pricing')).toBe('example.com/pricing');
	});

	it('drops trailing slashes from the path', () => {
		expect(generateLabel('https://example.com/blog/')).toBe('example.com/blog');
	});

	it('keeps only the first path segment, ignoring deeper paths', () => {
		expect(generateLabel('https://example.com/blog/2026/04/launch')).toBe('example.com/blog');
	});

	it('caps the result at 20 characters with an ellipsis', () => {
		const result = generateLabel('https://very-long-subdomain.example.com/section/page');
		expect(result.length).toBeLessThanOrEqual(20);
		expect(result.endsWith('…')).toBe(true);
	});

	it('handles URLs without a protocol', () => {
		expect(generateLabel('example.com/blog')).toBe('example.com/blog');
	});

	it('handles URLs with ports', () => {
		expect(generateLabel('http://example.com:8080/api')).toBe('example.com/api');
	});

	it('falls back to truncated raw input when URL parsing fails', () => {
		const garbage = 'not a real url at all just words';
		const result = generateLabel(garbage);
		expect(result.length).toBeLessThanOrEqual(20);
	});

	it('returns a sentinel for empty input', () => {
		expect(generateLabel('')).toBe('Untitled monitor');
		expect(generateLabel('   ')).toBe('Untitled monitor');
	});

	it('handles RSS / sitemap-style URLs', () => {
		expect(generateLabel('https://blog.example.com/rss.xml')).toBe('blog.example.com/rs…');
		expect(generateLabel('https://example.com/sitemap.xml')).toBe('example.com/sitemap…');
	});

	it('never exceeds 20 characters for any reasonable URL', () => {
		const inputs = [
			'https://github.com/anthropics/claude-code',
			'https://stripe.com/docs/api/charges',
			'https://api.openai.com/v1/chat/completions',
			'https://news.ycombinator.com/newest',
		];
		for (const url of inputs) {
			expect(generateLabel(url).length).toBeLessThanOrEqual(20);
		}
	});
});
