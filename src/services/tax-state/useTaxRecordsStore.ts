import { useRef, useState } from 'react';
import type {
  AuditLog,
  CaseRecord,
  ChallanReceipt,
  CorrectionRequest,
  GatewayHealth,
  IncidentReport,
  TaxLedgerEntry,
  UserRole,
} from '../../types/tax';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_CASES,
  INITIAL_CORRECTIONS,
  INITIAL_GATEWAY_HEALTH,
  INITIAL_INCIDENTS,
  INITIAL_RECEIPTS,
} from '../../data/mockData';
import {
  applyCorrectionWorkflowTransition,
  buildAuditLogEntry,
  buildCorrectionRequestEntry,
  buildIncidentReportEntry,
  findMatchingReceipt,
} from './helpers';

export function useTaxRecordsStore(userRole: UserRole) {
  const [receipts, setReceipts] = useState<ChallanReceipt[]>(INITIAL_RECEIPTS);
  const receiptIds = useRef(
    new Set(INITIAL_RECEIPTS.map((receipt) => receipt.paymentTransactionId || receipt.challanNo)),
  );
  // A public fictional journal is not a taxpayer's account-bound ledger.
  // Keep the typed state empty until an authorized verified source exists.
  const [ledgerEntries] = useState<TaxLedgerEntry[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRequest[]>(INITIAL_CORRECTIONS);
  const [cases] = useState<CaseRecord[]>(INITIAL_CASES);
  const [incidents, setIncidents] = useState<IncidentReport[]>(INITIAL_INCIDENTS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [gatewayHealth] = useState<GatewayHealth[]>(INITIAL_GATEWAY_HEALTH);

  const logAuditAction = (action: string, targetId: string, details: string) => {
    const newLog = buildAuditLogEntry(userRole, action, targetId, details);
    setAuditLogs((prev) => [newLog, ...prev]);
  };

  const addPaymentReceipt = (receipt: ChallanReceipt) => {
    const key = receipt.paymentTransactionId || receipt.challanNo;
    if (receiptIds.current.has(key)) return;
    receiptIds.current.add(key);
    setReceipts((prev) => [receipt, ...prev]);
    // A newly generated demonstration receipt cannot establish a tax credit.
    // A separate authoritative reconciliation and entitlement event must control ledger posting.
    logAuditAction(
      'PAYMENT_RECORD_SAVED',
      receipt.challanNo,
      `Payment record for ${receipt.payerName}, amount: ৳ ${receipt.totalAmount}; settlement not verified`,
    );
  };

  const addCorrectionRequest = (
    corrData: Omit<CorrectionRequest, 'id' | 'ticketNo' | 'lastUpdated'>,
  ): string => {
    if (
      !receipts.some(
        (receipt) =>
          receipt.isSimulatedDemo &&
          receipt.challanNo === corrData.challanNo &&
          receipt.payerTin === corrData.taxpayerTin,
      )
    ) {
      throw new Error('This sample payment does not belong to the selected preview.');
    }
    const newCorr = buildCorrectionRequestEntry(corrData);
    setCorrections((prev) => [newCorr, ...prev]);
    logAuditAction(
      'CORRECTION_INITIATED',
      newCorr.ticketNo,
      `Correction request initiated for Challan ${corrData.challanNo}`,
    );
    return newCorr.ticketNo;
  };

  const advanceCorrectionWorkflow = (
    id: string,
    stage: CorrectionRequest['workflowStage'],
    remarks: string,
  ) => {
    setCorrections((prev) =>
      prev.map((c) => (c.id === id ? applyCorrectionWorkflowTransition(c, stage, remarks) : c)),
    );
    logAuditAction(
      'CORRECTION_STAGE_TRANSITION',
      id,
      `Correction workflow transitioned to ${stage}. Remarks: ${remarks}`,
    );
  };

  const addIncidentReport = (
    incData: Omit<IncidentReport, 'id' | 'incidentNumber' | 'reportDate' | 'status'>,
  ): string => {
    const newInc = buildIncidentReportEntry(incData);
    setIncidents((prev) => [newInc, ...prev]);
    logAuditAction(
      'INCIDENT_SUBMITTED',
      newInc.incidentNumber,
      `Incident reported by ${incData.reporterName} for Ref: ${incData.transactionReference}`,
    );
    return newInc.incidentNumber;
  };

  const lookupReceipt = (query: string, mobile = ''): ChallanReceipt | undefined =>
    findMatchingReceipt(receipts, query, mobile);

  return {
    receipts,
    ledgerEntries,
    corrections,
    cases,
    incidents,
    auditLogs,
    gatewayHealth,
    logAuditAction,
    addPaymentReceipt,
    addCorrectionRequest,
    advanceCorrectionWorkflow,
    addIncidentReport,
    lookupReceipt,
  };
}
