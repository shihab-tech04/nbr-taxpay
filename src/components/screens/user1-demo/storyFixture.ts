import type { PaymentReuse } from '../../../services/paymentReuse';
import type { ChallanReceipt } from '../../../types/tax';

export type StoryKind = 'income' | 'tds' | 'ait' | 'travel' | 'refund' | 'adjustment';
export type StoryState = 'POSTED' | 'PENDING' | 'FAILED' | 'REVERSED' | 'DISPUTED' | 'REQUESTED';

export type StoryRecordItem = {
  id: string;
  year: string;
  date: string;
  occurredAt?: string;
  kind: StoryKind;
  amount: number;
  state: StoryState;
  title: string;
  detail: string;
  channel: string;
  ref: string;
  challan?: string;
  beneficiaryTin?: string;
  sql?: { receipts: ChallanReceipt[]; reuse: PaymentReuse | null };
  years?: string[];
  typeLabel?: string;
};

export const STORY_PANEL_CLASS = 'min-w-0 rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5';
export const STORY_ACTION_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-taxpay-border bg-taxpay-surface px-3 text-sm font-semibold text-taxpay-dark transition hover:bg-taxpay-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary';

export const normalizeStoryAY = (input: string): string => {
  const year = /^(20\d{2})-(\d{2})$/.exec(input.trim());
  return year ? `${year[1]}-20${year[2]}` : input.trim();
};

export const STORY_TAX_YEARS = [
  { year: '2025-2026', liability: 180000, description: 'Salary and professional income' },
  { year: '2024-2025', liability: 125000, description: 'Previous assessment year' },
  { year: '2023-2024', liability: 90000, description: 'Earlier assessment year' },
] as const;

export const STORY_EVENTS: readonly StoryRecordItem[] = [
  { id: 'U1-001', year: '2025-2026', date: '2025-09-30', kind: 'tds', amount: 27000, state: 'POSTED', title: 'Salary withholding', detail: 'Salary withholding entry', channel: 'Employer channel (unverified)', ref: 'DEMO-ETDS-SAL-01' },
  { id: 'U1-002', year: '2025-2026', date: '2025-12-14', kind: 'ait', amount: 20000, state: 'POSTED', title: 'Advance income tax', detail: 'Advance-tax allocation entry', channel: 'Bank channel (unverified)', ref: 'DEMO-AIT-01', challan: 'DEMO-CH-AIT-01' },
  { id: 'U1-003', year: '2025-2026', date: '2026-01-18', kind: 'tds', amount: 9000, state: 'POSTED', title: 'Bank interest withholding', detail: 'Bank withholding entry', channel: 'Bank channel (unverified)', ref: 'DEMO-ETDS-BANK-02' },
  { id: 'U1-004', year: '2025-2026', date: '2026-03-15', kind: 'ait', amount: 12000, state: 'POSTED', title: 'Additional advance tax', detail: 'Advance-tax allocation entry', channel: 'Bank channel (unverified)', ref: 'DEMO-AIT-02', challan: 'DEMO-CH-AIT-02' },
  { id: 'U1-005', year: '2025-2026', date: '2026-03-29', kind: 'tds', amount: 12000, state: 'POSTED', title: 'Professional fee withholding', detail: 'Professional fee withholding entry', channel: 'Deductor channel (unverified)', ref: 'DEMO-ETDS-PRO-03' },
  { id: 'U1-006', year: '2025-2026', date: '2026-04-08', kind: 'travel', amount: 6500, state: 'POSTED', title: 'Travel tax payment', detail: 'Separate travel-tax category; not an income-tax credit', channel: 'Card channel (unverified)', ref: 'DEMO-TRAVEL-01', challan: 'DEMO-CH-TRAVEL-01', beneficiaryTin: ['8888', '8888', '8888'].join('') },
  { id: 'U1-007', year: '2025-2026', date: '2026-06-21', kind: 'income', amount: 30000, state: 'POSTED', title: 'Tax with return — part 1', detail: 'Payment status and ledger allocation', channel: 'Bank transfer channel (unverified)', ref: 'DEMO-PAY-01', challan: 'DEMO-CH-INC-01', beneficiaryTin: ['2222', '2222', '2222'].join('') },
  { id: 'U1-008', year: '2025-2026', date: '2026-09-14', kind: 'income', amount: 45000, state: 'POSTED', title: 'Tax with return — part 2', detail: 'Payment status and linked ledger entry', channel: 'Mobile banking channel (unverified)', ref: 'DEMO-PAY-02', challan: 'DEMO-CH-INC-02', beneficiaryTin: ['9090', '0000', '0011'].join('') },
  { id: 'U1-009', year: '2025-2026', date: '2026-10-12', kind: 'income', amount: 14000, state: 'PENDING', title: 'Pending bank reconciliation', detail: 'No settlement or ledger credit assigned', channel: 'Internet banking channel (unverified)', ref: 'DEMO-PAY-PEND-01' },
  { id: 'U1-010', year: '2025-2026', date: '2026-09-23', kind: 'income', amount: 9000, state: 'FAILED', title: 'Failed payment attempt', detail: 'Gateway failure — no settlement', channel: 'Card channel (unverified)', ref: 'DEMO-PAY-FAIL-01' },
  { id: 'U1-011', year: '2025-2026', date: '2026-05-04', kind: 'income', amount: 5000, state: 'REVERSED', title: 'Reversed attempted payment', detail: 'Reversed payment, excluded from credits', channel: 'Mobile banking channel (unverified)', ref: 'DEMO-PAY-REV-01' },
  { id: 'U1-012', year: '2025-2026', date: '2026-09-28', kind: 'tds', amount: 7000, state: 'DISPUTED', title: 'Unmatched withholding candidate', detail: 'Ownership not established; excluded from recognized credits', channel: 'Unmatched deductor', ref: 'DEMO-ETDS-DISPUTED' },
  { id: 'U1-013', year: '2025-2026', date: '2026-10-02', kind: 'refund', amount: 10000, state: 'REQUESTED', title: 'Refund inquiry', detail: 'Not approved and not disbursed; not deducted from liability', channel: 'Request channel (unverified)', ref: 'DEMO-REFUND-01' },
  { id: 'U1-014', year: '2025-2026', date: '2026-10-06', kind: 'adjustment', amount: 3000, state: 'REQUESTED', title: 'Credit reassignment inquiry', detail: 'Under review; no posting or adjustment of balances', channel: 'Review channel (unverified)', ref: 'DEMO-ADJ-01' },
  { id: 'U1-101', year: '2024-2025', date: '2024-09-10', kind: 'tds', amount: 25000, state: 'POSTED', title: 'Salary withholding', detail: 'Withholding record', channel: 'Employer channel (unverified)', ref: 'DEMO-ETDS-24-01' },
  { id: 'U1-102', year: '2024-2025', date: '2024-11-30', kind: 'ait', amount: 20000, state: 'POSTED', title: 'Advance income tax', detail: 'Advance-tax allocation', channel: 'Bank channel (unverified)', ref: 'DEMO-AIT-24-01', challan: 'DEMO-CH-24-AIT' },
  { id: 'U1-103', year: '2024-2025', date: '2025-06-25', kind: 'income', amount: 40000, state: 'POSTED', title: 'Tax payment part 1', detail: 'Payment amount', channel: 'Bank channel (unverified)', ref: 'DEMO-PAY-24-01', challan: 'DEMO-CH-24-01' },
  { id: 'U1-104', year: '2024-2025', date: '2025-09-10', kind: 'income', amount: 30000, state: 'POSTED', title: 'Tax payment part 2', detail: 'Payment amount', channel: 'Bank channel (unverified)', ref: 'DEMO-PAY-24-02', challan: 'DEMO-CH-24-02' },
  { id: 'U1-201', year: '2023-2024', date: '2023-09-12', kind: 'tds', amount: 30000, state: 'POSTED', title: 'Salary withholding', detail: 'Withholding record', channel: 'Employer channel (unverified)', ref: 'DEMO-ETDS-23-01' },
  { id: 'U1-202', year: '2023-2024', date: '2024-01-20', kind: 'ait', amount: 15000, state: 'POSTED', title: 'Advance tax', detail: 'Advance-tax allocation', channel: 'Bank channel (unverified)', ref: 'DEMO-AIT-23-01', challan: 'DEMO-CH-23-AIT' },
  { id: 'U1-203', year: '2023-2024', date: '2024-08-20', kind: 'income', amount: 45000, state: 'POSTED', title: 'Tax with return', detail: 'Historical payment record', channel: 'Bank channel (unverified)', ref: 'DEMO-PAY-23-01', challan: 'DEMO-CH-23-01' },
];

