import { DEMO_USERS, type DemoUser, type DemoUserId } from './demoUsers';
import { sampleUserNumberForTin } from './sampleTinSuggestions';

/** Shared fictional jurisdiction values; never an issued or authoritative tax-office record. */
export type DemoTaxpayerJurisdiction = Readonly<{
  taxZone: string;
  taxCircle: string;
  taxRange: string;
  source: 'DEMO_FIXTURE';
}>;

export type DemoTaxpayerFixture = Readonly<{
  user: DemoUser;
  jurisdiction: DemoTaxpayerJurisdiction;
  simulationOnly: true;
}>;

/**
 * The thirty explicitly selected account fixtures use stable display-only
 * jurisdiction values. Circle comes from the existing catalogue; Zone and
 * Range follow the same fixture ID, never a TIN digit or external lookup.
 */
export function demoTaxJurisdictionForUser(user: DemoUser): DemoTaxpayerJurisdiction {
  const sequence = Number(user.id.slice(4));
  return {
    taxZone: 'Taxes Zone ' + sequence,
    taxCircle: user.taxCircle,
    taxRange: 'Range-' + sequence,
    source: 'DEMO_FIXTURE',
  };
}

/** Resolve only a published sample alias or the exact fictional 13-digit fixture TIN. */
export function demoTaxpayerFixtureForTin(tin: string): DemoTaxpayerFixture | null {
  const userNumber = sampleUserNumberForTin(tin);
  const user = userNumber !== null
    ? DEMO_USERS[('user' + userNumber) as DemoUserId]
    : Object.values(DEMO_USERS).find(candidate => candidate.tin === tin) ?? null;
  if (!user) return null;
  return { user, jurisdiction: demoTaxJurisdictionForUser(user), simulationOnly: true };
}
