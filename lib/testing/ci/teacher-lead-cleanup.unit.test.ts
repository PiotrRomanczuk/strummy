/** @jest-environment node */
import { removeTeacherLead } from '../../../tests/helpers/teacher-lead';

/** A table where the row appears only after `delay` reads, as a running action writes it. */
function lateStore(delay: number) {
  const store = {
    rows: 0,
    reads: 0,
    exists: async () => {
      store.reads += 1;
      if (store.reads === delay) store.rows = 1;
      return store.rows > 0;
    },
    remove: async () => {
      store.rows = 0;
    },
  };
  return store;
}

describe('removeTeacherLead', () => {
  it('waits for a request that is still being filed, then deletes it', async () => {
    const store = lateStore(3);
    await removeTeacherLead(store, { submitted: true, intervalMs: 1 });
    expect(store.reads).toBe(3);
    expect(store.rows).toBe(0);
  });

  it('does not wait when nothing was submitted', async () => {
    const store = lateStore(3);
    await removeTeacherLead(store, { submitted: false });
    expect(store.reads).toBe(0);
  });

  it('gives up after the timeout and still deletes', async () => {
    const store = lateStore(Number.POSITIVE_INFINITY);
    const remove = jest.spyOn(store, 'remove');
    await removeTeacherLead(store, { submitted: true, timeoutMs: 5, intervalMs: 1 });
    expect(remove).toHaveBeenCalled();
  });
});