export const STORY_KIND_LABELS: Record<StoryKind, [string, string]> = {
  income: ['Income tax', 'আয়কর'],
  tds: ['TDS / withholding', 'উৎসে কর'],
  ait: ['Advance income tax', 'অগ্রিম আয়কর'],
  travel: ['Travel tax', 'ভ্রমণ কর'],
  refund: ['Refund inquiry', 'ফেরত অনুসন্ধান'],
  adjustment: ['Adjustment inquiry', 'সমন্বয় অনুসন্ধান'],
};

export const STORY_STATE_LABELS: Record<StoryState, [string, string]> = {
  POSTED: ['Recorded', 'রেকর্ড হয়েছে'],
  PENDING: ['Awaiting reconciliation', 'সমন্বয়ের অপেক্ষায়'],
  FAILED: ['Payment failed', 'পেমেন্ট ব্যর্থ'],
  REVERSED: ['Reversed', 'ফেরত/রিভার্স হয়েছে'],
  DISPUTED: ['Unmatched / disputed', 'অমিল/বিরোধপূর্ণ'],
  REQUESTED: ['Requested only', 'শুধু আবেদন করা হয়েছে'],
};

export const formatStoryAmount = (n: number, bn: boolean): string =>
  `৳ ${new Intl.NumberFormat(bn ? 'bn-BD' : 'en-BD', { maximumFractionDigits: 0 }).format(n)}`;

export const formatStoryDate = (date: string, bn: boolean): string =>
  new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

export function storyYearSummary(year: string) {
  const base = STORY_TAX_YEARS.find((x) => x.year === year);
  if (!base) return null;
  const scoped = STORY_EVENTS.filter((x) => x.year === year);
  const sum = (kind: StoryKind) =>
    scoped.filter((x) => x.kind === kind && x.state === 'POSTED').reduce((v, x) => v + x.amount, 0);
  const tds = sum('tds');
  const ait = sum('ait');
  const direct = sum('income');
  const travel = sum('travel');
  const applied = tds + ait + direct;
  return {
    year,
    liability: base.liability,
    tds,
    ait,
    direct,
    travel,
    applied,
    outstanding: base.liability - applied,
    pending: scoped.filter((x) => x.state === 'PENDING').reduce((v, x) => v + x.amount, 0),
    failed: scoped.filter((x) => x.state === 'FAILED').length,
    disputed: scoped.filter((x) => x.state === 'DISPUTED').length,
    posted: scoped.filter((x) => x.state === 'POSTED').length,
  };
}
