import type {
  AuditLog,
  ChallanReceipt,
  CorrectionRequest,
  IncidentReport,
  TaxpayerProfile,
  UserRole,
} from '../../types/tax';
import type { DemoUser } from '../../data/demoUsers';
import { DEMO_TAXPAYERS } from '../../data/mockData';
import { isPreviewOfflineMode } from '../../utils/lazyWithRetry';

const PREVIEW_STORAGE_KEY = 'taxpay-taxpayer-preview-user';

export const SAMPLE_TAXPAYER_ROLES: UserRole[] = [
  'TAXPAYER_INDIVIDUAL',
  'TAXPAYER_CORPORATE',
  'WITHHOLDING_AGENT',
];

export const isOfflinePreviewRuntime = (): boolean =>
  isPreviewOfflineMode({
    supabaseDisabled: import.meta.env?.VITE_SUPABASE_DISABLED,
    supabaseUrl: import.meta.env?.VITE_SUPABASE_URL,
    supabasePublishableKey: import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY,
  });

export const readOfflinePreviewId = (): string | null => {
  try {
    return window.sessionStorage.getItem(PREVIEW_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const writeOfflinePreviewId = (id: string): void => {
  try {
    window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, id);
  } catch {
    /* Keep in-memory demo preview usable when iframe/private storage is restricted. */
  }
};

/**
 * Browser history can restore a visual-only taxpayer sample after refresh.
 * This is never an identity, permission or tax-credit entitlement, and a newly
 * opened deep link without our own history state still starts as a guest.
 */
export const historySampleRole = (route: string, state: unknown): UserRole | null => {
  if (!state || typeof state !== 'object') return null;
  const record = state as Record<string, unknown>;
  return record.taxpayRoute === route &&
    typeof record.taxpaySampleRole === 'string' &&
    SAMPLE_TAXPAYER_ROLES.includes(record.taxpaySampleRole as UserRole)
    ? (record.taxpaySampleRole as UserRole)
    : null;
};

/**
 * Never conflate multiple fictional demo users under one taxpayer identifier.
 * URL demo slots are NOT authenticated persons or tax-credit owners.
 */
export const resolveTaxpayerProfile = (
  userRole: UserRole,
  demoUser: DemoUser | null,
): TaxpayerProfile => {
  const baseTaxpayerProfile: TaxpayerProfile =
    userRole === 'TAXPAYER_CORPORATE'
      ? DEMO_TAXPAYERS['CORPORATE_ENTITY']
      : userRole === 'WITHHOLDING_AGENT'
        ? DEMO_TAXPAYERS['WITHHOLDING_DEDUCTOR']
        : DEMO_TAXPAYERS['INDIVIDUAL_REGULAR'];

  const firstTimeDemo = Boolean(
    demoUser &&
      (['user7', 'user8', 'user9', 'user10'].includes(demoUser.id) ||
        Number(demoUser.id.slice(4)) >= 31),
  );

  if (firstTimeDemo && demoUser) {
    return {
      tin: demoUser.tin,
      nameEn: demoUser.nameEn,
      nameBn: demoUser.nameBn,
      type: demoUser.role === 'TAXPAYER_CORPORATE' ? 'COMPANY' : 'INDIVIDUAL',
      taxZone: '',
      taxCircle: demoUser.taxCircle,
      phone: '',
      email: '',
      address: '',
      isWithholdingEntity: demoUser.role === 'WITHHOLDING_AGENT',
      representativeScope: { isAuthorized: false },
    };
  }

  if (demoUser) {
    return {
      ...baseTaxpayerProfile,
      tin: demoUser.tin,
      taxCircle: demoUser.taxCircle,
      nameEn: demoUser.nameEn,
      nameBn: demoUser.nameBn,
      email: 'demo@example.invalid',
      phone: 'Not provided (demo)',
      representativeScope: { isAuthorized: false },
    };
  }

  return baseTaxpayerProfile;
};

export const formatAuditTimestamp = (): string =>
  new Date().toISOString().replace('T', ' ').substring(0, 19);

export const buildAuditLogEntry = (
  userRole: UserRole,
  action: string,
  targetId: string,
  details: string,
): AuditLog => ({
  id: `aud-${Date.now()}`,
  timestamp: formatAuditTimestamp(),
  actor: userRole,
  actorRole: userRole,
  action,
  targetId,
  ipAddress: '10.24.110.88',
  details,
  immutableHash:
    Math.random().toString(16).substring(2, 18) +
    Math.random().toString(16).substring(2, 18),
});

export const buildCorrectionRequestEntry = (
  corrData: Omit<CorrectionRequest, 'id' | 'ticketNo' | 'lastUpdated'>,
): CorrectionRequest => ({
  ...corrData,
  id: `corr-${Date.now()}`,
  ticketNo: `CORR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`,
  lastUpdated: formatAuditTimestamp(),
});

export const applyCorrectionWorkflowTransition = (
  correction: CorrectionRequest,
  stage: CorrectionRequest['workflowStage'],
  remarks: string,
): CorrectionRequest => ({
  ...correction,
  workflowStage: stage,
  ...(stage === 'REVIEWER_CHECKED' ? { reviewerRemarks: remarks } : {}),
  ...(stage === 'APPROVER_FINALIZED' ? { approverRemarks: remarks } : {}),
  ...(stage === 'REJECTED' ? { approverRemarks: `Rejected: ${remarks}` } : {}),
  lastUpdated: formatAuditTimestamp(),
});

export const buildIncidentReportEntry = (
  incData: Omit<IncidentReport, 'id' | 'incidentNumber' | 'reportDate' | 'status'>,
): IncidentReport => ({
  ...incData,
  id: `inc-${Date.now()}`,
  incidentNumber: `INC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
  reportDate: formatAuditTimestamp(),
  status: 'SUBMITTED',
});

export const findMatchingReceipt = (
  receipts: ChallanReceipt[],
  query: string,
  mobile = '',
): ChallanReceipt | undefined => {
  const clean = query.trim().toUpperCase();
  const cleanMobile = mobile.replace(/\D/g, '');
  return receipts.find(
    (r) =>
      (!r.receiptMobile || r.receiptMobile === cleanMobile) &&
      (r.challanNo.toUpperCase() === clean ||
        r.tokenNumber.toUpperCase() === clean ||
        r.gatewayTransactionId.toUpperCase() === clean),
  );
};
