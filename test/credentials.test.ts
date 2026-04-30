import { describe, it, expect } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { DiffHookApi } from '../credentials/DiffHookApi.credentials';

const cred = new DiffHookApi();
const propertiesByName = new Map<string, INodeProperties>(
	cred.properties.map((p) => [p.name, p as INodeProperties]),
);

describe('DiffHookApi credential', () => {
	it('has stable identity used by the node', () => {
		expect(cred.name).toBe('diffHookApi');
		expect(cred.displayName).toBe('DiffHook API');
		expect(cred.documentationUrl).toBe('https://diffhook.com/docs/api-keys');
	});

	it('exposes mode, clientId, clientSecret and baseUrl', () => {
		expect(propertiesByName.has('mode')).toBe(true);
		expect(propertiesByName.has('clientId')).toBe(true);
		expect(propertiesByName.has('clientSecret')).toBe(true);
		expect(propertiesByName.has('baseUrl')).toBe(true);
	});

	it('mode defaults to anonymous and offers apiKey', () => {
		const mode = propertiesByName.get('mode');
		expect(mode?.default).toBe('anonymous');
		const values = (mode?.options as Array<{ value: string }>).map((o) => o.value).sort();
		expect(values).toEqual(['anonymous', 'apiKey']);
	});

	it('clientId and clientSecret only show in API Key mode', () => {
		expect(propertiesByName.get('clientId')?.displayOptions?.show?.mode).toEqual(['apiKey']);
		expect(propertiesByName.get('clientSecret')?.displayOptions?.show?.mode).toEqual(['apiKey']);
	});

	it('clientSecret is masked as a password input', () => {
		expect(propertiesByName.get('clientSecret')?.typeOptions?.password).toBe(true);
	});

	it('baseUrl is hidden with a sensible default', () => {
		const baseUrl = propertiesByName.get('baseUrl');
		expect(baseUrl?.type).toBe('hidden');
		expect(baseUrl?.default).toBe('https://diffhook.com');
	});

	it('authenticate sends the bearer header with the client secret expression', () => {
		expect(cred.authenticate).toEqual({
			type: 'generic',
			properties: {
				headers: {
					Authorization: '=Bearer {{$credentials.clientSecret}}',
				},
			},
		});
	});

	it('credential test request hits /api/auth/me with a templated baseURL', () => {
		expect(cred.test).toEqual({
			request: {
				baseURL: '={{$credentials.baseUrl}}',
				url: '/api/auth/me',
				method: 'GET',
				skipSslCertificateValidation: false,
			},
		});
	});
});
