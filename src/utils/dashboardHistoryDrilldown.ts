import type { PaymentTagGroup } from '../services/beneficiaryPaymentTags';
import type { DashboardChartService } from '../components/screens/dashboardBentoAnalytics';

export type DrilldownTagFilter = PaymentTagGroup | 'own' | 'all';
export type DrilldownServiceFilter = DashboardChartService | 'all';

export interface DrilldownAllocationCandidate {
  assessmentYear?: string | null;
  category?: string | null;
  beneficiary?: string | null;
  recipientTin?: string | null;
  tag?: PaymentTagGroup | 'own' | null;
}

export interface AllocationDrilldownFilters {
  year?: string;
  service?: DrilldownServiceFilter;
  tag?: DrilldownTagFilter;
  tagsReady?: boolean;
  beneficiary?: string;
  recipientTin?: string;
}

/** Normalize an assessment year string to canonical YYYY-YYYY form (e.g. 2025-26 -> 2025-2026). */
export function normalizeDrilldownYear(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'all') return null;
  const shortMatch = /^(20\d{2})-(\d{2})$/.exec(trimmed);
  if (shortMatch) return `${shortMatch[1]}-20${shortMatch[2]}`;
  if (/^20\d{2}-20\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

export function assessmentYearsMatch(candidate: unknown, target: unknown): boolean {
  const left = normalizeDrilldownYear(candidate);
  const right = normalizeDrilldownYear(target);
  return Boolean(left && right && left === right);
}

/** Accept only a valid 12- or 13-digit taxpayer TIN for in-memory drill-down matching. */
export function normalizeDrilldownTin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^\d{12,13}$/.test(trimmed) ? trimmed : '';
}

export function normalizeDrilldownService(raw: unknown): DrilldownServiceFilter {
  const value = String(raw ?? '');
  return ['income', 'tds', 'ait', 'other', 'travel'].includes(value)
    ? (value as DashboardChartService)
    : 'all';
}

export function normalizeDrilldownTag(raw: unknown): DrilldownTagFilter {
  const value = String(raw ?? '');
  return ['family', 'friends', 'clients', 'others', 'own', 'unassigned'].includes(value)
    ? (value as PaymentTagGroup | 'own')
    : 'all';
}

export function categoryMatchesDrilldownService(
  category: string | null | undefined,
  service: DrilldownServiceFilter
): boolean {
  if (service === 'all') return true;
  const normalized = String(category ?? '').trim().toUpperCase();
  if (!normalized) return false;
  if (service === 'income') return normalized === 'TAX_WITH_RETURN';
  if (service === 'tds') return normalized === 'SOURCE_TAX_DEPOSIT';
  if (service === 'ait') return normalized === 'ADVANCE_TAX';
  if (service === 'travel') return normalized === 'TRAVEL_TAX';
  return (
    normalized !== 'TAX_WITH_RETURN' &&
    normalized !== 'SOURCE_TAX_DEPOSIT' &&
    normalized !== 'ADVANCE_TAX' &&
    normalized !== 'TRAVEL_TAX'
  );
}

export function hasActiveAllocationDrilldown(filters: AllocationDrilldownFilters): boolean {
  return Boolean(
    (filters.year && filters.year !== 'all') ||
      (filters.service && filters.service !== 'all') ||
      (filters.tag && filters.tag !== 'all') ||
      (filters.beneficiary && filters.beneficiary !== 'all') ||
      normalizeDrilldownTin(filters.recipientTin)
  );
}

/**
 * Evaluate all active allocation-level drill-down predicates against the SAME
 * eligible allocation so two separate allocations in one parent batch cannot
 * produce a cross-allocation false positive.
 */
export function matchesAllocationDrilldown(
  allocation: DrilldownAllocationCandidate,
  filters: AllocationDrilldownFilters
): boolean {
  const year = filters.year && filters.year !== 'all' ? filters.year : 'all';
  const service = filters.service ?? 'all';
  const tag = filters.tag ?? 'all';
  const beneficiary = filters.beneficiary && filters.beneficiary !== 'all' ? filters.beneficiary : 'all';
  const recipientTin = normalizeDrilldownTin(filters.recipientTin);

  if (year !== 'all' && !assessmentYearsMatch(allocation.assessmentYear, year)) {
    return false;
  }
  if (service !== 'all' && !categoryMatchesDrilldownService(allocation.category, service)) {
    return false;
  }
  if (beneficiary !== 'all' && allocation.beneficiary !== beneficiary) {
    return false;
  }
  if (recipientTin && normalizeDrilldownTin(allocation.recipientTin) !== recipientTin) {
    return false;
  }
  if (tag !== 'all') {
    if (!filters.tagsReady) return false;
    if (allocation.tag !== tag) return false;
  }
  return true;
}

export function transactionMatchesAllocationDrilldown(
  allocations: readonly DrilldownAllocationCandidate[],
  filters: AllocationDrilldownFilters
): boolean {
  if (!hasActiveAllocationDrilldown(filters)) return true;
  if (!allocations.length) return false;
  return allocations.some((allocation) => matchesAllocationDrilldown(allocation, filters));
}

export function serviceDrilldownLabel(service: DashboardChartService, language: 'en' | 'bn'): string {
  const bn = language === 'bn';
  switch (service) {
    case 'income':
      return bn ? 'রিটার্নসহ কর' : 'Tax with return';
    case 'tds':
      return bn ? 'উৎসে কর জমা' : 'Source tax deposit';
    case 'ait':
      return bn ? 'অগ্রিম কর' : 'Advance tax';
    case 'travel':
      return bn ? 'ভ্রমণ কর' : 'Travel tax';
    case 'other':
      return bn ? 'অন্যান্য কর' : 'Other tax';
  }
}
