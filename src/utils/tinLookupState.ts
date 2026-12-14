import type { DemoIncomeTaxEntityType } from '../data/demoUsers';

export type TinSearchActionState = 'disabled' | 'search' | 'clear';

/**
 * Pure state resolver for the shared TaxpayerTinLookup action button:
 * - State 1 (blank / incomplete TIN, no result shown): 'disabled' (Search button disabled)
 * - State 2 (full TIN entered, ready to search): 'search' (Search button active)
 * - State 3 (searched result shown): 'clear' (Clear button replaces Search in the same slot)
 */
export function resolveTinSearchActionState(params: {
  canSearch: boolean;
  locked: boolean;
  resultShown: boolean;
}): TinSearchActionState {
  const { canSearch, locked, resultShown } = params;
  if (locked) return 'disabled';
  if (resultShown) return 'clear';
  return canSearch ? 'search' : 'disabled';
}

export interface SavedBeneficiarySearchEntry {
  tin: string;
  display_name?: string | null;
  listName?: string | null;
}

export interface DatabaseTaxpayerMatch {
  tin: string;
  nameEn: string;
  nameBn: string;
}

export interface UnifiedTaxpayerSearchMatch {
  tin: string;
  nameEn: string;
  nameBn: string;
  source: 'beneficiary' | 'self' | 'database';
  classification: DemoIncomeTaxEntityType | null;
  listName?: string | null;
}

/**
 * Unified logged-in & guest TIN search resolver.
 * Searches saved beneficiaries first, then own taxpayer profile, then the
 * taxpayer database so logged-in Pay Tax supports both saved beneficiaries and
 * database TINs not yet added as beneficiaries.
 */
export function resolveUnifiedTaxpayerSearch(params: {
  tin: string;
  ownProfile?: { tin: string; name: string } | null;
  savedBeneficiaries?: readonly SavedBeneficiarySearchEntry[];
  lookupDatabaseTaxpayer: (tin: string) => DatabaseTaxpayerMatch | null;
  resolveClassification: (tin: string) => DemoIncomeTaxEntityType | null;
}): UnifiedTaxpayerSearchMatch | null {
  const { tin, ownProfile, savedBeneficiaries = [], lookupDatabaseTaxpayer, resolveClassification } = params;
  const trimmed = tin.trim();
  if (!/^\d{12,13}$/.test(trimmed)) return null;

  const dbMatch = lookupDatabaseTaxpayer(trimmed);
  const savedMatch = savedBeneficiaries.find((person) => person.tin === trimmed);

  if (savedMatch) {
    const savedName = savedMatch.display_name?.trim() || '';
    const nameEn = savedName || dbMatch?.nameEn || trimmed;
    const nameBn = savedName || dbMatch?.nameBn || trimmed;
    return {
      tin: trimmed,
      nameEn,
      nameBn,
      source: 'beneficiary',
      classification: resolveClassification(trimmed) ?? 'NON_COMPANY',
      listName: savedMatch.listName ?? null,
    };
  }

  if (ownProfile && ownProfile.tin === trimmed) {
    return {
      tin: trimmed,
      nameEn: dbMatch?.nameEn || ownProfile.name,
      nameBn: dbMatch?.nameBn || ownProfile.name,
      source: 'self',
      classification: resolveClassification(trimmed) ?? 'NON_COMPANY',
    };
  }

  if (dbMatch) {
    return {
      tin: dbMatch.tin,
      nameEn: dbMatch.nameEn,
      nameBn: dbMatch.nameBn,
      source: 'database',
      classification: resolveClassification(dbMatch.tin),
    };
  }

  return null;
}
