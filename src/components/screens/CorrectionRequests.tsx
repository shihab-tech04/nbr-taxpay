import { TaxPayTransactionGrid } from '../ui/TaxPayTransactionGrid';
import { PaymentStatusBadge } from '../ui/PaymentStatusBadge';
import { CorrectionRequestDetailsModal } from '../ui/CorrectionRequestDetailsModal';
import React, { useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import { UiButton, UiSelect } from '../ui/Controls';
import { Send } from 'lucide-react';
import { TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterToolbar,
  TaxPayTablePagination,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import { ASSESSMENT_YEARS } from '../../data/taxConstants';
import { collectAssessmentYearOptions, countActiveTableFilters, downloadTableCsv, paginateRows } from '../../utils/unifiedTableHelpers';
import { filterOwnedLocalCorrections, resolveCorrectionSourceAttribution } from '../../utils/correctionAttribution';
import type { ChallanReceipt, CorrectionRequest } from '../../types/tax';
import { listPreviewCorrections, submitPreviewCorrection, type PreviewCorrectionRecord } from '../../services/previewCorrections';
import {
  buildCorrectionFieldDiffs,
  buildPaymentStatusHistory,
  canonicalPaymentStatusLabel,
  canonicalPaymentStatusOptions,
  isPendingCanonicalStatus,
  isReportCaseKind,
  resolveCaseLifecycleStatus,
  type CanonicalPaymentStatus,
} from '../../services/paymentStatusLifecycle';
import { activePreviewSession } from '../../services/previewAccountSession';
import { getDetailedStorySessionPayments } from '../../services/story1AccountPaymentHistory';
import { makeConfirmedReceipt } from '../../services/confirmedPaymentCertificate';
import { clearReceivedPaymentCaseIntent, readReceivedPaymentCaseIntent, type ReceivedPaymentCaseIntent } from '../../services/receivedPaymentCaseIntent';
import { disconnectedRecipientMode, listDisconnectedRecipientCases, readDisconnectedRecipientCaseReceipt, readDisconnectedRecipientCorrectionSelection, submitDisconnectedRecipientCase } from '../../services/disconnectedRecipientNotices';
import {
  filterCorrectionReferences,
  filterDisplayedCorrectionCases,
  formatCorrectionTin,
  headNameForCode,
  mapLocalRecipientCorrectionRow,
  normalizeCorrectionYear,
  type FieldErrorMap,
  type HistoricalCorrectionReference,
  type VisibleCorrection,
} from './correction-requests/helpers';
import { CorrectionRequestForm } from './correction-requests/CorrectionRequestForm';
import {
  ApprovedCorrectionProjectionCard,
  CorrectionAmountCell,
  CorrectionDateCell,
  CorrectionHeadCell,
  CorrectionPartyByCell,
  CorrectionPartyForCell,
  resolveCorrectionAmountLabel,
  resolveCorrectionHeadLabel,
} from './correction-requests/CorrectionRegisterCells';

export const CorrectionRequests: React.FC<{
  activityTabs?: boolean;
  recordedReceipts?: readonly ChallanReceipt[];
  historicalRecords?: readonly HistoricalCorrectionReference[];
  preferredReference?: string;
  preferredAllocationId?: string;
  embedded?: boolean;
  historyOnly?: boolean;
  assessmentYear?: string;
  onAssessmentYearChange?: (year: string) => void;
  availableYears?: readonly string[];
  onViewRequests?: () => void;
  onCancel?: () => void;
}> = ({
  activityTabs = false,
  recordedReceipts = [],
  historicalRecords = [],
  preferredReference = '',
  preferredAllocationId = '',
  embedded = false,
  historyOnly = false,
  assessmentYear = 'all',
  onAssessmentYearChange,
  availableYears,
  onViewRequests,
  onCancel,
}) => {
  const formId = useId();
  const footerTarget = useContext(TaxPayModalFooterTarget);
  const { corrections, receipts, taxpayerProfile, userRole, demoUser, addCorrectionRequest, language, previewAccount, routeParams } = useTaxState();
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const { user: authenticatedUser } = useAccountIdentity();
  const session = activePreviewSession();
  const ownerKey = previewAccount && session?.profileId === previewAccount.id ? session.capability : null;
  const disconnectedMode = disconnectedRecipientMode();
  const serverMode = Boolean(ownerKey) && !disconnectedMode;
  const [recipientCaseIntent] = useState<ReceivedPaymentCaseIntent | null>(() => (disconnectedMode ? readReceivedPaymentCaseIntent() : null));
  const localCorrectionRequested =
    disconnectedMode &&
    recipientCaseIntent?.source === 'local-demo' &&
    recipientCaseIntent.caseKind === 'CORRECTION_REVIEW';
  const localCorrectionSelection =
    localCorrectionRequested && recipientCaseIntent && demoUser?.id
      ? (() => {
          try {
            return readDisconnectedRecipientCorrectionSelection(demoUser.id, recipientCaseIntent);
          } catch {
            return null;
          }
        })()
      : null;

  const [receiptState, setReceiptState] = useState<{ key: string | null; phase: 'loading' | 'ready' | 'error'; rows: ChallanReceipt[] }>({
    key: null,
    phase: 'loading',
    rows: [],
  });
  const [receiptRetry, setReceiptRetry] = useState(0);
  const hasCallerReceipts = recordedReceipts.length > 0;
  useEffect(() => {
    let active = true;
    setReceiptState({ key: ownerKey, phase: serverMode && !(historyOnly && hasCallerReceipts) ? 'loading' : 'ready', rows: [] });
    if (!serverMode || (historyOnly && hasCallerReceipts)) {
      setReceiptState({ key: ownerKey, phase: 'ready', rows: [] });
      return () => {
        active = false;
      };
    }
    void getDetailedStorySessionPayments()
      .then((payments) => {
        if (!active || activePreviewSession()?.capability !== ownerKey) return;
        const rows = payments.flatMap((payment) => {
          try {
            return [makeConfirmedReceipt(payment)];
          } catch {
            return [];
          }
        });
        setReceiptState({ key: ownerKey, phase: 'ready', rows });
      })
      .catch(() => {
        if (active) setReceiptState({ key: ownerKey, phase: 'error', rows: [] });
      });
    return () => {
      active = false;
    };
  }, [ownerKey, serverMode, receiptRetry, historyOnly, hasCallerReceipts]);

  const receiptPhase = receiptState.key === ownerKey ? receiptState.phase : 'loading';
  const regularReceipts = serverMode
    ? [
        ...recordedReceipts,
        ...(receiptState.key === ownerKey ? receiptState.rows : []),
      ]
    : previewAccount
      ? [...recordedReceipts]
      : [
          ...taxpayerPreviewReceipts(receipts, taxpayerProfile.tin, userRole, demoUser, Boolean(authenticatedUser)),
          ...recordedReceipts,
        ].filter((r) => r.isSimulatedDemo === true && r.payerTin === taxpayerProfile.tin);
  const visibleReceipts = localCorrectionRequested
    ? localCorrectionSelection
      ? [localCorrectionSelection.receipt]
      : []
    : [...new Map([...regularReceipts].map((r) => [r.paymentTransactionId || r.challanNo, r])).values()];

  const [serverRecords, setServerRecords] = useState<PreviewCorrectionRecord[]>([]);
  const [localCaseSnapshot,setLocalCaseSnapshot]=useState<{owner:string|null;rows:PreviewCorrectionRecord[];status:'idle'|'loading'|'ready'|'error'}>({owner:null,rows:[],status:'idle'});
  const localCaseOwner=disconnectedMode?demoUser?.id??null:null;
  const localCaseSnapshotCurrent=Boolean(localCaseOwner)&&localCaseSnapshot.owner===localCaseOwner;
  const localCaseRecords=localCaseSnapshotCurrent&&localCaseSnapshot.status==='ready'?localCaseSnapshot.rows:[];
  const localHistoryLoading=Boolean(localCaseOwner)&&(!localCaseSnapshotCurrent||localCaseSnapshot.status==='loading');
  const localHistoryError=localCaseSnapshotCurrent&&localCaseSnapshot.status==='error';

  const [historyLoading, setHistoryLoading] = useState(Boolean(previewAccount));
  const [historyError, setHistoryError] = useState(false);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [historyOwner, setHistoryOwner] = useState<string | null>(null);
  const [viewedCase, setViewedCase] = useState<{ owner: string | null; id: string } | null>(null);

  useEffect(() => {
    let active = true;
    let sequence = 0;
    setServerRecords([]);
    setHistoryOwner(serverMode ? ownerKey : disconnectedMode ? demoUser?.id ?? null : ownerKey);
    setHistoryError(Boolean(previewAccount && !serverMode && !disconnectedMode));
    setHistoryLoading(serverMode && !embedded);
    if (!serverMode || embedded) {
      return () => {
        active = false;
      };
    }
    const load = () => {
      const attempt = ++sequence;
      setHistoryLoading(true);
      setHistoryError(false);
      void listPreviewCorrections()
        .then((rows) => {
          if (active && attempt === sequence) setServerRecords(rows);
        })
        .catch(() => {
          if (active && attempt === sequence) setHistoryError(true);
        })
        .finally(() => {
          if (active && attempt === sequence) setHistoryLoading(false);
        });
    };
    load();
    window.addEventListener('taxpay:preview-corrections-changed', load);
    window.addEventListener('taxpay:correction-notices-changed', load);
    window.addEventListener('taxpay:received-notices-changed', load);
    window.addEventListener('focus', load);
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refreshVisible);
    const timer = window.setInterval(refreshVisible, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('taxpay:preview-corrections-changed', load);
      window.removeEventListener('taxpay:correction-notices-changed', load);
      window.removeEventListener('taxpay:received-notices-changed', load);
      window.removeEventListener('focus', load);
    };
  }, [ownerKey, serverMode, historyRetry, embedded, Boolean(previewAccount), disconnectedMode, demoUser?.id]);

  useEffect(() => {
    if (!disconnectedMode || !demoUser?.id) {
      setLocalCaseSnapshot({ owner: null, rows: [], status: 'idle' });
      return;
    }
    const owner = demoUser.id;
    let active = true;
    const load = () => {
      setLocalCaseSnapshot({owner,rows:[],status:'loading'});
      try {
        const rows = listDisconnectedRecipientCases(owner);
        if (active) setLocalCaseSnapshot({ owner, rows, status: 'ready' });
      } catch {
        if (active) setLocalCaseSnapshot({ owner, rows: [], status: 'error' });
      }
    };
    load();
    window.addEventListener('taxpay:preview-corrections-changed', load);
    window.addEventListener('focus', load);
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      active = false;
      window.removeEventListener('taxpay:preview-corrections-changed', load);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  },[disconnectedMode,demoUser?.id,historyRetry]);

  const ownedLocalCorrectionIds = new Set(
    filterOwnedLocalCorrections({
      corrections,
      visibleReceipts,
      ownerTin: taxpayerProfile.tin,
      scopedAllocationId: localCorrectionSelection?.allocationId ?? null,
    }).map((item) => item.id),
  );
  const localCorrections = corrections.filter(c=>visibleReceipts.some(r=>r.challanNo===c.challanNo)&&ownedLocalCorrectionIds.has(c.id));
  const recordOwner = serverMode ? ownerKey : disconnectedMode ? demoUser?.id ?? null : ownerKey;
  const visibleCorrections:VisibleCorrection[]=serverMode
    ?(historyOwner===ownerKey?serverRecords:[]).map(row=>({
      id: row.id,
      paymentId: row.paymentId,
      caseKind: row.caseKind ?? 'CORRECTION_REVIEW',
      ticketNo: (row.caseKind === 'UNSOLICITED_PAYMENT_REPORT' ? 'SIM-RPT-' : 'SIM-CORR-') + row.id,
      challanNo: row.originalReference,
      taxpayerTin: taxpayerProfile.tin,
      taxpayerName: taxpayerProfile.nameEn,
      requestedBy: taxpayerProfile.nameEn,
      requestDate: row.createdAt,
      lastUpdated: row.reviewUpdatedAt ?? row.createdAt,
      currentAssessmentYear: row.currentAY,
      proposedAssessmentYear: row.proposedAY,
      currentCircle: row.currentCircle,
      proposedCircle: row.proposedCircle,
      currentHeadCode: row.currentHeadCode,
      proposedHeadCode: row.proposedHeadCode,
      reason: row.reason,
      workflowStage: 'MAKER_SUBMITTED' as const,
      simulationRecorded: true,
      officeSyncState: row.officeSyncState,
      reviewState: row.reviewState,
      reviewUpdatedAt: row.reviewUpdatedAt ?? null,
      approverRemarks: row.reviewReason ?? undefined,
      initiatedBy: row.initiatedBy,
      requestedOutcome: row.requestedOutcome,
      evidenceNote: row.evidenceNote,
      appliedCorrection: row.appliedCorrection ?? null,
      localOnly: row.localOnly,
      ...(row.allocationIndex !== null ? { targetAllocationIndex: row.allocationIndex } : {}),
      ...(row.allocationId ? { targetAllocationId: row.allocationId } : {}),
    }))
    :localCorrections;

  const localRecipientCorrections: VisibleCorrection[] = (recordOwner === demoUser?.id ? localCaseRecords : [])
    .filter((row) => row.caseKind === 'CORRECTION_REVIEW' || row.caseKind === 'UNSOLICITED_PAYMENT_REPORT')
    .map((row) => mapLocalRecipientCorrectionRow(row, taxpayerProfile.tin, taxpayerProfile.nameEn));
  const displayedCorrections: VisibleCorrection[] = disconnectedMode
    ? [...visibleCorrections, ...localRecipientCorrections]
    : visibleCorrections;

  const viewed = viewedCase?.owner === recordOwner ? displayedCorrections.find((c) => c.id === viewedCase.id) : undefined;
  const caseReceipt = (c: VisibleCorrection) => {
    const local =
      disconnectedMode && demoUser?.id
        ? localCaseRecords.find(
            (row) =>
              (row.caseKind === 'CORRECTION_REVIEW' || row.caseKind === 'UNSOLICITED_PAYMENT_REPORT') &&
              row.originalReference === c.challanNo &&
              row.allocationId === c.targetAllocationId,
          )
        : undefined;
    if (local) {
      try {
        return readDisconnectedRecipientCaseReceipt(demoUser!.id, local);
      } catch {
        return undefined;
      }
    }
    return visibleReceipts.find(
      (r) =>
        (c.paymentId && r.paymentTransactionId === c.paymentId) ||
        r.challanNo === c.challanNo ||
        r.paymentTransactionId === c.challanNo,
    );
  };
  const caseLifecycleStatus = (c: VisibleCorrection) =>
    resolveCaseLifecycleStatus({
      caseKind: c.caseKind,
      officeSyncState: c.officeSyncState,
      reviewState: c.reviewState,
      localOnly: c.localOnly,
    });

  const routeReference = localCorrectionRequested
    ? recipientCaseIntent!.originalReference.slice(0, 80)
    : typeof routeParams?.originalReference === 'string'
      ? routeParams.originalReference.slice(0, 80)
      : '';
  const contextualAllocationId =
    (localCorrectionSelection?.allocationId ?? preferredAllocationId) ||
    (typeof routeParams?.allocationId === 'string' ? routeParams.allocationId.trim() : '');
  const [challanNo, setChallanNo] = useState(preferredReference || routeReference);
  const [referenceSearch, setReferenceSearch] = useState('');
  const visibleHistorical = serverMode && previewAccount?.id === 'user1' ? historicalRecords : [];
  const selectedHistorical = visibleHistorical.find((x) => x.reference === challanNo);
  const selectedReceipt = selectedHistorical
    ? undefined
    : visibleReceipts.find((r) => r.challanNo === challanNo || r.paymentTransactionId === challanNo) ??
      (!challanNo && !preferredReference && !routeReference ? visibleReceipts[0] : undefined);
  const selectedChallanNo = selectedHistorical?.reference ?? selectedReceipt?.challanNo ?? '';
  const allocations = selectedReceipt?.allocationItems ?? [];
  const indexedAllocations = allocations.map((allocation, originalIndex) => ({ allocation, originalIndex }));
  const contextualAllocationIndex = contextualAllocationId.trim()
    ? allocations.findIndex((a) => Boolean(a.allocationId) && a.allocationId === contextualAllocationId.trim())
    : -1;
  const [allocationIndex, setAllocationIndex] = useState(contextualAllocationIndex >= 0 ? String(contextualAllocationIndex) : '');

  const resolvedAttribution = resolveCorrectionSourceAttribution({
    selectedReceipt,
    selectedHistorical,
    contextualAllocationId,
    allocationIndexInput: allocationIndex,
  });
  const {
    invalidContextualAllocation,
    requiresAllocation,
    selectedIndex,
    selectedAllocation,
    pendingAllocation,
    sourceTin: rawSourceTin,
    sourceTaxpayerName: resolvedSourceTaxpayerName,
    currentAY,
    currentCircle,
    currentHeadCode,
  } = resolvedAttribution;

  const unavailablePlaceholder = pendingAllocation
    ? tr('Select an allocation first', 'প্রথমে পরিশোধের অংশ নির্বাচন করুন')
    : tr('Not recorded', 'তথ্য নেই');
  const displayedTin = formatCorrectionTin(rawSourceTin);
  const [proposedAY, setProposedAY] = useState('');
  const [proposedCircle, setProposedCircle] = useState('');
  const [proposedHeadCode, setProposedHeadCode] = useState('');
  const proposedHead = proposedHeadCode || currentHeadCode;
  const effectiveAY = proposedAY || currentAY;
  const effectiveCircle = proposedCircle.trim() || currentCircle;
  const reasonMaxLength = serverMode ? 1000 : 450;
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const pendingSubmission = useRef<{ fingerprint: string; key: string } | null>(null);
  const challanRef = useRef<HTMLSelectElement>(null);
  const allocationRef = useRef<HTMLSelectElement>(null);
  const proposedYearRef = useRef<HTMLSelectElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [caseSearch, setCaseSearch] = useState(typeof routeParams?.correctionRequestId === 'string' ? routeParams.correctionRequestId : '');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [internalYear, setInternalYear] = useState<string>(assessmentYear);
  const [statusFilter, setStatusFilter] = useState<CanonicalPaymentStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});

  const activeYear = onAssessmentYearChange ? assessmentYear : internalYear;
  const handleYearChange = (nextYear: string) => {
    if (onAssessmentYearChange) onAssessmentYearChange(nextYear);
    else setInternalYear(nextYear);
    setPage(1);
  };
  const yearOptions = useMemo(
    () =>
      collectAssessmentYearOptions(
        displayedCorrections.flatMap((item) => [item.currentAssessmentYear, item.proposedAssessmentYear]),
        availableYears ?? ASSESSMENT_YEARS,
      ),
    [displayedCorrections, availableYears],
  );

  useEffect(() => {
    const lockedIdx = contextualAllocationIndex >= 0 ? String(contextualAllocationIndex) : '';
    setAllocationIndex(lockedIdx);
    setProposedAY('');
    setProposedCircle('');
    setProposedHeadCode('');
    setReason('');
    setError('');
    setFieldErrors({});
    setSubmittedTicket(null);
  }, [selectedChallanNo, ownerKey, contextualAllocationIndex]);

  const currentHeadName = headNameForCode(currentHeadCode, language, selectedReceipt);
  const isReferenceLocked =
    Boolean(preferredReference) ||
    Boolean(localCorrectionSelection) ||
    (Boolean(routeReference) && Boolean(selectedHistorical || selectedReceipt));
  const isAllocationLocked =
    Boolean(localCorrectionSelection) || (Boolean(preferredAllocationId) && contextualAllocationIndex >= 0);
  const totalReferenceCount = visibleHistorical.length + visibleReceipts.length;
  const { filteredHistorical, filteredReceipts } = filterCorrectionReferences({
    needle: referenceSearch,
    selectedChallanNo,
    visibleHistorical,
    visibleReceipts,
    language,
  });

  const { yearCases, filteredCases: searchFilteredCases } = filterDisplayedCorrectionCases({
    displayedCorrections,
    assessmentYear: activeYear,
    caseSearch,
    language,
  });

  const focusControl = (el: HTMLElement | null) => {
    window.requestAnimationFrame(() => el?.focus());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    setSubmittedTicket(null);
    if ((!selectedReceipt && !selectedHistorical) || !selectedChallanNo) {
      const msg = tr('Select a payment reference.', 'একটি পরিশোধের রেফারেন্স নির্বাচন করুন।');
      setFieldErrors({ challan: msg });
      setError(msg);
      focusControl(challanRef.current);
      return;
    }
    if (requiresAllocation && !selectedAllocation) {
      const msg = tr('Select the exact payment allocation to correct.', 'সংশোধনের জন্য নির্দিষ্ট পরিশোধের অংশ নির্বাচন করুন।');
      setFieldErrors({ allocation: msg });
      setError(msg);
      focusControl(allocationRef.current);
      return;
    }
    const yearChanged = normalizeCorrectionYear(currentAY) !== normalizeCorrectionYear(effectiveAY);
    const circleChanged = currentCircle !== effectiveCircle;
    const headChanged = currentHeadCode !== proposedHead;
    if (!yearChanged && !circleChanged && !headChanged) {
      const msg = tr('Choose at least one different year, circle or payment head.', 'অন্তত একটি ভিন্ন করবর্ষ, সার্কেল বা কর খাত নির্বাচন করুন।');
      setFieldErrors({ proposals: msg });
      setError(msg);
      focusControl(proposedYearRef.current);
      return;
    }
    if (Array.from(proposedCircle.trim()).length > 120) {
      const msg = tr('Proposed circle must be 120 characters or fewer.', 'প্রস্তাবিত সার্কেল ১২০ অক্ষরের মধ্যে হতে হবে।');
      setFieldErrors({ proposals: msg });
      setError(msg);
      return;
    }
    const trimmedReason = reason.trim();
    const trimmedReasonLength = Array.from(trimmedReason).length;
    if (trimmedReasonLength < 10) {
      const msg = tr('Explain the correction in at least 10 characters.', 'সংশোধনের কারণ অন্তত ১০ অক্ষরে লিখুন।');
      setFieldErrors({ reason: msg });
      setError(msg);
      focusControl(reasonRef.current);
      return;
    }
    if (trimmedReasonLength > reasonMaxLength) {
      const msg = serverMode
        ? tr('Reason must be 1,000 characters or fewer.', 'সংশোধনের কারণ ১,০০০ অক্ষরের মধ্যে লিখুন।')
        : tr('Reason must be 450 characters or fewer in local mode.', 'স্থানীয় মোডে সংশোধনের কারণ ৪৫০ অক্ষরের মধ্যে লিখুন।');
      setFieldErrors({ reason: msg });
      setError(msg);
      focusControl(reasonRef.current);
      return;
    }
    submitLock.current = true;
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      if (previewAccount && !serverMode && !disconnectedMode) throw Error('Session expired');
      if (serverMode) {
        if (!selectedHistorical && !selectedReceipt?.paymentTransactionId) throw Error('Payment unavailable');
        const payload = {
          paymentId: selectedHistorical ? null : selectedReceipt!.paymentTransactionId!,
          ...(selectedHistorical ? { historicalReference: selectedHistorical.reference } : {}),
          allocationIndex: selectedAllocation ? selectedIndex : null,
          allocationId: selectedAllocation?.allocationId ?? null,
          proposedAY,
          proposedCircle: proposedCircle.trim(),
          proposedHeadCode,
          reason: trimmedReason,
        };
        const fingerprint = JSON.stringify([previewAccount?.id, payload]);
        if (pendingSubmission.current?.fingerprint !== fingerprint) {
          pendingSubmission.current = { fingerprint, key: crypto.randomUUID() };
        }
        const saved = await submitPreviewCorrection({ ...payload, requestKey: pendingSubmission.current.key });
        pendingSubmission.current = null;
        setServerRecords(rows=>[saved,...rows.filter(row=>row.id!==saved.id)]);
        setHistoryError(false);
        setHistoryLoading(false);
        if (activePreviewSession()?.capability !== ownerKey) return;
        setSubmittedTicket('SIM-CORR-' + saved.id);
        setReason('');
        setProposedAY('');
        setProposedCircle('');
        setProposedHeadCode('');
        return;
      }
      if (localCorrectionRequested) {
        if (
          !localCorrectionSelection ||
          !recipientCaseIntent ||
          recipientCaseIntent.source !== 'local-demo' ||
          !demoUser?.id ||
          !selectedAllocation ||
          selectedAllocation.allocationId !== localCorrectionSelection.allocationId ||
          selectedReceipt?.paymentTransactionId !== localCorrectionSelection.receipt.paymentTransactionId
        ) {
          throw Error('Selected recipient allocation is unavailable');
        }
        const saved = submitDisconnectedRecipientCase(demoUser.id, recipientCaseIntent, 'RECIPIENT-CORRECTION', trimmedReason, {
          proposedAY: effectiveAY,
          proposedCircle: effectiveCircle,
          proposedHeadCode: proposedHead,
        });
        const refreshed = listDisconnectedRecipientCases(demoUser.id);
        setLocalCaseSnapshot({owner:demoUser.id,rows:refreshed,status:'ready'});
        clearReceivedPaymentCaseIntent();
        setSubmittedTicket(saved.id);
        setReason('');
        setProposedAY('');
        setProposedCircle('');
        setProposedHeadCode('');
        return;
      }
      const sourceTin = rawSourceTin;
      const sourceTaxpayerName = resolvedSourceTaxpayerName;
      if (!sourceTin) {
        const msg = tr('The selected payment record has no recorded taxpayer e-TIN for attribution.', 'নির্বাচিত পরিশোধ রেকর্ডে করদাতার কোনো ই-টিআইএন নথিভুক্ত নেই।');
        setFieldErrors({ challan: msg });
        setError(msg);
        focusControl(challanRef.current);
        return;
      }
      const ticketNo = addCorrectionRequest({
        challanNo: selectedChallanNo,
        ...(selectedAllocation
          ? { targetAllocationIndex: selectedIndex, ...(selectedAllocation.allocationId ? { targetAllocationId: selectedAllocation.allocationId } : {}) }
          : {}),
        taxpayerTin: sourceTin,
        taxpayerName: sourceTaxpayerName || tr('Not recorded', 'তথ্য নেই'),
        requestedBy: `${taxpayerProfile.nameEn} (Self)`,
        requestDate: new Date().toISOString().split('T')[0],
        currentAssessmentYear: currentAY,
        proposedAssessmentYear: effectiveAY,
        currentCircle,
        proposedCircle: effectiveCircle,
        currentHeadCode,
        proposedHeadCode: proposedHead,
        reason: trimmedReason,
        workflowStage: 'MAKER_SUBMITTED',
        makerRemarks: 'Local sample request only. No official petition or Revenue Officer workflow initiated.',
      });
      setSubmittedTicket(ticketNo);
      setReason('');
      setProposedAY('');
      setProposedCircle('');
      setProposedHeadCode('');
    } catch (err) {
      setError(
        serverMode
          ? tr('Could not confirm the request. Your entries are preserved; retry to safely recover the same request.', 'আবেদন নিশ্চিত করা যায়নি। আপনার তথ্য রাখা হয়েছে; একই আবেদন পুনরুদ্ধার করতে আবার চেষ্টা করুন।')
          : localCorrectionRequested && err instanceof Error && err.message === 'Local correction details exceed the repository limit'
            ? tr('Shorten the reason or proposed circle, then retry the local save.', 'কারণ বা প্রস্তাবিত সার্কেলের লেখা সংক্ষিপ্ত করে আবার স্থানীয়ভাবে সংরক্ষণ করুন।')
            : tr('Unable to save this local draft. Check your session and payment, then try again.', 'খসড়া সংরক্ষণ করা যায়নি। সেশন ও পরিশোধ যাচাই করে আবার চেষ্টা করুন।'),
      );
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  const missingRouteReference = Boolean((preferredReference || routeReference) && !selectedReceipt && !selectedHistorical);
  const formAvailable =
    !(serverMode && receiptPhase === 'loading' && !selectedHistorical) &&
    !(serverMode && receiptPhase === 'error' && !selectedHistorical && !visibleHistorical.length) &&
    Boolean(visibleReceipts.length || visibleHistorical.length) &&
    !missingRouteReference &&
    !invalidContextualAllocation;
  const proposalsDisabled = busy || pendingAllocation || !formAvailable;
  const reasonCharCount = Array.from(reason).length;
  const submitDisabled = busy || !formAvailable || pendingAllocation;
  const submitButton = (
    <UiButton type="submit" form={formId} variant="primary" disabled={submitDisabled} className="gap-2">
      <Send size={16} aria-hidden="true" />
      <span>
        {busy
          ? tr('Submitting…', 'জমা হচ্ছে…')
          : serverMode
            ? tr('Submit correction request', 'সংশোধনের আবেদন জমা দিন')
            : tr('Save request locally', 'স্থানীয়ভাবে খসড়া সংরক্ষণ করুন')}
      </span>
    </UiButton>
  );
  const saveAction = (
    <div className="receipt-view__actions receipt-view__actions--unified">
      {embedded && onCancel && (
        <UiButton type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {tr('Cancel', 'বাতিল করুন')}
        </UiButton>
      )}
      {submitButton}
    </div>
  );
  const filteredCases = searchFilteredCases.filter(
    (item) => statusFilter === 'all' || caseLifecycleStatus(item) === statusFilter,
  );
  const pagedCases = paginateRows(filteredCases, page, perPage);
  const activeFilterCount = countActiveTableFilters([activeYear, statusFilter]);
  const paymentStatuses = canonicalPaymentStatusOptions(language);
  const exportCorrectionsCsv = () => {
    if (!filteredCases.length) return;
    downloadTableCsv(
      `Sohojkor_issues_corrections_${activeYear}.csv`,
      [
        tr('Ticket', 'টিকিট'),
        tr('Date', 'তারিখ'),
        tr('Payment reference', 'পেমেন্ট রেফারেন্স'),
        tr('Current AY', 'বর্তমান করবর্ষ'),
        tr('Proposed AY', 'প্রস্তাবিত করবর্ষ'),
        tr('Status', 'অবস্থা'),
        tr('Reason', 'কারণ'),
      ],
      filteredCases.map((item) => [
        item.ticketNo,
        item.requestDate,
        item.challanNo,
        item.currentAssessmentYear,
        item.proposedAssessmentYear,
        canonicalPaymentStatusLabel(caseLifecycleStatus(item), language),
        item.reason,
      ]),
    );
  };
  const registerReady = !serverMode || (!historyLoading && !historyError && historyOwner === ownerKey);

  return (
    <TaxpayerPageShell className={embedded || historyOnly ? 'w-full min-w-0 space-y-4' : 'max-w-4xl mx-auto space-y-6 pb-12'}>
      {!embedded && !historyOnly && (
        <TaxpayerPageHeading
          title={tr('Tax payment challan correction requests', 'কর পরিশোধের চালান সংশোধনের আবেদন')}
          description={tr('Request a change to the assessment year, tax circle or payment head.', 'করবর্ষ, সার্কেল বা কর খাত সংশোধনের আবেদন করুন।')}
        />
      )}
      {!embedded && activityTabs && <TaxpayerActivityTabs />}
      {!historyOnly && (
        <CorrectionRequestForm
          formId={formId}
          language={language}
          embedded={embedded}
          serverMode={serverMode}
          busy={busy}
          submittedTicket={submittedTicket}
          error={error}
          fieldErrors={fieldErrors}
          setFieldErrors={setFieldErrors}
          setError={setError}
          localCorrectionRequested={localCorrectionRequested}
          localCorrectionUnavailable={!localCorrectionSelection}
          receiptPhase={receiptPhase}
          selectedHistorical={selectedHistorical}
          visibleHistorical={visibleHistorical}
          visibleReceipts={visibleReceipts}
          missingRouteReference={missingRouteReference}
          invalidContextualAllocation={invalidContextualAllocation}
          onRetryReceipts={() => setReceiptRetry((n) => n + 1)}
          onCancel={onCancel}
          onViewRequests={onViewRequests}
          onSubmit={handleSubmit}
          challanRef={challanRef}
          allocationRef={allocationRef}
          proposedYearRef={proposedYearRef}
          reasonRef={reasonRef}
          isReferenceLocked={isReferenceLocked}
          isAllocationLocked={isAllocationLocked}
          totalReferenceCount={totalReferenceCount}
          referenceSearch={referenceSearch}
          onReferenceSearchChange={setReferenceSearch}
          selectedChallanNo={selectedChallanNo}
          onSelectChallanNo={(value) => {
            setChallanNo(value);
            setProposedCircle('');
            setProposedAY('');
            setAllocationIndex('');
            setProposedHeadCode('');
            setFieldErrors({});
            setError('');
          }}
          filteredHistorical={filteredHistorical}
          filteredReceipts={filteredReceipts}
          displayedTin={displayedTin}
          unavailablePlaceholder={unavailablePlaceholder}
          requiresAllocation={requiresAllocation}
          allocationIndex={allocationIndex}
          onAllocationIndexChange={(value) => {
            setAllocationIndex(value);
            setProposedAY('');
            setProposedCircle('');
            setProposedHeadCode('');
            setFieldErrors((prev) => ({ ...prev, allocation: undefined, proposals: undefined }));
            setError('');
          }}
          indexedAllocations={indexedAllocations}
          allocations={allocations}
          currentAY={currentAY}
          proposedAY={proposedAY}
          onProposedAYChange={setProposedAY}
          currentCircle={currentCircle}
          proposedCircle={proposedCircle}
          onProposedCircleChange={setProposedCircle}
          currentHeadCode={currentHeadCode}
          currentHeadName={currentHeadName}
          proposedHeadCode={proposedHeadCode}
          onProposedHeadCodeChange={setProposedHeadCode}
          proposalsDisabled={proposalsDisabled}
          reason={reason}
          onReasonChange={setReason}
          reasonCharCount={reasonCharCount}
          reasonMaxLength={reasonMaxLength}
          saveAction={saveAction}
        />
      )}
      {embedded&&footerTarget&&formAvailable&&!historyOnly&&createPortal(saveAction,footerTarget)}

      {!embedded&&<section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white"
        data-testid="preview-correction-register" aria-label={tr('Issues & corrections', 'সমস্যা ও সংশোধন')}>
        <TaxPayOfficeRegisterToolbar
          language={language}
          title={tr('Issues & corrections', 'সমস্যা ও সংশোধন')}
          description={tr('Select a record to view details', 'বিস্তারিত দেখতে একটি রেকর্ড নির্বাচন করুন')}
          count={filteredCases.length}
          total={registerReady ? displayedCorrections.length : undefined}
          countLabel={tr('Requests', 'অনুরোধ')}
          searchValue={caseSearch}
          searchLabel={tr('Search issues and corrections', 'সমস্যা ও সংশোধন খুঁজুন')}
          searchPlaceholder={tr('Search reference, reason or status', 'রেফারেন্স, কারণ বা অবস্থা খুঁজুন')}
          onSearchChange={(val) => { setCaseSearch(val); setPage(1); }}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((open) => !open)}
          filterLabel={tr('Filter', 'ফিল্টার')}
          activeFilterCount={activeFilterCount}
          onDownload={exportCorrectionsCsv}
          downloadLabel={tr('Download CSV', 'CSV ডাউনলোড')}
          downloadDisabled={!registerReady || filteredCases.length === 0}
        />
        <TaxPayOfficeRegisterFilters open={filtersOpen} className="taxpayer-transaction-filters taxpay-record-page-filters">
          <TaxPayAssessmentYearFilter
            language={language}
            value={activeYear}
            options={yearOptions}
            onChange={handleYearChange}
          />
          <label className="taxpayer-transaction-filter">
            <span>{tr('Status', 'অবস্থা')}</span>
            <UiSelect
              className="text-sm"
              value={statusFilter}
              aria-label={tr('Filter by status', 'অবস্থা অনুযায়ী ফিল্টার')}
              onChange={(event) => {
                setStatusFilter(event.target.value as CanonicalPaymentStatus | 'all');
                setPage(1);
              }}
            >
              <option value="all">{tr('All statuses', 'সব অবস্থা')}</option>
              {paymentStatuses.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </UiSelect>
          </label>
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
          onClear={() => {
            setCaseSearch('');
            handleYearChange('all');
            setStatusFilter('all');
            setPage(1);
          }}
          filters={[
            ...(caseSearch.trim() ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + caseSearch.trim(), onRemove: () => { setCaseSearch(''); setPage(1); } }] : []),
            ...(activeYear !== 'all' ? [{ key: 'year', label: tr('Assessment year: ', 'করবর্ষ: ') + activeYear, onRemove: () => handleYearChange('all') }] : []),
            ...(statusFilter !== 'all' ? [{ key: 'status', label: canonicalPaymentStatusLabel(statusFilter, language), onRemove: () => { setStatusFilter('all'); setPage(1); } }] : []),
          ]}
        />
        {(historyLoading||localHistoryLoading||serverMode&&historyOwner!==recordOwner) ? (
          <TaxPayTableState>{tr('Loading correction requests…', 'আবেদন লোড হচ্ছে…')}</TaxPayTableState>
        ) : historyError || localHistoryError ? (
          <TaxPayTableState
            tone="error"
            title={tr('Correction history unavailable.', 'আবেদনের ইতিহাস পাওয়া যাচ্ছে না।')}
            action={<UiButton type="button" variant="outline" onClick={() => setHistoryRetry((n) => n + 1)}>{tr('Retry', 'আবার চেষ্টা করুন')}</UiButton>}
          />
        ) : filteredCases.length === 0 ? (
          <TaxPayTableState>
            {displayedCorrections.length
              ? tr('No requests match your filters.', 'নির্বাচিত ফিল্টারে কোনো অনুরোধ পাওয়া যায়নি।')
              : tr('No correction requests saved yet.', 'এখনো কোনো সংশোধনের অনুরোধ সংরক্ষিত হয়নি।')}
          </TaxPayTableState>
        ) : (
          <TaxPayTransactionGrid
            language={language}
            rows={pagedCases.rows}
            getRowKey={(c) => c.id}
            ariaLabel={tr('Issues & corrections', 'সমস্যা ও সংশোধন')}
            testId="preview-correction-table"
            mobileTestId="preview-correction-cards"
            onViewRow={c=>setViewedCase({owner:recordOwner,id:c.id})}
            cells={{
              head: (c) => <CorrectionHeadCell correction={c} receipt={caseReceipt(c)} language={language} />,
              date: (c) => <CorrectionDateCell correction={c} language={language} />,
              by: (c) => <CorrectionPartyByCell receipt={caseReceipt(c)} language={language} />,
              for: (c) => <CorrectionPartyForCell correction={c} receipt={caseReceipt(c)} language={language} />,
              status: (c) => <PaymentStatusBadge status={caseLifecycleStatus(c)} language={language} />,
              amount: (c) => <CorrectionAmountCell correction={c} receipt={caseReceipt(c)} language={language} />,
            }}
          />
        )}
        <TaxPayTablePagination
          language={language}
          page={registerReady ? pagedCases.page : 1}
          perPage={perPage}
          total={registerReady ? filteredCases.length : 0}
          onPageChange={setPage}
          alwaysShow
          pageSizes={[10, 20, 50]}
          onPerPageChange={(size) => { setPerPage(size); setPage(1); }}
          labels={
            language === 'bn'
              ? { previous: 'আগের', next: 'পরের', showing: 'দেখানো হচ্ছে', of: 'মোট', records: 'অনুরোধ', page: 'পৃষ্ঠা' }
              : { previous: 'Previous', next: 'Next', showing: 'Showing', of: 'of', records: 'requests', page: 'Page' }
          }
        />
        {viewed && (() => {
          const viewedReceipt = caseReceipt(viewed);
          const viewedStatus = caseLifecycleStatus(viewed);
          const isReport = isReportCaseKind(viewed.caseKind);
          return (
            <CorrectionRequestDetailsModal
              open={true}
              onClose={() => setViewedCase(null)}
              language={language}
              isReport={isReport}
              submittedAt={viewed.requestDate}
              status={viewedStatus}
              paymentHeadLabel={resolveCorrectionHeadLabel(viewed, language, viewedReceipt)}
              amountLabel={resolveCorrectionAmountLabel(viewed, viewedReceipt, language)}
              paymentReference={viewed.challanNo}
              caseReference={viewed.ticketNo}
              diffs={
                isReport
                  ? []
                  : buildCorrectionFieldDiffs(
                      {
                        currentAY: viewed.currentAssessmentYear,
                        proposedAY: viewed.proposedAssessmentYear,
                        currentCircle: viewed.currentCircle,
                        proposedCircle: viewed.proposedCircle,
                        currentHeadCode: viewed.currentHeadCode,
                        proposedHeadCode: viewed.proposedHeadCode,
                      },
                      language,
                    )
              }
              reason={viewed.reason}
              decisionAt={viewed.reviewUpdatedAt ?? (isPendingCanonicalStatus(viewedStatus) ? null : viewed.lastUpdated)}
              reviewRemarks={viewed.approverRemarks ?? null}
              isDecided={!isPendingCanonicalStatus(viewedStatus)}
              historyEntries={buildPaymentStatusHistory(
                {
                  paymentRecordedAt: viewedReceipt?.completedAt ?? viewedReceipt?.createdAt ?? null,
                  paymentReference: viewed.challanNo,
                  cases: [
                    {
                      id: viewed.id,
                      caseKind: viewed.caseKind,
                      officeSyncState: viewed.officeSyncState,
                      reviewState: viewed.reviewState,
                      createdAt: viewed.requestDate,
                      reviewUpdatedAt: viewed.reviewUpdatedAt ?? null,
                      reviewReason: viewed.approverRemarks ?? null,
                      localOnly: viewed.localOnly,
                    },
                  ],
                },
                language,
              )}
              extraContent={
                <>
                  {viewed.appliedCorrection && (
                    <ApprovedCorrectionProjectionCard language={language} appliedCorrection={viewed.appliedCorrection} />
                  )}
                  {(viewed.requestedOutcome || viewed.evidenceNote || viewed.initiatedBy === 'OFFICE') && (
                    <section className="space-y-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/60 px-4 py-3 text-sm">
                      {viewed.initiatedBy === 'OFFICE' && (
                        <p className="font-semibold text-[#172033]">{tr('Initiated by Office', 'অফিস থেকে শুরু হয়েছে')}</p>
                      )}
                      {viewed.requestedOutcome && (
                        <p className="text-[#334155] break-words">
                          <span className="font-normal text-[#64748b]">{tr('Requested outcome', 'প্রত্যাশিত ফলাফল')}: </span>
                          {viewed.requestedOutcome}
                        </p>
                      )}
                      {viewed.evidenceNote && (
                        <p className="text-[#334155] break-words">
                          <span className="font-normal text-[#64748b]">{tr('Evidence note', 'প্রমাণের বিবরণ')}: </span>
                          {viewed.evidenceNote}
                        </p>
                      )}
                    </section>
                  )}
                </>
              }
            />
          );
        })()}
      </section>}
    </TaxpayerPageShell>
  );
};
