import { describe, it, expect } from 'vitest';
import { DiffHookTrigger } from '../nodes/DiffHookTrigger/DiffHookTrigger.node';
import { createWebhookContext } from './helpers/mockHookContext';

const node = new DiffHookTrigger();

describe('DiffHookTrigger.webhook', () => {
	it('wraps the incoming body in workflowData using returnJsonArray', async () => {
		const body = {
			event: 'change_detected',
			monitor_id: 'mon_abc',
			diff: { added: ['x'], removed: [] },
		};
		const { context, returnJsonArray } = createWebhookContext({ body });
		const result = await node.webhook.call(context);

		expect(returnJsonArray).toHaveBeenCalledOnce();
		expect(returnJsonArray).toHaveBeenCalledWith([body]);
		expect(result).toEqual({ workflowData: [[{ json: body }]] });
	});

	it('handles an empty body without throwing', async () => {
		const { context, returnJsonArray } = createWebhookContext({ body: {} });
		const result = await node.webhook.call(context);
		expect(returnJsonArray).toHaveBeenCalledWith([{}]);
		expect(result.workflowData).toBeDefined();
	});

	it('preserves nested structures verbatim', async () => {
		const body = {
			items: [
				{ id: 1, change: 'added' },
				{ id: 2, change: 'removed' },
			],
			nested: { a: { b: { c: true } } },
		};
		const { context, returnJsonArray } = createWebhookContext({ body });
		await node.webhook.call(context);
		expect(returnJsonArray.mock.calls[0][0]).toEqual([body]);
	});
});
