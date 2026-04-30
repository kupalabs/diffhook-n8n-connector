import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { DiffHookTrigger } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';
import { createHookContext } from './helpers/mockHookContext';

const node = new DiffHookTrigger();
const create = node.webhookMethods.default.create;

const baseSharedParams = {
	url: 'https://example.com',
	intervalMinutes: 30,
	alertMode: 'any' as const,
	alertPrompt: '',
};

function postRequestBody(
	httpRequest: ReturnType<typeof vi.fn>,
	expectedPath: string,
): Record<string, unknown> {
	expect(httpRequest).toHaveBeenCalledOnce();
	const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
	expect(opts.method).toBe('POST');
	expect(opts.url).toBe(`https://diffhook.com${expectedPath}`);
	return opts.body as Record<string, unknown>;
}

describe('buildMonitorBody (via webhookMethods.create)', () => {
	let httpRequest: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		httpRequest = vi.fn().mockResolvedValue({ id: 'mon_abc123' });
	});

	describe('webpage monitor', () => {
		it('serializes minimal webpage body', async () => {
			const { context, staticData } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'webpage',
					cssSelector: '',
					jsRendering: false,
				},
				httpRequest,
			});

			const result = await create.call(context);
			expect(result).toBe(true);
			expect(staticData.monitorId).toBe('mon_abc123');

			const body = postRequestBody(httpRequest, '/api/monitors/webpage');
			expect(body).toEqual({
				label: 'example.com',
				url: 'https://example.com',
				interval_minutes: 30,
				alert_mode: 'any',
				notification_config: { webhook_url: 'https://n8n.local/webhook/diffhook' },
				js_rendering: false,
			});
			expect(body).not.toHaveProperty('css_selector');
		});

		it('includes css_selector and js_rendering when set', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'webpage',
					cssSelector: '#price',
					jsRendering: true,
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/webpage');
			expect(body).toMatchObject({
				css_selector: '#price',
				js_rendering: true,
			});
		});
	});

	describe('jsonApi monitor', () => {
		it('serializes a full jsonApi body', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'jsonApi',
					jsonSelector: '$.data.items',
					identityKey: 'id',
					trackAdditionsOnly: true,
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/json-api');
			expect(body).toMatchObject({
				json_selector: '$.data.items',
				identity_key: 'id',
				track_additions_only: true,
			});
		});

		it('omits identity_key and track_additions_only when not provided', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'jsonApi',
					jsonSelector: '$.items',
					identityKey: '',
					trackAdditionsOnly: false,
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/json-api');
			expect(body.json_selector).toBe('$.items');
			expect(body).not.toHaveProperty('identity_key');
			expect(body).not.toHaveProperty('track_additions_only');
		});
	});

	describe('rss monitor', () => {
		it('parses keyword filters into a trimmed array', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'rss',
					maxItems: 25,
					itemIdentityField: 'guid',
					keywordFilters: ' launch ,  pricing,beta ,  ',
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/rss');
			expect(body).toMatchObject({
				max_items: 25,
				item_identity_field: 'guid',
				keyword_filters: ['launch', 'pricing', 'beta'],
			});
		});

		it('omits keyword_filters when blank', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'rss',
					maxItems: 10,
					itemIdentityField: 'link',
					keywordFilters: '',
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/rss');
			expect(body).not.toHaveProperty('keyword_filters');
			expect(body.item_identity_field).toBe('link');
		});

		it('omits keyword_filters when only commas/whitespace are present', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'rss',
					maxItems: 10,
					itemIdentityField: 'link',
					keywordFilters: ' , ,, ',
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/rss');
			expect(body).not.toHaveProperty('keyword_filters');
		});
	});

	describe('sitemap monitor', () => {
		it('includes filter_pattern when set', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'sitemap',
					filterPattern: '/blog/',
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/sitemap');
			expect(body.filter_pattern).toBe('/blog/');
		});

		it('omits filter_pattern when blank', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'sitemap',
					filterPattern: '',
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/sitemap');
			expect(body).not.toHaveProperty('filter_pattern');
		});
	});

	describe('alert mode', () => {
		it('includes alert_prompt only for custom mode', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					alertMode: 'custom',
					alertPrompt: 'Trigger when partnership announced',
					monitorType: 'webpage',
					cssSelector: '',
					jsRendering: false,
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/webpage');
			expect(body.alert_mode).toBe('custom');
			expect(body.alert_prompt).toBe('Trigger when partnership announced');
		});

		it('rejects custom alert mode with empty prompt', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					alertMode: 'custom',
					alertPrompt: '   ',
					monitorType: 'webpage',
					cssSelector: '',
					jsRendering: false,
				},
				httpRequest,
			});

			await expect(create.call(context)).rejects.toThrow(/Alert Prompt is required/i);
			expect(httpRequest).not.toHaveBeenCalled();
		});

		it('does not include alert_prompt when alertMode is not custom', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					alertMode: 'price',
					alertPrompt: 'leftover prompt',
					monitorType: 'webpage',
					cssSelector: '',
					jsRendering: false,
				},
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/webpage');
			expect(body.alert_mode).toBe('price');
			expect(body).not.toHaveProperty('alert_prompt');
		});
	});

	describe('shared fields', () => {
		it('always includes notification_config.webhook_url from getNodeWebhookUrl', async () => {
			const { context } = createHookContext({
				parameters: {
					...baseSharedParams,
					monitorType: 'webpage',
					cssSelector: '',
					jsRendering: false,
				},
				webhookUrl: 'https://custom-host.example/webhook/abc',
				httpRequest,
			});

			await create.call(context);
			const body = postRequestBody(httpRequest, '/api/monitors/webpage');
			expect(body.notification_config).toEqual({ webhook_url: 'https://custom-host.example/webhook/abc' });
		});
	});
});
