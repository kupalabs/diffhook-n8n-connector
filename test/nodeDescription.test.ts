import { describe, it, expect } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { DiffHookTrigger } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';

const node = new DiffHookTrigger();
const description = node.description;
const propertiesByName = new Map<string, INodeProperties>(
	description.properties.map((p) => [p.name, p as INodeProperties]),
);

describe('DiffHookTrigger.description', () => {
	it('declares the correct identity', () => {
		expect(description.name).toBe('diffHookTrigger');
		expect(description.displayName).toBe('DiffHook Trigger');
		expect(description.group).toEqual(['trigger']);
		expect(description.version).toBe(1);
		expect(description.icon).toBe('file:diffhook.svg');
	});

	it('has no inputs and a single Main output (trigger node)', () => {
		expect(description.inputs).toEqual([]);
		expect(description.outputs).toEqual(['main']);
	});

	it('requires the diffHookApi credential', () => {
		expect(description.credentials).toEqual([{ name: 'diffHookApi', required: true }]);
	});

	it('declares a single POST webhook on /webhook', () => {
		expect(description.webhooks).toEqual([
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		]);
	});

	it('exposes the four supported monitor types', () => {
		const monitorType = propertiesByName.get('monitorType');
		expect(monitorType).toBeDefined();
		const values = (monitorType?.options as Array<{ value: string }>).map((o) => o.value).sort();
		expect(values).toEqual(['jsonApi', 'rss', 'sitemap', 'webpage']);
		expect(monitorType?.default).toBe('webpage');
	});

	it('marks url, json selector, and custom alert prompt as required', () => {
		expect(propertiesByName.get('url')?.required).toBe(true);
		expect(propertiesByName.get('jsonSelector')?.required).toBe(true);
		expect(propertiesByName.get('alertPrompt')?.required).toBe(true);
	});

	it('does not surface a Label field — labels are auto-generated', () => {
		expect(propertiesByName.has('label')).toBe(false);
	});

	it('gates monitor-type-specific fields with displayOptions', () => {
		const cases: Array<[string, string]> = [
			['cssSelector', 'webpage'],
			['jsRendering', 'webpage'],
			['jsonSelector', 'jsonApi'],
			['identityKey', 'jsonApi'],
			['trackAdditionsOnly', 'jsonApi'],
			['maxItems', 'rss'],
			['itemIdentityField', 'rss'],
			['keywordFilters', 'rss'],
			['filterPattern', 'sitemap'],
		];
		for (const [name, monitorType] of cases) {
			const prop = propertiesByName.get(name);
			expect(prop, `missing property ${name}`).toBeDefined();
			expect(prop?.displayOptions?.show?.monitorType, `${name} display gating`).toEqual([monitorType]);
		}
	});

	it('gates alertPrompt to alertMode=custom only', () => {
		expect(propertiesByName.get('alertPrompt')?.displayOptions?.show?.alertMode).toEqual(['custom']);
	});

	it('enforces sensible numeric minimums', () => {
		expect(propertiesByName.get('intervalMinutes')?.typeOptions?.minValue).toBe(1);
		expect(propertiesByName.get('maxItems')?.typeOptions?.minValue).toBe(1);
	});

	it('every property name read in code exists in description.properties', () => {
		// keep this list in sync with parameters consumed in DiffHookTrigger.node.ts
		const requiredProps = [
			'monitorType',
			'url',
			'intervalMinutes',
			'alertMode',
			'alertPrompt',
			'cssSelector',
			'jsRendering',
			'jsonSelector',
			'identityKey',
			'trackAdditionsOnly',
			'maxItems',
			'itemIdentityField',
			'keywordFilters',
			'filterPattern',
		];
		for (const name of requiredProps) {
			expect(propertiesByName.has(name), `property ${name} missing from description`).toBe(true);
		}
	});

	it('rss itemIdentityField only allows link or guid', () => {
		const prop = propertiesByName.get('itemIdentityField');
		const values = (prop?.options as Array<{ value: string }>).map((o) => o.value).sort();
		expect(values).toEqual(['guid', 'link']);
		expect(prop?.default).toBe('link');
	});
});
