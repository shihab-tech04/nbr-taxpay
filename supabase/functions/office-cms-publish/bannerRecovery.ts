/** Cleanup is permitted only for new uploads with a definitively uncommitted
 * write. Committed artwork is part of the version history. When SQL commit
 * outcome is uncertain, retain it for reconciliation rather than risk loss.
 */
export type ArtworkWriteOutcome = 'not-attempted' | 'rejected' | 'uncertain' | 'committed';

export async function cleanupUncommittedUploads(
  outcome: ArtworkWriteOutcome,
  paths: readonly string[],
  remove: (paths: string[]) => Promise<void>,
): Promise<void> {
  if (outcome !== 'not-attempted' && outcome !== 'rejected') return;
  const unique = [...new Set(paths)];
  if (unique.length) await remove(unique);
}
