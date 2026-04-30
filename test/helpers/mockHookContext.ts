import { vi, type Mock } from 'vitest';
import type {
	IDataObject,
	IHookFunctions,
	IHttpRequestOptions,
	INode,
	IWebhookFunctions,
} from 'n8n-workflow';

export interface HookContextOptions {
	parameters?: Record<string, unknown>;
	credentials?: Record<string, unknown>;
	staticData?: Record<string, unknown>;
	/** Set to undefined to use the default; pass `null` to simulate a missing webhook URL. */
	webhookUrl?: string | null;
	instanceId?: string;
	httpRequest?: Mock;
	node?: Partial<INode>;
}

export interface MockHookContext {
	context: IHookFunctions;
	staticData: Record<string, unknown>;
	httpRequest: Mock;
	getNodeParameter: Mock;
	getCredentials: Mock;
	getNodeWebhookUrl: Mock;
	getInstanceId: Mock;
	getNode: Mock;
}

const defaultNode: INode = {
	id: 'node-1',
	name: 'DiffHook Trigger',
	type: 'n8n-nodes-diffhook.diffHookTrigger',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

export function createHookContext(options: HookContextOptions = {}): MockHookContext {
	const parameters = options.parameters ?? {};
	const credentials = options.credentials ?? { mode: 'apiKey', clientSecret: 'secret', baseUrl: 'https://diffhook.com' };
	const staticData = options.staticData ?? {};
	const httpRequest = options.httpRequest ?? vi.fn();
	const node: INode = { ...defaultNode, ...options.node };

	const getNodeParameter = vi.fn((name: string, _itemIndex?: number, fallback?: unknown) => {
		if (name in parameters) return parameters[name];
		if (fallback !== undefined) return fallback;
		throw new Error(`Mock getNodeParameter: missing parameter "${name}"`);
	});

	const getCredentials = vi.fn(async (name: string) => {
		if (name !== 'diffHookApi') {
			throw new Error(`Mock getCredentials: unexpected credential name "${name}"`);
		}
		return credentials as IDataObject;
	});

	const resolvedWebhookUrl =
		options.webhookUrl === null
			? undefined
			: (options.webhookUrl ?? 'https://n8n.local/webhook/diffhook');
	const getNodeWebhookUrl = vi.fn(() => resolvedWebhookUrl);

	const getInstanceId = vi.fn(() => options.instanceId ?? 'instance-test');

	const getNode = vi.fn(() => node);

	const context = {
		getNodeParameter,
		getCredentials,
		getNodeWebhookUrl,
		getInstanceId,
		getNode,
		getWorkflowStaticData: vi.fn((scope: string) => {
			if (scope !== 'node') {
				throw new Error(`Mock getWorkflowStaticData: unexpected scope "${scope}"`);
			}
			return staticData;
		}),
		helpers: {
			httpRequest: (httpRequest as unknown) as (opts: IHttpRequestOptions) => Promise<unknown>,
		},
	} as unknown as IHookFunctions;

	return {
		context,
		staticData,
		httpRequest,
		getNodeParameter,
		getCredentials,
		getNodeWebhookUrl,
		getInstanceId,
		getNode,
	};
}

export interface WebhookContextOptions {
	body?: unknown;
}

export interface MockWebhookContext {
	context: IWebhookFunctions;
	returnJsonArray: Mock;
}

export function createWebhookContext(options: WebhookContextOptions = {}): MockWebhookContext {
	const returnJsonArray = vi.fn((data: IDataObject | IDataObject[]) =>
		Array.isArray(data) ? data.map((json) => ({ json })) : [{ json: data }],
	);
	const context = {
		getBodyData: vi.fn(() => options.body ?? {}),
		helpers: {
			returnJsonArray: (returnJsonArray as unknown) as (data: IDataObject | IDataObject[]) => unknown,
		},
	} as unknown as IWebhookFunctions;

	return { context, returnJsonArray };
}
