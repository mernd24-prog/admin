import { waitForDocument } from './waitForDocument';
test('polls saved state and resolves only when document is ready', async () => {
  const states = [{ status: 'queued' }, { status: 'processing' }, { status: 'ready', url: '/card.jpg', documentId: 'id' }];
  const readStatus = jest.fn(async () => states.shift());
  const onStatus = jest.fn();
  const result = await waitForDocument({ documentId: 'id', readStatus, onStatus, intervalMs: 1 });
  expect(result.url).toBe('/card.jpg');
  expect(readStatus).toHaveBeenCalledTimes(3);
  expect(onStatus).toHaveBeenCalledTimes(3);
});
test('worker failure blocks submission with the returned error', async () => {
  await expect(waitForDocument({ documentId: 'id', readStatus: async () => ({ status: 'failed', message: 'Please upload again' }) })).rejects.toThrow('Please upload again');
});
test('unmount cancellation stops requests', async () => {
  const controller = new AbortController();
  controller.abort();
  const readStatus = jest.fn();
  await expect(waitForDocument({ documentId: 'id', readStatus, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  expect(readStatus).not.toHaveBeenCalled();
});
test('processing wait is bounded', async () => {
  await expect(waitForDocument({ documentId: 'id', readStatus: async () => ({ status: 'processing' }), intervalMs: 5, timeoutMs: 2 })).rejects.toThrow('longer than expected');
});
