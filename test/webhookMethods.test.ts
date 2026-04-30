import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { DiffHookTrigger } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';
import { createHookContext } from './helpers/mockHookContext';

const node = new DiffHookTrigger();
const { checkExists, create, delete: deleteHook } = node.webhookMethods.default;

const minimalWebpageParams = {
	monitorType: 'webpage' as const,
	url: 'https://example.com',
	intervalMinutes: 60,
	alertMode: 'any' as const,
	alertPrompt: '',
	cssSelector: '',
	jsRendering: false,
};

describe('webhookMethods.default.checkExists', () => {
	it('returns false when monitorId is missing', async () => {
		const { context } = createHookContext({ staticData: {} });
		await expect(checkExists.call(context)).resolves.toBe(false);
	});

	it('returns true when monitorId is present', async () => {
		const { context } = createHookContext({ staticData: { monitorId: 'mon_xyz' } });
		await expect(checkExists.call(context)).resolves.toBe(true);
	});
});

describe('webhookMethods.default.create', () => {
	let httpRequest: ReturnType<typeof vi.fn>;
	beforeEach(() => {
		httpRequest = vi.fn().mockResolvedValue({ id: 'mon_new' });
	});

	it('persists the returned monitor id in static data', async () => {
		const staticData: Record<string, unknown> = {};
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			staticData,
			httpRequest,
		});

		await expect(create.call(context)).resolves.toBe(true);
		expect(staticData.monitorId).toBe('mon_new');
	});

	it('throws when DiffHook returns no id', async () => {
		httpRequest.mockResolvedValueOnce({});
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/did not return a monitor id/i);
	});

	it('throws when DiffHook returns a non-string id', async () => {
		httpRequest.mockResolvedValueOnce({ id: 123 });
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/did not return a monitor id/i);
	});

	it('throws a NodeOperationError when webhook URL is unavailable', async () => {
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			webhookUrl: null,
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/WEBHOOK_URL/);
		expect(httpRequest).not.toHaveBeenCalled();
	});

	it('throws on unknown monitor type', async () => {
		const { context } = createHookContext({
			parameters: { ...minimalWebpageParams, monitorType: 'mystery' },
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/Unknown monitor type/);
		expect(httpRequest).not.toHaveBeenCalled();
	});

	it('sends Authorization header with Bearer token in API key mode', async () => {
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: 'sk_live_123', baseUrl: 'https://diffhook.com' },
			httpRequest,
		});
		await create.call(context);
		const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(opts.headers).toEqual({
			Authorization: 'Bearer sk_live_123',
			'Content-Type': 'application/json',
		});
		expect(opts.json).toBe(true);
	});
});

describe('webhookMethods.default.delete', () => {
	it('returns true and clears static data when monitor exists', async () => {
		const httpRequest = vi.fn().mockResolvedValue({});
		const staticData: Record<string, unknown> = { monitorId: 'mon_to_delete' };
		const { context } = createHookContext({ staticData, httpRequest });

		await expect(deleteHook.call(context)).resolves.toBe(true);

		const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(opts.method).toBe('DELETE');
		expect(opts.url).toBe('https://diffhook.com/api/monitors/mon_to_delete');
		expect(staticData.monitorId).toBeUndefined();
	});

	it('returns true without HTTP call when no monitorId is stored', async () => {
		const httpRequest = vi.fn();
		const { context } = createHookContext({ staticData: {}, httpRequest });
		await expect(deleteHook.call(context)).resolves.toBe(true);
		expect(httpRequest).not.toHaveBeenCalled();
	});

	it('treats httpCode 404 as already-deleted (idempotent)', async () => {
		const httpRequest = vi.fn().mockRejectedValue({ httpCode: '404', message: 'not found' });
		const staticData: Record<string, unknown> = { monitorId: 'mon_gone' };
		const { context } = createHookContext({ staticData, httpRequest });
		await expect(deleteHook.call(context)).resolves.toBe(true);
		expect(staticData.monitorId).toBeUndefined();
	});

	it('treats statusCode 404 as already-deleted (idempotent)', async () => {
		const httpRequest = vi.fn().mockRejectedValue({ statusCode: 404, message: 'not found' });
		const staticData: Record<string, unknown> = { monitorId: 'mon_gone' };
		const { context } = createHookContext({ staticData, httpRequest });
		await expect(deleteHook.call(context)).resolves.toBe(true);
		expect(staticData.monitorId).toBeUndefined();
	});

	it('rethrows non-404 errors and keeps monitorId', async () => {
		const httpRequest = vi.fn().mockRejectedValue({ httpCode: '500', message: 'boom' });
		const staticData: Record<string, unknown> = { monitorId: 'mon_keep' };
		const { context } = createHookContext({ staticData, httpRequest });
		await expect(deleteHook.call(context)).rejects.toBeTruthy();
		expect(staticData.monitorId).toBe('mon_keep');
	});
});
