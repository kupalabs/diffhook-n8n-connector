import {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class DiffHookApi implements ICredentialType {
	name = 'diffHookApi';

	displayName = 'DiffHook API';

	documentationUrl = 'https://diffhook.com/docs/api-keys';

	icon = 'file:diffhook.svg' as const;

	properties: INodeProperties[] = [
		{
			displayName: 'Mode',
			name: 'mode',
			type: 'options',
			default: 'anonymous',
			description:
				'Anonymous mode auto-provisions a free, instance-scoped token. Switch to API Key once you upgrade or want to attach the connector to an existing DiffHook team.',
			options: [
				{
					name: 'Anonymous (Free Tier)',
					value: 'anonymous',
				},
				{
					name: 'API Key',
					value: 'apiKey',
				},
			],
		},
		{
			displayName: 'Client ID',
			name: 'clientId',
			type: 'string',
			default: '',
			placeholder: 'dh_client_…',
			displayOptions: {
				show: {
					mode: ['apiKey'],
				},
			},
		},
		{
			displayName: 'Client Secret',
			name: 'clientSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			placeholder: 'dh_secret_…',
			displayOptions: {
				show: {
					mode: ['apiKey'],
				},
			},
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'hidden',
			default: 'https://diffhook.com',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.clientSecret}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/auth/me',
			method: 'GET',
			skipSslCertificateValidation: false,
		},
	};
}
