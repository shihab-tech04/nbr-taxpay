import React from 'react';
import { DEMO_USERS } from '../../../data/demoUsers';
import type { Language } from '../../../types/tax';
import { ReceiptView } from '../../common/ReceiptView';
import { TaxPayModal } from '../../ui/TaxPayModal';
import { PaymentStatusBadge } from '../../ui/PaymentStatusBadge';
import { StatusHistoryTimeline } from '../../ui/StatusHistoryTimeline';
import type {
  CanonicalPaymentStatus,
  PaymentStatusHistoryEntry,
} from '../../../services/paymentStatusLifecycle';
import { EventBasedTaxLedger, PaymentLifecycleDetails, type TaxAccountEvent } from '../EventBasedTaxLedger';
import { TaxpayerTabBar } from '../../layout/TaxpayerPageStructure';
import { UiButton } from '../../ui/Controls';
import {
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  formatStoryAmount,
  type StoryRecordItem,
} from './storyFixture';

export interface User1LedgerSectionProps {
  language: Language;
  showIllustrativeRecords: boolean;
  visibleLedgerTotals: { liability: number; applied: number; outstanding: number };
  sqlLoading: boolean;
  sqlLoadError: boolean;
  onRetryPayments: () => void;
  scenarioSession: string | null | undefined;
  simulationLedgerOpen: boolean;
  onSelectRecordedLedger: () => void;
  onSelectSimulationLedger: (sessionId: string) => void;
  simulationEvents: TaxAccountEvent[];
  simulationLedgerYear: string;
  onSimulationLedgerYearChange: (year: string) => void;
  ledgerEvents: TaxAccountEvent[];
  ledgerYear: string;
  onRecordedYearChange: (year: string) => void;
  onOpenPaymentReference: (reference: string) => void;
}

export const User1LedgerSection: React.FC<User1LedgerSectionProps> = ({
  language,
  showIllustrativeRecords,
  visibleLedgerTotals,
  sqlLoading,
  sqlLoadError,
  onRetryPayments,
  scenarioSession,
  simulationLedgerOpen,
  onSelectRecordedLedger,
  onSelectSimulationLedger,
  simulationEvents,
  simulationLedgerYear,
  onSimulationLedgerYearChange,
  ledgerEvents,
  ledgerYear,
  onRecordedYearChange,
  onOpenPaymentReference,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);

  const summaryCard = (title: string, titleBn: string, value: string, subtitle: string, subtitleBn: string) => (
    <article className={STORY_PANEL_CLASS}>
      <p className="text-sm font-normal text-taxpay-muted">{tr(title, titleBn)}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-taxpay-text">{value}</p>
      <p className="mt-1 text-sm leading-6 text-taxpay-muted">{tr(subtitle, subtitleBn)}</p>
    </article>
  );

  return (
    <>
      {showIllustrativeRecords && (
        <section className="grid gap-3 sm:grid-cols-3" aria-label={tr('Assessment-year summary', 'করবর্ষের সারসংক্ষেপ')}>
          {summaryCard('Tax liability', 'করদায়', formatStoryAmount(visibleLedgerTotals.liability, bn), 'Opening liabilities', 'প্রাথমিক দায়')}
          {summaryCard('Applied credits', 'প্রয়োগকৃত ক্রেডিট', formatStoryAmount(visibleLedgerTotals.applied, bn), 'Posted source, advance and direct entries', 'উৎসে কর, অগ্রিম কর ও সরাসরি এন্ট্রি')}
          {summaryCard('Remaining balance', 'অবশিষ্ট দায়', formatStoryAmount(visibleLedgerTotals.outstanding, bn), 'Scenario journal, not an official NBR balance', 'সরকারি এনবিআর ব্যালেন্স নয়')}
        </section>
      )}
      {sqlLoading && (
        <p role="status" className="text-sm text-taxpay-muted">
          {tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}
        </p>
      )}
      {sqlLoadError && (
        <div role="alert" className="text-sm text-taxpay-error">
          {tr('Recorded payments could not be verified.', 'সংরক্ষিত পেমেন্ট যাচাই করা যায়নি।')}{' '}
          <UiButton type="button" variant="outline" className="text-sm" onClick={onRetryPayments}>
            {tr('Retry', 'আবার চেষ্টা করুন')}
          </UiButton>
        </div>
      )}
      {scenarioSession && (
        <TaxpayerTabBar
          ariaLabel={tr('Ledger data source', 'লেজারের তথ্যের উৎস')}
          items={[
            {
              id: 'recorded',
              label: tr('Recorded account ledger', 'অ্যাকাউন্টের নথিভুক্ত লেজার'),
              active: !simulationLedgerOpen,
              onSelect: onSelectRecordedLedger,
            },
            {
              id: 'simulation',
              label: tr('Simulation only', 'শুধু সিমুলেশন'),
              active: simulationLedgerOpen,
              onSelect: () => onSelectSimulationLedger(scenarioSession),
            },
          ]}
        />
      )}
      {simulationLedgerOpen ? (
        <EventBasedTaxLedger
          key="user1-simulation-ledger"
          events={simulationEvents}
          language={language}
          year={simulationLedgerYear}
          onYearChange={onSimulationLedgerYearChange}
          financialPresentation
          simulationPresentation
        />
      ) : (
        <EventBasedTaxLedger
          key="recorded-ledger"
          events={ledgerEvents}
          language={language}
          year={ledgerYear}
          showRecordedScenarioBalance={showIllustrativeRecords}
          financialPresentation={!showIllustrativeRecords}
          onYearChange={onRecordedYearChange}
          onOpenPayment={onOpenPaymentReference}
        />
      )}
    </>
  );
};

