import { TaxPayTransactionGrid, TransactionSummaryCell, TransactionPartyCell } from '../ui/TaxPayTransactionGrid';
import { tableStatusBadgeClass } from '../../services/tableStatusGroup';
import { formatCurrency } from '../../services/numberFormat';
import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TaxPayModal, TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import { UiButton } from '../ui/Controls';
import { Send } from 'lucide-react';
import { TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { TaxPayActiveFilterChips, TaxPayOfficeRegisterFooter, TaxPayOfficeRegisterToolbar, TaxPayTableState } from '../ui/TaxPayDataTable';
import { formatUiDateTime } from '../../utils/timeFormat';
import { filterOwnedLocalCorrections, resolveCorrectionSourceAttribution } from '../../utils/correctionAttribution';
import type { ChallanReceipt, CorrectionRequest } from '../../types/tax';
import { listPreviewCorrections, submitPreviewCorrection, previewCorrectionStatus, type AppliedPreviewCorrection, type PreviewCorrectionRecord } from '../../services/previewCorrections';
import { activePreviewSession } from '../../services/previewAccountSession';
import { getDetailedStorySessionPayments } from '../../services/story1AccountPaymentHistory';
import { makeConfirmedReceipt } from '../../services/confirmedPaymentCertificate';
import { clearReceivedPaymentCaseIntent, readReceivedPaymentCaseIntent, type ReceivedPaymentCaseIntent } from '../../services/receivedPaymentCaseIntent';
import { disconnectedRecipientMode, listDisconnectedRecipientCases, readDisconnectedRecipientCaseReceipt, readDisconnectedRecipientCorrectionSelection, submitDisconnectedRecipientCase } from '../../services/disconnectedRecipientNotices';
import {
  correctionReceiptDescription,
  formatCorrectionTin,
  headNameForCode,
  normalizeCorrectionYear,
  type FieldErrorMap,
  type HistoricalCorrectionReference,
} from './correction-requests/helpers';
import { CorrectionRequestForm } from './correction-requests/CorrectionRequestForm';

export const CorrectionRequests: React.FC<{
  activityTabs?: boolean;
  recordedReceipts?: readonly ChallanReceipt[];
  historicalRecords?: readonly HistoricalCorrectionReference[];
  preferredReference?: string;
  preferredAllocationId?: string;
  embedded?: boolean;
  historyOnly?: boolean;
  assessmentYear?: string;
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
  useEffect(() => {
    let active = true;
    setReceiptState({ key: ownerKey, phase: serverMode ? 'loading' : 'ready', rows: [] });
    if (!serverMode || historyOnly) {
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
  }, [ownerKey, serverMode, receiptRetry, historyOnly]);

  const receiptPhase = receiptState.key === ownerKey ? receiptState.phase : 'loading';
  const regularReceipts = serverMode
    ? receiptState.key === ownerKey
      ? receiptState.rows
      : []
    : previewAccount
      ? []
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
    window.addEventListener('focus', load);
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refreshVisible);
    const timer = window.setInterval(refreshVisible, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('taxpay:preview-corrections-changed', load);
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
  type VisibleCorrection=CorrectionRequest&{simulationRecorded?:boolean;officeSyncState?:PreviewCorrectionRecord['officeSyncState'];reviewState?:PreviewCorrectionRecord['reviewState'];initiatedBy?:PreviewCorrectionRecord['initiatedBy'];requestedOutcome?:string|null;evidenceNote?:string|null;appliedCorrection?:AppliedPreviewCorrection|null};
  const visibleCorrections:VisibleCorrection[]=serverMode
    ?(historyOwner===ownerKey?serverRecords:[]).map(row=>({
      id: row.id,
      ticketNo: 'SIM-CORR-' + row.id,
      challanNo: row.originalReference,
      taxpayerTin: taxpayerProfile.tin,
      taxpayerName: taxpayerProfile.nameEn,
      requestedBy: taxpayerProfile.nameEn,
      requestDate: row.createdAt,
      lastUpdated: row.createdAt,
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
      approverRemarks: row.reviewReason ?? undefined,
      initiatedBy: row.initiatedBy,
      requestedOutcome: row.requestedOutcome,
      evidenceNote: row.evidenceNote,
      appliedCorrection: row.appliedCorrection ?? null,
      ...(row.allocationIndex !== null ? { targetAllocationIndex: row.allocationIndex } : {}),
      ...(row.allocationId ? { targetAllocationId: row.allocationId } : {}),
    }))
    :localCorrections;

  const localRecipientCorrections: VisibleCorrection[] = (recordOwner === demoUser?.id ? localCaseRecords : [])
    .filter((row) => row.caseKind === 'CORRECTION_REVIEW')
    .map((row) => ({
      id: row.id,
      ticketNo: 'SIM-CORR-' + row.id,
      challanNo: row.originalReference,
      taxpayerTin: taxpayerProfile.tin,
      taxpayerName: taxpayerProfile.nameEn,
      requestedBy: taxpayerProfile.nameEn,
      requestDate: row.createdAt,
      lastUpdated: row.createdAt,
      currentAssessmentYear: row.currentAY,
      proposedAssessmentYear: row.proposedAY,
      currentCircle: row.currentCircle,
      proposedCircle: row.proposedCircle,
      currentHeadCode: row.currentHeadCode,
      proposedHeadCode: row.proposedHeadCode,
      reason: row.reason,
      workflowStage: 'MAKER_SUBMITTED' as const,
      makerRemarks: 'Local sample request only. No official petition or Revenue Officer workflow initiated.',
      ...(row.allocationId ? { targetAllocationId: row.allocationId } : {}),
    }));
  const displayedCorrections: VisibleCorrection[] = disconnectedMode
    ? [...visibleCorrections, ...localRecipientCorrections]
    : visibleCorrections;

  const viewed = viewedCase?.owner === recordOwner ? displayedCorrections.find((c) => c.id === viewedCase.id) : undefined;
  const caseReceipt = (c: CorrectionRequest) => {
    const local =
      disconnectedMode && demoUser?.id
        ? localCaseRecords.find(
            (row) =>
              row.caseKind === 'CORRECTION_REVIEW' &&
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
    return visibleReceipts.find((r) => r.challanNo === c.challanNo || r.paymentTransactionId === c.challanNo);
  };
  const caseStatusLabel = (c: (typeof visibleCorrections)[number]) =>
    c.simulationRecorded
      ? previewCorrectionStatus(c, language)
      : c.makerRemarks?.startsWith('Local sample request only')
        ? tr('Saved locally', 'স্থানীয়ভাবে সংরক্ষিত')
        : c.workflowStage.replaceAll('_', ' ');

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
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});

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
  const normalizedRefNeedle = referenceSearch.trim().toLocaleLowerCase();
  const filteredHistorical = visibleHistorical.filter(
    (r) =>
      !normalizedRefNeedle ||
      r.reference === selectedChallanNo ||
      [r.reference, r.title, r.year, String(r.amount)].some((v) => v.toLocaleLowerCase().includes(normalizedRefNeedle)),
  );
  const filteredReceipts = visibleReceipts.filter(
    (r) =>
      !normalizedRefNeedle ||
      r.challanNo === selectedChallanNo ||
      [
        r.challanNo,
        r.paymentTransactionId ?? '',
        correctionReceiptDescription(r, language),
        r.assessmentYear,
        String(r.totalAmount),
      ].some((v) => v.toLocaleLowerCase().includes(normalizedRefNeedle)),
  );

  const caseNeedle = caseSearch.trim().toLocaleLowerCase();
  const yearCases = displayedCorrections.filter(
    (c) => assessmentYear === 'all' || normalizeCorrectionYear(c.currentAssessmentYear) === normalizeCorrectionYear(assessmentYear),
  );
  const filteredCases = yearCases.filter(
    (c) =>
      !caseNeedle ||
      [
        c.ticketNo,
        c.challanNo,
        c.simulationRecorded ? previewCorrectionStatus(c, language) : c.workflowStage,
        c.reason,
        c.currentAssessmentYear,
        c.proposedAssessmentYear,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(caseNeedle)),
  );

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
        data-testid="preview-correction-register" aria-label={tr('Saved correction requests', 'সংরক্ষিত সংশোধনের অনুরোধ')}>
        <TaxPayOfficeRegisterToolbar
          language={language}
          title={serverMode ? tr('Correction requests', 'সংশোধনের আবেদন') : tr('Saved correction requests', 'সংরক্ষিত সংশোধনের অনুরোধ')}
          count={filteredCases.length}
          total={!serverMode || (!historyLoading && !historyError && historyOwner === ownerKey) ? yearCases.length : undefined}
          countLabel={tr('Requests', 'অনুরোধ')}
          searchValue={caseSearch}
          searchLabel={tr('Search correction requests', 'সংশোধনের অনুরোধ খুঁজুন')}
          searchPlaceholder={tr('Search reference, reason or status', 'রেফারেন্স, কারণ বা অবস্থা খুঁজুন')}
          onSearchChange={setCaseSearch}
          actions={
            serverMode ? (
              <UiButton variant="outline" type="button" disabled={historyLoading} onClick={() => setHistoryRetry((n) => n + 1)}>
                {tr('Refresh', 'রিফ্রেশ')}
              </UiButton>
            ) : undefined
          }
        />
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={tr('Clear search', 'অনুসন্ধান মুছুন')}
          onClear={() => setCaseSearch('')}
          filters={caseSearch.trim() ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + caseSearch.trim(), onRemove: () => setCaseSearch('') }] : []}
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
            rows={filteredCases}
            getRowKey={(c) => c.id}
            ariaLabel={tr('Correction request history', 'সংশোধনের অনুরোধের ইতিহাস')}
            testId="preview-correction-table"
            mobileTestId="preview-correction-cards"
            onViewRow={c=>setViewedCase({owner:recordOwner,id:c.id})}
            cells={{
              head: (c) => (
                <TransactionSummaryCell
                  language={language}
                  values={[c.currentHeadCode || tr('Correction request', 'সংশোধনের আবেদন')]}
                  secondary={c.ticketNo}
                  reference={c.challanNo}
                />
              ),
              date: (c) => (
                <div className="space-y-1">
                  <time dateTime={c.requestDate}>{formatUiDateTime(c.requestDate, language, { fallback: tr('Not recorded', 'তথ্য নেই') })}</time>
                  <p className="text-sm text-taxpay-muted">{c.currentAssessmentYear}</p>
                </div>
              ),
              by: (c) => {
                const receipt = caseReceipt(c);
                return <TransactionPartyCell language={language} parties={receipt?.payerName ? [{ name: receipt.payerName, tin: receipt.payerTin }] : []} />;
              },
              for: (c) => {
                const receipt = caseReceipt(c);
                const allocation =
                  receipt?.allocationItems?.find((a) => c.targetAllocationId && a.allocationId === c.targetAllocationId) ??
                  (receipt?.allocationItems?.length === 1 ? receipt.allocationItems[0] : undefined);
                return (
                  <TransactionPartyCell
                    language={language}
                    parties={
                      allocation
                        ? [{ name: allocation.taxpayerName, tin: allocation.taxpayerTin }]
                        : receipt?.taxpayerName && !receipt.allocationItems?.length
                          ? [{ name: receipt.taxpayerName, tin: receipt.taxpayerTin }]
                          : []
                    }
                  />
                );
              },
              status: (c) => <span className={tableStatusBadgeClass(c.reviewState ?? c.workflowStage)}>{caseStatusLabel(c)}</span>,
              amount: (c) => {
                const receipt = caseReceipt(c);
                const allocation = receipt?.allocationItems?.find((a) => c.targetAllocationId && a.allocationId === c.targetAllocationId);
                const amount = allocation
                  ? allocation.amountMinor / 100
                  : receipt && !receipt.allocationItems?.length
                    ? receipt.totalAmount
                    : receipt?.allocationItems?.length === 1
                      ? receipt.allocationItems[0].amountMinor / 100
                      : undefined;
                return <p className="font-semibold tabular-nums">{amount === undefined ? '—' : formatCurrency(amount, language)}</p>;
              },
            }}
          />
        )}
        <TaxPayOfficeRegisterFooter
          shown={!serverMode || (!historyLoading && !historyError && historyOwner === ownerKey) ? filteredCases.length : 0}
          total={!serverMode || (!historyLoading && !historyError && historyOwner === ownerKey) ? yearCases.length : 0}
          labels={{ showing: tr('Showing', 'দেখানো হচ্ছে'), of: tr('of', 'মোট'), records: tr('requests', 'অনুরোধ') }}
        />
        {viewed && (
          <TaxPayModal title={tr('Correction request details', 'সংশোধনের অনুরোধের বিস্তারিত')} onClose={() => setViewedCase(null)} closeIconLabel={tr('Close modal', 'বন্ধ করুন')} hideFooter>
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                [tr('Case / challan', 'বিষয় / চালান'), viewed.ticketNo + ' · ' + viewed.challanNo],
                [tr('Recorded status', 'নথিভুক্ত অবস্থা'), caseStatusLabel(viewed)],
                [tr('Assessment year', 'করবর্ষ'), viewed.currentAssessmentYear + ' → ' + viewed.proposedAssessmentYear],
                [tr('Circle', 'সার্কেল'), viewed.currentCircle + ' → ' + viewed.proposedCircle],
                [tr('Payment head', 'কর খাত'), (viewed.currentHeadCode || '—') + ' → ' + (viewed.proposedHeadCode || '—')],
                [tr('Reason', 'কারণ'), viewed.reason],
                [tr('Requested outcome', 'প্রত্যাশিত ফলাফল'), viewed.requestedOutcome],
                [tr('Evidence note', 'প্রমাণের বিবরণ'), viewed.evidenceNote],
                [tr('Review note', 'পর্যালোচনার মন্তব্য'), viewed.approverRemarks],
              ]
                .filter(([, value]) => Boolean(value))
                .map(([label, value]) => (
                  <div key={label} className="min-w-0 break-words">
                    <dt className="text-sm text-taxpay-muted">{label}</dt>
                    <dd className="mt-1 text-sm">{value}</dd>
                  </div>
                ))}
            </dl>
            {viewed.appliedCorrection && (
              <section data-testid="approved-correction-projection" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <h3 className="font-semibold">{tr('Approved correction details', 'অনুমোদিত সংশোধনের বিবরণ')}</h3>
                <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                  {[
                    [tr('Assessment year', 'করবর্ষ'), viewed.appliedCorrection.assessmentYear || '—'],
                    [tr('Circle', 'সার্কেল'), viewed.appliedCorrection.circle || '—'],
                    [tr('Payment head', 'কর খাত'), viewed.appliedCorrection.headCode || '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0 break-words">
                      <dt className="text-sm text-taxpay-muted">{label}</dt>
                      <dd className="mt-1 text-sm">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {viewed.initiatedBy === 'OFFICE' && <p className="mt-3 font-semibold">{tr('Initiated by Office', 'অফিস থেকে শুরু হয়েছে')}</p>}
          </TaxPayModal>
        )}
      </section>}
    </TaxpayerPageShell>
  );
};
