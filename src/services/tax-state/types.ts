import type {
  AuditLog,
  CaseRecord,
  ChallanReceipt,
  CorrectionRequest,
  GatewayHealth,
  IncidentReport,
  Language,
  TaxLedgerEntry,
  TaxpayerProfile,
  UserRole,
} from '../../types/tax';
import type { DemoUser } from '../../data/demoUsers';
import type { PaymentReuse } from '../paymentReuse';

export type BannerPaymentService =
  | 'TAX_WITH_RETURN'
  | 'ADVANCE_TAX'
  | 'SOURCE_TAX_DEPOSIT'
  | 'TRAVEL_TAX';

export interface PaymentBeneficiaryPrefill {
  tin: string;
  name: string;
  additional?: { tin: string; name: string }[];
  /** Optional handoff from the isolated parallel entry; no payment or authorization is implied. */
  parallelSource?: true;
  parallelForSelf?: boolean;
  parallelAllocations?: {
    taxpayerTin: string;
    headId: number;
    assessmentYear: string;
    amount: string;
  }[];
}

export interface BeneficiarySavePrefill {
  ownerUid: string;
  tin: string;
  name: string;
}

export type TaxRouteParams = Record<string, unknown>;

export interface TaxStateContextType {
  currentRoute: string;
  isPaymentServiceChoiceOpen: boolean;
  setPaymentServiceChoiceOpen: (open: boolean) => void;
  paymentServiceInitialSelection: BannerPaymentService | null;
  openPaymentServiceChoice: (service?: BannerPaymentService) => void;
  openAllTaxPayments: () => void;
  unifiedPaymentEntryRequested: boolean;
  paymentBeneficiaryPrefill: PaymentBeneficiaryPrefill | null;
  pendingBeneficiarySave: BeneficiarySavePrefill | null;
  startBeneficiarySave: (request: BeneficiarySavePrefill) => void;
  clearPendingBeneficiarySave: () => void;
  paymentReuse: PaymentReuse | null;
  startPaymentReuse: (reuse: PaymentReuse) => void;
  setPaymentBeneficiaryPrefill: (value: PaymentBeneficiaryPrefill | null) => void;
  demoUser: DemoUser | null;
  previewAccount: DemoUser | null;
  loginPreviewAccount: (
    userId: string,
    password: string,
    options?: { preserveRoute?: boolean },
  ) => Promise<boolean>;
  clearPreviewAccount: () => void;
  logoutPreviewAccount: () => Promise<void>;
  routeParams: Record<string, any>;
  navigate: (route: string, params?: Record<string, any>) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  taxpayerProfile: TaxpayerProfile;
  receipts: ChallanReceipt[];
  selectedReceipt: ChallanReceipt | null;
  selectReceipt: (id: string | null) => void;
  ledgerEntries: TaxLedgerEntry[];
  corrections: CorrectionRequest[];
  cases: CaseRecord[];
  incidents: IncidentReport[];
  auditLogs: AuditLog[];
  gatewayHealth: GatewayHealth[];
  isParityModalOpen: boolean;
  setIsParityModalOpen: (open: boolean) => void;
  addPaymentReceipt: (receipt: ChallanReceipt) => void;
  addCorrectionRequest: (
    corr: Omit<CorrectionRequest, 'id' | 'ticketNo' | 'lastUpdated'>,
  ) => string;
  advanceCorrectionWorkflow: (
    id: string,
    stage: CorrectionRequest['workflowStage'],
    remarks: string,
  ) => void;
  addIncidentReport: (
    inc: Omit<IncidentReport, 'id' | 'incidentNumber' | 'reportDate' | 'status'>,
  ) => string;
  logAuditAction: (action: string, targetId: string, details: string) => void;
  lookupReceipt: (query: string, mobile?: string) => ChallanReceipt | undefined;
}
