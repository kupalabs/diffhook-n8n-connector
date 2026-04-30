import { URL } from 'url';
import {
	IDataObject,
	IHookFunctions,
	IWebhookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookResponseData,
	JsonObject,
	NodeApiError,
	NodeOperationError,
	IHttpRequestMethods,
	IHttpRequestOptions,
} from 'n8n-workflow';

type CredentialMode = 'anonymous' | 'apiKey';

interface DiffHookCredentials {
	mode: CredentialMode;
	clientId?: string;
	clientSecret?: string;
	baseUrl: string;
}

interface AnonymousInstallResponse {
	token: string;
	plan: 'free' | 'starter' | 'pro';
	limits: { monitors_max: number; monitors_used: number };
	upgrade_url: string;
}

const MONITOR_PATHS: Record<string, string> = {
	webpage: '/api/monitors/webpage',
	jsonApi: '/api/monitors/json-api',
	rss: '/api/monitors/rss',
	sitemap: '/api/monitors/sitemap',
};

export class DiffHookTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DiffHook Trigger',
		name: 'diffHookTrigger',
		icon: 'file:diffhook.svg',
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["monitorType"]}}: {{$parameter["url"]}}',
		description: 'Receive a workflow event whenever a DiffHook monitor detects a change.',
		defaults: {
			name: 'DiffHook Trigger',
		},
		inputs: [],
		outputs: ['main'],
		credentials: [
			{
				name: 'diffHookApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Monitor Type',
				name: 'monitorType',
				type: 'options',
				default: 'webpage',
				description:
					'Which kind of resource to monitor. Determines the type-specific configuration fields below.',
				options: [
					{ name: 'Webpage', value: 'webpage', description: 'HTML page diffing with optional CSS selector' },
					{ name: 'JSON API', value: 'jsonApi', description: 'JSON endpoint with JSONPath-style selector' },
					{ name: 'RSS Feed', value: 'rss', description: 'RSS / Atom feed item tracking' },
					{ name: 'Sitemap', value: 'sitemap', description: 'sitemap.xml URL discovery' },
				],
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'https://example.com/pricing',
			},
			{
				displayName: 'Interval (Minutes)',
				name: 'intervalMinutes',
				type: 'number',
				default: 60,
				typeOptions: { minValue: 1 },
				description: 'How often DiffHook should poll the resource.',
			},

			// ── webpage ─────────────────────────────────────────────────────
			{
				displayName: 'CSS Selector',
				name: 'cssSelector',
				type: 'string',
				default: '',
				placeholder: '#pricing .price',
				description: 'Restrict diffing to elements matching this selector.',
				displayOptions: { show: { monitorType: ['webpage'] } },
			},
			{
				displayName: 'JS Rendering',
				name: 'jsRendering',
				type: 'boolean',
				default: false,
				description: 'Whether to render the page in a headless browser before diffing. Slower but required for SPAs.',
				displayOptions: { show: { monitorType: ['webpage'] } },
			},

			// ── jsonApi ─────────────────────────────────────────────────────
			{
				displayName: 'JSON Selector',
				name: 'jsonSelector',
				type: 'string',
				default: '',
				required: true,
				placeholder: '$.data.items',
				description: 'JSONPath-style selector identifying the field to track.',
				displayOptions: { show: { monitorType: ['jsonApi'] } },
			},
			{
				displayName: 'Identity Key',
				name: 'identityKey',
				type: 'string',
				default: '',
				placeholder: 'id',
				description: 'Property used to identify items across checks (for additions/removals).',
				displayOptions: { show: { monitorType: ['jsonApi'] } },
			},
			{
				displayName: 'Track Additions Only',
				name: 'trackAdditionsOnly',
				type: 'boolean',
				default: false,
				description: 'Whether to fire only when new items appear (ignore removals/edits).',
				displayOptions: { show: { monitorType: ['jsonApi'] } },
			},

			// ── rss ─────────────────────────────────────────────────────────
			{
				displayName: 'Max Items',
				name: 'maxItems',
				type: 'number',
				default: 10,
				typeOptions: { minValue: 1 },
				description: 'Most recent N items to consider per fetch.',
				displayOptions: { show: { monitorType: ['rss'] } },
			},
			{
				displayName: 'Item Identity Field',
				name: 'itemIdentityField',
				type: 'options',
				default: 'link',
				options: [
					{ name: 'Link', value: 'link' },
					{ name: 'GUID', value: 'guid' },
				],
				description: 'Which RSS field uniquely identifies an item.',
				displayOptions: { show: { monitorType: ['rss'] } },
			},
			{
				displayName: 'Keyword Filters',
				name: 'keywordFilters',
				type: 'string',
				default: '',
				placeholder: 'launch, pricing, beta',
				description:
					'Comma-separated keywords. Items matching any keyword (in title or description) trigger the workflow. Leave blank to match every item.',
				displayOptions: { show: { monitorType: ['rss'] } },
			},

			// ── sitemap ─────────────────────────────────────────────────────
			{
				displayName: 'Filter Pattern',
				name: 'filterPattern',
				type: 'string',
				default: '',
				placeholder: '/blog/',
				description: 'Substring or glob pattern. Only sitemap URLs matching the pattern are tracked.',
				displayOptions: { show: { monitorType: ['sitemap'] } },
			},

			// ── shared alert ─────────────────────────────────────────────────
			{
				displayName: 'Alert Mode',
				name: 'alertMode',
				type: 'options',
				default: 'any',
				description: 'Which kinds of changes should trigger this workflow.',
				options: [
					{ name: 'Any Change', value: 'any' },
					{ name: 'Price Change', value: 'price' },
					{ name: 'New Content', value: 'new-content' },
					{ name: 'Availability Change', value: 'availability' },
					{ name: 'Custom (AI Prompt)', value: 'custom' },
				],
			},
			{
				displayName: 'Alert Prompt',
				name: 'alertPrompt',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				required: true,
				placeholder: 'Trigger when the headline mentions a partnership or acquisition.',
				description: 'Plain-English instruction used by DiffHook AI to decide whether a change is worth firing.',
				displayOptions: { show: { alertMode: ['custom'] } },
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node') as { monitorId?: string };
				return Boolean(staticData.monitorId);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const monitorType = this.getNodeParameter('monitorType') as keyof typeof MONITOR_PATHS;
				const path = MONITOR_PATHS[monitorType];
				if (!path) {
					throw new NodeOperationError(
						this.getNode(),
						`Unknown monitor type: ${String(monitorType)}`,
					);
				}

				const webhookUrl = this.getNodeWebhookUrl('default');
				if (!webhookUrl) {
					throw new NodeOperationError(
						this.getNode(),
						'Could not resolve the n8n webhook URL — make sure WEBHOOK_URL is configured in your n8n instance.',
					);
				}

				const body = buildMonitorBody.call(this, monitorType, webhookUrl);
				const response = (await diffHookRequest.call(this, 'POST', path, body)) as IDataObject & {
					id?: string;
				};

				if (!response?.id || typeof response.id !== 'string') {
					throw new NodeOperationError(
						this.getNode(),
						'DiffHook did not return a monitor id — cannot register webhook.',
					);
				}

				const staticData = this.getWorkflowStaticData('node') as { monitorId?: string };
				staticData.monitorId = response.id;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node') as { monitorId?: string };
				const monitorId = staticData.monitorId;
				if (!monitorId) return true;

				try {
					await diffHookRequest.call(this, 'DELETE', `/api/monitors/${monitorId}`);
				} catch (error) {
					// 404 means the monitor was already deleted out-of-band — treat as success.
					const status = (error as { httpCode?: string | number; statusCode?: number })?.httpCode
						?? (error as { statusCode?: number })?.statusCode;
					if (String(status) !== '404') throw error;
				}

				delete staticData.monitorId;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = this.getBodyData();
		return {
			workflowData: [this.helpers.returnJsonArray([body as IDataObject])],
		};
	}
}

