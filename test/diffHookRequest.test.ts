import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { DiffHookTrigger } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';
import { createHookContext } from './helpers/mockHookContext';

const node = new DiffHookTrigger();
const create = node.webhookMethods.default.create;

const minimalWebpageParams = {
	monitorType: 'webpage' as const,
	url: 'https://example.com',
	intervalMinutes: 60,
	alertMode: 'any' as const,
	alertPrompt: '',
	cssSelector: '',
	jsRendering: false,
};

describe('diffHookRequest — API Key mode', () => {
	let httpRequest: ReturnType<typeof vi.fn>;
	beforeEach(() => {
		httpRequest = vi.fn().mockResolvedValue({ id: 'mon_x' });
	});

	it('uses Client Secret as bearer token without /api/n8n/install call', async () => {
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: 'sk_abc', baseUrl: 'https://diffhook.com' },
			httpRequest,
		});
		await create.call(context);
		expect(httpRequest).toHaveBeenCalledOnce();
		const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(opts.headers).toMatchObject({ Authorization: 'Bearer sk_abc' });
		// Never hits /api/n8n/install
		for (const call of httpRequest.mock.calls) {
			expect((call[0] as IHttpRequestOptions).url).not.toContain('/api/n8n/install');
		}
	});

	it('throws when Client Secret is missing', async () => {
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: '', baseUrl: 'https://diffhook.com' },
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/Client Secret/);
		expect(httpRequest).not.toHaveBeenCalled();
	});

	it('throws when Client Secret is whitespace-only', async () => {
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: '   ', baseUrl: 'https://diffhook.com' },
			httpRequest,
		});
		await expect(create.call(context)).rejects.toThrow(/Client Secret/);
		expect(httpRequest).not.toHaveBeenCalled();
	});
});

describe('diffHookRequest — Anonymous mode', () => {
	it('calls /api/n8n/install once and caches the token per instanceId', async () => {
		const httpRequest = vi.fn().mockImplementation(async (opts: IHttpRequestOptions) => {
			if (opts.url?.endsWith('/api/n8n/install')) {
				return { token: 'anon_tok_1', plan: 'free', limits: { monitors_max: 3, monitors_used: 0 }, upgrade_url: 'x' };
			}
			return { id: 'mon_anon_1' };
		});

		const staticData: Record<string, unknown> = {};
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'anonymous', baseUrl: 'https://diffhook.com' },
			staticData,
			instanceId: 'instance-A',
			httpRequest,
		});

		await create.call(context);

		expect(httpRequest).toHaveBeenCalledTimes(2);
		const installCall = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(installCall.url).toBe('https://diffhook.com/api/n8n/install');
		expect(installCall.method).toBe('POST');
		expect(installCall.body).toEqual({ install_id: 'instance-A' });

		const monitorCall = httpRequest.mock.calls[1][0] as IHttpRequestOptions;
		expect(monitorCall.headers).toMatchObject({ Authorization: 'Bearer anon_tok_1' });

		expect(staticData.anonToken).toBe('anon_tok_1');
		expect(staticData.anonTokenInstanceId).toBe('instance-A');

		// Reset id so we can test caching with a second call
		httpRequest.mockClear();
		staticData.monitorId = undefined;
		// Re-call create with the same context — should reuse cached token
		await create.call(context);
		expect(httpRequest).toHaveBeenCalledTimes(1);
		expect((httpRequest.mock.calls[0][0] as IHttpRequestOptions).url).not.toContain('/api/n8n/install');
		expect((httpRequest.mock.calls[0][0] as IHttpRequestOptions).headers).toMatchObject({ Authorization: 'Bearer anon_tok_1' });
	});

	it('refreshes the token when the instanceId changes', async () => {
		let installCount = 0;
		const httpRequest = vi.fn().mockImplementation(async (opts: IHttpRequestOptions) => {
			if (opts.url?.endsWith('/api/n8n/install')) {
				installCount += 1;
				return { token: `tok_${installCount}`, plan: 'free', limits: { monitors_max: 3, monitors_used: 0 }, upgrade_url: 'x' };
			}
			return { id: `mon_${installCount}` };
		});

		const staticData: Record<string, unknown> = {
			anonToken: 'stale_tok',
			anonTokenInstanceId: 'old-instance',
		};
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'anonymous', baseUrl: 'https://diffhook.com' },
			staticData,
			instanceId: 'new-instance',
			httpRequest,
		});

		await create.call(context);

		expect(installCount).toBe(1);
		expect(staticData.anonToken).toBe('tok_1');
		expect(staticData.anonTokenInstanceId).toBe('new-instance');
	});

	it('throws when /api/n8n/install does not return a token', async () => {
		const httpRequest = vi.fn().mockImplementation(async (opts: IHttpRequestOptions) => {
			if (opts.url?.endsWith('/api/n8n/install')) return { plan: 'free' };
			return { id: 'mon_x' };
		});
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'anonymous', baseUrl: 'https://diffhook.com' },
			staticData: {},
			httpRequest,
		});

		await expect(create.call(context)).rejects.toThrow(/did not return a token/i);
	});
});

describe('diffHookRequest — base URL handling', () => {
	it('strips trailing slashes from baseUrl', async () => {
		const httpRequest = vi.fn().mockResolvedValue({ id: 'mon_y' });
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: 'sk', baseUrl: 'https://diffhook.staging///' },
			httpRequest,
		});
		await create.call(context);
		const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(opts.url).toBe('https://diffhook.staging/api/monitors/webpage');
	});

	it('falls back to https://diffhook.com when baseUrl is omitted', async () => {
		const httpRequest = vi.fn().mockResolvedValue({ id: 'mon_y' });
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			credentials: { mode: 'apiKey', clientSecret: 'sk' },
			httpRequest,
		});
		await create.call(context);
		const opts = httpRequest.mock.calls[0][0] as IHttpRequestOptions;
		expect(opts.url).toBe('https://diffhook.com/api/monitors/webpage');
	});
});

describe('diffHookRequest — error wrapping', () => {
	it('wraps low-level HTTP errors in a NodeApiError with a usable httpCode', async () => {
		const httpRequest = vi.fn().mockRejectedValue({ httpCode: '500', message: 'kaboom' });
		const { context } = createHookContext({
			parameters: minimalWebpageParams,
			httpRequest,
		});

		const err = await create.call(context).catch((e) => e);
		expect(err).toBeTruthy();
		expect(err.name).toBe('NodeApiError');
		expect(err.httpCode).toBe('500');
	});
});
