import type { DemoIncomeTaxEntityType } from '../data/demoUsers';
import { demoTaxpayerFixtureForTin } from '../data/demoTaxpayerCatalogue';

export type IncomeTaxEntityType = DemoIncomeTaxEntityType;

/**
 * Fictional catalogue metadata only. Never classify a real taxpayer from the
 * digits of their TIN, and never use this value for Auth, RLS or tax credit.
 * Every fixture's assignment lives in the catalogue and is independent of its role.
 */
export function demoIncomeTaxTypeForTin(tin: string): IncomeTaxEntityType | null {
  return demoTaxpayerFixtureForTin(tin)?.user.incomeTaxEntityType ?? null;
}

export function incomeTaxEntityTypeLabel(type: IncomeTaxEntityType, language: 'en'|'bn'): string {
  return type === 'COMPANY'
    ? (language === 'bn' ? 'কোম্পানি' : 'Company')
    : (language === 'bn' ? 'কোম্পানি ব্যতীত ব্যক্তি' : 'Person other than company');
}

/**
 * Single typed classification badge/subtitle helper shared across taxpayer cards,
 * search results, beneficiary pickers, and Gift Tax lookup results.
 * Never classifies null/unverified TINs as Individual.
 */
export function taxpayerCardClassificationLabel(
  type: IncomeTaxEntityType | null | undefined,
  language: 'en' | 'bn',
): string | undefined {
  if (type === 'COMPANY') return language === 'bn' ? 'কোম্পানি' : 'Company';
  if (type === 'NON_COMPANY') return language === 'bn' ? 'ব্যক্তি' : 'Individual';
  return undefined;
}

export function demoTaxpayerCardClassificationLabel(
  tin: string,
  language: 'en' | 'bn',
): string | undefined {
  return taxpayerCardClassificationLabel(demoIncomeTaxTypeForTin(tin), language);
}

/**
 * Authoritative automatic classification resolver for Unified Pay Tax flows.
 * Always recomputes from the selected TIN's known entity type so taxpayer switches
 * and stale drafts never keep an outdated classification. Only falls back to a
 * saved draft classification when the caller explicitly passes savedFallback for
 * an unmapped legacy draft TIN.
 */
export function resolveUnifiedIncomeTaxType(
  tin: string | null | undefined,
  entityTypeForTin: (tin: string) => IncomeTaxEntityType | null,
  savedFallback?: IncomeTaxEntityType | null,
): IncomeTaxEntityType | null {
  const resolved = tin ? entityTypeForTin(tin) : null;
  if (resolved) return resolved;
  return savedFallback ?? null;
}