export interface User1TransactionDetailModalProps {
  language: Language;
  selected: StoryRecordItem;
  currentStatus?: CanonicalPaymentStatus;
  statusHistory?: readonly PaymentStatusHistoryEntry[];
  onClose: () => void;
  canApplyCorrection: (item: StoryRecordItem) => boolean;
  onApplyForCorrection: (item: StoryRecordItem) => void;
  onPayAgain: (item: StoryRecordItem) => void;
  beneficiaryCount: number;
  renderBeneficiaries: (item: StoryRecordItem) => React.ReactNode;
  beneficiaryProfileLinks?: ReadonlyArray<{ name: string; tin: string }>;
  onOpenBeneficiaryProfile?: (tin: string) => void;
}

export const User1TransactionDetailModal: React.FC<User1TransactionDetailModalProps> = ({
  language,
  selected,
  currentStatus = 'RECORDED',
  statusHistory = [],
  onClose,
  canApplyCorrection,
  onApplyForCorrection,
  onPayAgain,
  beneficiaryCount,
  renderBeneficiaries,
  beneficiaryProfileLinks = [],
  onOpenBeneficiaryProfile,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  return (
    <TaxPayModal
      title={selected.title}
      onClose={onClose}
      closeIconLabel={tr('Close transaction details', 'লেনদেনের বিস্তারিত বন্ধ করুন')}
      className="taxpayer-transaction-detail"
      hideFooter={!selected.sql && !canApplyCorrection(selected)}
      footer={
        !selected.sql && canApplyCorrection(selected) ? (
          <UiButton
            type="button"
            variant="outline"
            className="text-sm"
            data-testid="historical-detail-apply-correction"
            onClick={() => onApplyForCorrection(selected)}
          >
            {tr('Apply for correction', 'সংশোধনের আবেদন')}
          </UiButton>
        ) : (
          <></>
        )
      }
    >
      {selected.sql ? (
        selected.sql.receipts.length ? (
          <section className="space-y-4">
            {selected.sql.receipts.map((receipt, index) => (
              <ReceiptView
                receipt={receipt}
                key={receipt.paymentTransactionId}
                embedded
                accountRecordView
                suppressFooterActions={index > 0}
                payAgainTestId="recorded-pay-again-detail"
                transactionActions={index === 0}
                onPayAgain={index === 0 && selected.sql?.reuse ? () => onPayAgain(selected) : undefined}
                onApplyForCorrection={index === 0 ? () => onApplyForCorrection(selected) : undefined}
              />
            ))}
            {onOpenBeneficiaryProfile && beneficiaryProfileLinks.length > 0 && (
              <nav
                className="no-print flex flex-wrap items-center gap-2 pt-1"
                aria-label={tr('Saved beneficiary profiles', 'সংরক্ষিত উপকারভোগী প্রোফাইল')}
                data-testid="certificate-beneficiary-profile-links"
              >
                {beneficiaryProfileLinks.map((person) => (
                  <UiButton
                    key={person.tin}
                    type="button"
                    variant="outline"
                    className="min-h-11 text-sm"
                    aria-label={tr('Open beneficiary profile for ', 'উপকারভোগীর প্রোফাইল খুলুন: ') + person.name}
                    onClick={() => onOpenBeneficiaryProfile(person.tin)}
                  >
                    {tr('Beneficiary profile: ', 'উপকারভোগীর প্রোফাইল: ')}
                    {person.name}
                  </UiButton>
                ))}
              </nav>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-taxpay-border bg-taxpay-surface-subtle px-4 py-2.5">
              <span className="text-sm font-normal text-taxpay-muted">
                {tr('Current payment status', 'বর্তমান পেমেন্টের অবস্থা')}
              </span>
              <PaymentStatusBadge status={currentStatus} language={language} testId="transaction-detail-status-badge" />
            </div>
            <p role="status">
              {tr('Original allocations unavailable; payment cannot be repeated.', 'আগের বরাদ্দের তথ্য নেই; পেমেন্ট পুনরায় করা যাবে না।')}
            </p>
            {statusHistory.length > 0 && (
              <StatusHistoryTimeline entries={statusHistory} language={language} testId="transaction-detail-status-history" />
            )}
            {beneficiaryCount > 0 && (
              <section aria-label={tr('Facilitated for', 'যার জন্য পরিশোধ')}>{renderBeneficiaries(selected)}</section>
            )}
          </section>
        )
      ) : (
        <div className="space-y-4">
          <PaymentLifecycleDetails
            language={language}
            record={{
              reference: selected.ref,
              taxEventId: selected.id,
              challanNo: selected.challan,
              payerName: selected.kind === 'income' ? DEMO_USERS.user1.nameEn : undefined,
              payerTin: selected.kind === 'income' ? DEMO_USERS.user1.tin : undefined,
              taxpayerName: DEMO_USERS.user1.nameEn,
              taxpayerTin: DEMO_USERS.user1.tin,
              assessmentYear: selected.year,
              paymentType: tr(...STORY_KIND_LABELS[selected.kind]),
              taxCircle: DEMO_USERS.user1.taxCircle,
              channel: selected.channel,
              amountMinor: selected.amount * 100,
              createdAt: `${selected.date}T00:00:00Z`,
              status: currentStatus,
              financialReceiptStatus: tr('Not verified', 'যাচাই হয়নি'),
              taxCreditStatus: tr('Not verified', 'যাচাই হয়নি'),
              source: selected.channel,
              events: [
                {
                  id: selected.id,
                  title: selected.title,
                  occurredAt: `${selected.date}T00:00:00Z`,
                  source: selected.channel,
                  note: selected.detail,
                },
              ],
            }}
          />
          {statusHistory.length > 0 && (
            <StatusHistoryTimeline entries={statusHistory} language={language} testId="transaction-detail-status-history" />
          )}
        </div>
      )}
      {!selected.sql && beneficiaryCount > 0 && (
        <section aria-label={tr('Facilitated for', 'যার জন্য পরিশোধ')}>{renderBeneficiaries(selected)}</section>
      )}
    </TaxPayModal>
  );
};
