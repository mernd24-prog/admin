const aborted = () => new DOMException('Upload cancelled', 'AbortError');
const delay = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(aborted());
  const cancel = () => { clearTimeout(timer); reject(aborted()); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', cancel); resolve(); }, ms);
  signal?.addEventListener('abort', cancel, { once: true });
});
export const waitForDocument = async ({ documentId, readStatus, onStatus, signal, timeoutMs = 180000, intervalMs = 1500 }) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw aborted();
    const state = await readStatus(documentId);
    if (signal?.aborted) throw aborted();
    onStatus?.(state);
    if (state.status === 'ready' && state.url) return state;
    if (state.status === 'failed') throw new Error(state.message || 'Document processing failed. Please retry.');
    await delay(intervalMs, signal);
  }
  throw new Error('Document processing is taking longer than expected. Please retry shortly.');
};
