/** Cleanup is permitted only for new uploads with a definitively uncommitted
 * write. Committed artwork is part of the version history. When SQL commit
 * outcome is uncertain, retain it for reconciliation rather than risk loss.
 * This policy does not change logo restore, authorization, or SQL writes. */
export type BannerWriteOutcome = 'not-attempted' | 'rejected' | 'uncertain' | 'committed';

export async function cleanupNewBannerUploads(
  outcome: BannerWriteOutcome,
  paths: readonly string[],
  remove: (paths: string[]) => Promise<void>,
): Promise<void> {
  if (outcome !== 'not-attempted' && outcome !== 'rejected') return;
  const unique = [...new Set(paths)];
  if (unique.length) await remove(unique);
}