function buildMonitorBody(
	this: IHookFunctions,
	monitorType: keyof typeof MONITOR_PATHS,
	webhookUrl: string,
): IDataObject {
	const url = this.getNodeParameter('url') as string;
	const label = generateLabel(url);
	const intervalMinutes = this.getNodeParameter('intervalMinutes') as number;
	const alertMode = this.getNodeParameter('alertMode') as string;

	const body: IDataObject = {
		label,
		url,
		interval_minutes: intervalMinutes,
		alert_mode: alertMode,
		notification_config: { webhook_url: webhookUrl },
	};

	if (alertMode === 'custom') {
		const alertPrompt = this.getNodeParameter('alertPrompt') as string;
		if (!alertPrompt?.trim()) {
			throw new NodeOperationError(
				this.getNode(),
				'Alert Prompt is required when Alert Mode is set to "Custom".',
			);
		}
		body.alert_prompt = alertPrompt;
	}

	if (monitorType === 'webpage') {
		const cssSelector = this.getNodeParameter('cssSelector') as string;
		const jsRendering = this.getNodeParameter('jsRendering') as boolean;
		if (cssSelector) body.css_selector = cssSelector;
		body.js_rendering = jsRendering;
	} else if (monitorType === 'jsonApi') {
		const jsonSelector = this.getNodeParameter('jsonSelector') as string;
		const identityKey = this.getNodeParameter('identityKey') as string;
		const trackAdditionsOnly = this.getNodeParameter('trackAdditionsOnly') as boolean;
		body.json_selector = jsonSelector;
		if (identityKey) body.identity_key = identityKey;
		if (trackAdditionsOnly) body.track_additions_only = true;
	} else if (monitorType === 'rss') {
		const maxItems = this.getNodeParameter('maxItems') as number;
		const itemIdentityField = this.getNodeParameter('itemIdentityField') as 'link' | 'guid';
		const keywordFiltersRaw = this.getNodeParameter('keywordFilters') as string;
		body.max_items = maxItems;
		body.item_identity_field = itemIdentityField;
		const filters = keywordFiltersRaw
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);
		if (filters.length > 0) body.keyword_filters = filters;
	} else if (monitorType === 'sitemap') {
		const filterPattern = this.getNodeParameter('filterPattern') as string;
		if (filterPattern) body.filter_pattern = filterPattern;
	}

	return body;
}

