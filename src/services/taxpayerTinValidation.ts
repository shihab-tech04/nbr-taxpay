import { DEMO_USERS, type DemoUserId } from '../data/demoUsers';
import { sampleTinForUserNumber } from '../data/sampleTinSuggestions';

export function userIdForHostedTin(tin: string): DemoUserId | null {
  const normalized = tin.trim();
  const pair = Object.entries(DEMO_USERS).find(
    ([id, person]) =>
      person.tin === normalized || sampleTinForUserNumber(Number(id.slice(4))) === normalized,
  );
  return pair ? (pair[0] as DemoUserId) : null;
}

/** Format check for 12-digit TINs and synthetic 13-digit demo TINs. */
export function isSupportedBeneficiaryTin(tin: string, allowSyntheticDemoTin: boolean): boolean {
  return /^\d{12}$/.test(tin) || (allowSyntheticDemoTin && /^\d{13}$/.test(tin) && Boolean(userIdForHostedTin(tin)));
}
