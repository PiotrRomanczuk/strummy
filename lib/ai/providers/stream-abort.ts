/**
 * fetchWithTimeout only guards the wait for the response headers: once they
 * arrive it stops listening to the caller's signal. A body that then goes silent
 * is ended here, by cancelling the reader when the signal fires.
 */
export function cancelReaderOnAbort(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal
): () => void {
  const onAbort = () => {
    reader.cancel(signal.reason).catch(() => undefined);
  };
  if (signal.aborted) onAbort();
  else signal.addEventListener('abort', onAbort, { once: true });
  return () => signal.removeEventListener('abort', onAbort);
}

/** A cancelled reader reports `done`, so an aborted stream must be told apart from a finished one. */
export function throwIfStreamAborted(signal: AbortSignal): void {
  if (signal.aborted) throw signal.reason ?? new Error('Stream aborted');
}