const LABEL_MAX_LENGTH = 20;

export function generateLabel(rawUrl: string): string {
	const trimmed = (rawUrl ?? '').trim();
	if (!trimmed) return 'Untitled monitor';

	let host = '';
	let path = '';
	try {
		const parsed = new URL(/^[a-z][a-z0-9+\-.]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
		host = parsed.hostname.replace(/^www\./i, '');
		path = parsed.pathname.replace(/\/+$/, '');
	} catch {
		return truncateLabel(trimmed);
	}

	if (!host) return truncateLabel(trimmed);

	const firstSegment = path.split('/').filter(Boolean)[0];
	const candidate = firstSegment ? `${host}/${firstSegment}` : host;
	return truncateLabel(candidate);
}

function truncateLabel(value: string): string {
	if (value.length <= LABEL_MAX_LENGTH) return value;
	return `${value.slice(0, LABEL_MAX_LENGTH - 1)}…`;
}

async function diffHookRequest(
	this: IHookFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
): Promise<unknown> {
	const credentials = (await this.getCredentials('diffHookApi')) as unknown as DiffHookCredentials;
	const baseUrl = (credentials.baseUrl ?? 'https://diffhook.com').replace(/\/+$/, '');
	const token =
		credentials.mode === 'apiKey'
			? requireApiKeyToken(credentials)
			: await ensureAnonymousToken.call(this, baseUrl);

	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${path}`,
		headers: {
			Authorization: `Bearer ${token}`,
			'Content-Type': 'application/json',
		},
		json: true,
	};

	if (body !== undefined) options.body = body;

	try {
		return await this.helpers.httpRequest(options);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

function requireApiKeyToken(credentials: DiffHookCredentials): string {
	const secret = credentials.clientSecret?.trim();
	if (!secret) {
		throw new Error(
			'DiffHook API credentials are in API Key mode but no Client Secret is set.',
		);
	}
	return secret;
}

interface AnonymousTokenCache {
	anonToken?: string;
	anonTokenInstanceId?: string;
}

async function ensureAnonymousToken(this: IHookFunctions, baseUrl: string): Promise<string> {
	const staticData = this.getWorkflowStaticData('node') as AnonymousTokenCache;
	const installId = this.getInstanceId();

	if (staticData.anonToken && staticData.anonTokenInstanceId === installId) {
		return staticData.anonToken;
	}

	const response = (await this.helpers.httpRequest({
		method: 'POST',
		url: `${baseUrl}/api/n8n/install`,
		headers: { 'Content-Type': 'application/json' },
		body: { install_id: installId },
		json: true,
	})) as AnonymousInstallResponse;

	if (!response?.token) {
		throw new NodeOperationError(
			this.getNode(),
			'DiffHook /api/n8n/install did not return a token. Check the DiffHook service or switch to API Key mode.',
		);
	}

	staticData.anonToken = response.token;
	staticData.anonTokenInstanceId = installId;
	return response.token;
}
