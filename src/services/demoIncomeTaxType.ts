import { DEMO_USERS, type DemoIncomeTaxEntityType, type DemoUserId } from '../data/demoUsers';
import { sampleUserNumberForTin } from '../data/sampleTinSuggestions';

export type IncomeTaxEntityType = DemoIncomeTaxEntityType;

/**
 * Fictional catalogue metadata only. Never classify a real taxpayer from the
 * digits of their TIN, and never use this value for Auth, RLS or tax credit.
 * Every fixture's assignment lives in the catalogue and is independent of its role.
 */
export function demoIncomeTaxTypeForTin(tin: string): IncomeTaxEntityType | null {
  const number = sampleUserNumberForTin(tin);
  const sample = number !== null
    ? DEMO_USERS[`user${number}` as DemoUserId]
    : Object.values(DEMO_USERS).find(user => user.tin === tin);
  return sample?.incomeTaxEntityType ?? null;
}

export function incomeTaxEntityTypeLabel(type: IncomeTaxEntityType, language: 'en'|'bn'): string {
  return type === 'COMPANY'
    ? (language === 'bn' ? 'কোম্পানি' : 'Company')
    : (language === 'bn' ? 'কোম্পানি ব্যতীত ব্যক্তি' : 'Person other than company');
}
