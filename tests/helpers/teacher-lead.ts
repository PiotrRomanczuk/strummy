/**
 * Removes the teacher request an onboarding spec filed. The wizard files it
 * after it marks the account onboarded, so a cleanup that runs right after a
 * failed attempt can be earlier than the row: wait for it before deleting.
 */
export type LeadStore = {
  exists: () => Promise<boolean>;
  remove: () => Promise<void>;
};

export async function removeTeacherLead(
  store: LeadStore,
  { submitted, timeoutMs = 15_000, intervalMs = 500 }: RemoveOptions
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  // Nothing was submitted: no row is coming. A row that never arrives is not an error.
  while (submitted && !(await store.exists()) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  await store.remove();
}

type RemoveOptions = { submitted: boolean; timeoutMs?: number; intervalMs?: number };
