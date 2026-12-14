import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {paymentStatusLabel} from '../../services/paymentStatusDisplay';
import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { TaxpayerActivityTabs, TaxpayerPageControlsRow, TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import { TaxPayModal } from '../ui/TaxPayModal';
import { useTaxState } from '../../services/taxState';
import { formatCurrency } from '../../services/numberFormat';
import { downloadDisplayedCertificateSummary } from '../../services/receiptDocumentExport';
import { getAccountStoryPayments, getDetailedStorySessionPayments, beneficiaryPaymentEntries, type BeneficiaryPaymentEntry } from '../../services/story1AccountPaymentHistory';
import { useAccountIdentity } from '../../services/accountIdentity';
import { ReceiptView } from '../common/ReceiptView';
import { canViewPaymentCertificate } from '../../services/paymentCertificateModel';
import {reuseRecordedPayment} from '../../services/paymentReuse';
import {activePreviewSession} from '../../services/previewAccountSession';
import { formatSourceHeadSection } from '../../data/v11SourceHeads';
import type { ChallanReceipt } from '../../types/tax';
import {TaxPayActiveFilterChips,TaxPayAssessmentYearFilter,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFooter,TaxPayTableState} from '../ui/TaxPayDataTable';
import {formatUiDateTime} from '../../utils/timeFormat';
import {collectAssessmentYearOptions,countActiveTableFilters,downloadTableCsv,normalizeAssessmentYearValue} from '../../utils/unifiedTableHelpers';
import {UiButton} from '../ui/Controls';

type CertificatePreview = 'ANNUAL_PAYMENT' | 'WITHHOLDING_PROOF' | 'TRAVEL_CLEARANCE';

const previewOptions: { id: CertificatePreview; en: string; bn: string }[] = [
  { id: 'ANNUAL_PAYMENT', en: 'Annual payment summary', bn: 'বার্ষিক পেমেন্টের সারসংক্ষেপ' },
  { id: 'WITHHOLDING_PROOF', en: 'Withholding deposit summary', bn: 'উৎসে কর জমার সারসংক্ষেপ' },
  { id: 'TRAVEL_CLEARANCE', en: 'Travel tax payment summary', bn: 'ভ্রমণ কর পেমেন্টের সারসংক্ষেপ' }
];

export const CertificatesView: React.FC<{ activityTabs?: boolean }> = ({ activityTabs = false }) => {
  const { language,previewAccount,startPaymentReuse,navigate } = useTaxState();
  const { user: authenticatedUser } = useAccountIdentity();
  const [selectedPreview, setSelectedPreview] = useState<CertificatePreview>('ANNUAL_PAYMENT');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [sqlPayments, setSqlPayments] = useState<BeneficiaryPaymentEntry[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<ChallanReceipt | null>(null);
  const [sqlError, setSqlError] = useState(false);
  const [sqlLoading,setSqlLoading]=useState(true);
  const [recordSearch,setRecordSearch]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [yearFilter,setYearFilter]=useState('all');
  const [receiptReturnToSummary,setReceiptReturnToSummary]=useState(false);
  const ownerUid=authenticatedUser?.id ??
    (previewAccount&&activePreviewSession()?.profileId===previewAccount.id?previewAccount.id:null);
  const selectedReuse=useMemo(()=>{
    if(!selectedReceipt||!ownerUid)return null;
    const originalId=selectedReceipt.batchId??selectedReceipt.paymentTransactionId;
    if(!originalId)return null;
    const matching=selectedReceipt.batchId
      ?sqlPayments.filter(row=>row.batchId===selectedReceipt.batchId)
      :sqlPayments.filter(row=>row.paymentId===selectedReceipt.paymentTransactionId);
    const receipts=[...new Map(matching.map(row=>[row.paymentId,row.receipt])).values()];
    if(!receipts.length)return null;
    try{
      return reuseRecordedPayment(receipts,ownerUid,null,originalId);
    }catch{return null;}
  },[selectedReceipt,ownerUid,sqlPayments]);
  const bn = language === 'bn';
  const label = (en: string, bengali: string) => bn ? bengali : en;
  const openDocument = (receipt: ChallanReceipt, fromSummary = false) => {
    setReceiptReturnToSummary(fromSummary);
    setSelectedReceipt(receipt);
  };
  const documentLabel = (receipt: ChallanReceipt) => canViewPaymentCertificate(receipt)
    ? label('View payment certificate','পেমেন্ট সনদ দেখুন')
    : label('View payment details','পেমেন্টের বিবরণ দেখুন');

  useEffect(() => {
    let active = true;
    setSqlLoading(true);
    setSqlPayments([]);
    setSelectedReceipt(null);
    setSummaryOpen(false);
    const refresh = async () => {
      try {
        const payments=authenticatedUser
          ?await getAccountStoryPayments(authenticatedUser.id)
          :await getDetailedStorySessionPayments();
        if (active) {
          setSqlPayments(beneficiaryPaymentEntries(payments));
          setSqlError(false);
          setSqlLoading(false);
        }
      } catch {
        if (active) {setSqlError(true);setSqlLoading(false);setSqlPayments([]);}
      }
    };
    void refresh();
    const onRefresh = () => { void refresh(); };
    window.addEventListener('taxpay:story-payments-recovered', onRefresh);
    window.addEventListener('taxpay:received-notices-changed', onRefresh);
    window.addEventListener('taxpay:preview-corrections-changed', onRefresh);
    window.addEventListener('taxpay:correction-notices-changed', onRefresh);
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('taxpay:story-payments-recovered', onRefresh);
      window.removeEventListener('taxpay:received-notices-changed', onRefresh);
      window.removeEventListener('taxpay:preview-corrections-changed', onRefresh);
      window.removeEventListener('taxpay:correction-notices-changed', onRefresh);
    };
  }, [authenticatedUser?.id]);

  const scopedPayments = sqlPayments.filter(row => selectedPreview === 'ANNUAL_PAYMENT' ||
    (selectedPreview === 'WITHHOLDING_PROOF' && row.receipt.paymentCategory === 'SOURCE_TAX_DEPOSIT') ||
    (selectedPreview === 'TRAVEL_CLEARANCE' && row.receipt.paymentCategory === 'TRAVEL_TAX'));
  const availableYears = useMemo(
    () => collectAssessmentYearOptions(scopedPayments.map(row => row.assessmentYear)),
    [scopedPayments],
  );
  const recordNeedle=recordSearch.trim().toLocaleLowerCase();
  const matchingPayments=scopedPayments.filter(row=>{
    if (yearFilter !== 'all' && normalizeAssessmentYearValue(row.assessmentYear) !== normalizeAssessmentYearValue(yearFilter)) return false;
    return !recordNeedle || [
      row.beneficiaryName,row.taxpayerTin,row.paymentHead,row.assessmentYear,row.paymentId,row.economicCode
    ].some(value=>String(value??'').toLocaleLowerCase().includes(recordNeedle));
  });
  const exportRecordsCsv = () => {
    downloadTableCsv(
      'Sohojkor_payment_records.csv',
      [label('Payment head','পেমেন্ট খাত'),label('Assessment year','করবর্ষ'),label('Date','তারিখ'),label('Beneficiary','উপকারভোগী'),label('TIN','টিআইএন'),label('Status','অবস্থা'),label('Amount (৳)','পরিমাণ (৳)')],
      matchingPayments.map(row => [
        row.paymentHead,
        row.assessmentYear,
        formatUiDateTime(row.receipt.createdAt, language),
        row.beneficiaryName,
        row.taxpayerTin,
        paymentStatusLabel(row.receipt.treasuryStatus, language, row.receipt.isSimulatedDemo),
        formatCurrency(row.amountMinor / 100, language),
      ]),
    );
  };
  // Use integer minor units so the total equals the sum of beneficiary lines.
  const recordedMinor = scopedPayments.reduce((total,row) => total + row.amountMinor,0);
  const recordedTotal = recordedMinor / 100;
  // An unavailable, loading or empty record source is not a zero-value document.
  // Payment summaries stay separate from issuer-verified tax-credit certificates.
  const summaryReady = !sqlLoading && !sqlError && scopedPayments.length > 0;
  const totalValue = sqlLoading ? label('Loading…', 'লোড হচ্ছে…') :
    sqlError ? label('Unavailable', 'পাওয়া যাচ্ছে না') :
    summaryReady ? formatCurrency(recordedTotal, language) : '—';
  const countValue = sqlLoading ? label('Loading…', 'লোড হচ্ছে…') :
    sqlError ? label('Unavailable', 'পাওয়া যাচ্ছে না') :
    summaryReady ? new Intl.NumberFormat(bn ? 'bn-BD' : 'en-US').format(scopedPayments.length) : '—';
  const details = selectedPreview === 'ANNUAL_PAYMENT'
    ? [
      { label: label('Payment total', 'পেমেন্টের মোট'), value: totalValue },
      { label: label('Records', 'রেকর্ড'), value: countValue },
      { label: label('Treasury settlement', 'ট্রেজারি জমা'), value: label('Not verified', 'যাচাই হয়নি') },
      { label: label('Tax credit', 'কর ক্রেডিট'), value: label('Not verified', 'যাচাই হয়নি') }
    ]
    : selectedPreview === 'WITHHOLDING_PROOF'
      ? [
        { label: label('Deposit total', 'জমার মোট'), value: totalValue },
        { label: label('Records', 'রেকর্ড'), value: countValue },
        { label: label('Deductee ownership', 'করদাতার মালিকানা'), value: label('Not verified', 'যাচাই হয়নি') },
        { label: label('Tax credit', 'কর ক্রেডিট'), value: label('Not verified', 'যাচাই হয়নি') }
      ]
      : [
        { label: label('Travel payment total', 'ভ্রমণ পেমেন্টের মোট'), value: totalValue },
        { label: label('Records', 'রেকর্ড'), value: countValue },
        { label: label('Government receipt', 'সরকারি রসিদ'), value: label('Unavailable', 'উপলব্ধ নয়') },
        { label: label('Travel clearance', 'ভ্রমণ ছাড়পত্র'), value: label('Unavailable', 'উপলব্ধ নয়') }
      ];
  const selectedOption = previewOptions.find(option => option.id === selectedPreview)!;
  const selectedTitle = bn ? selectedOption.bn : selectedOption.en;

  const summaryButton = (
    <UiButton type="button" variant="primary" onClick={() => setSummaryOpen(true)} className="no-print text-sm">
      <FileText size={17} aria-hidden="true" />
      {label('View summary', 'সারসংক্ষেপ দেখুন')}
    </UiButton>
  );

  return (
    <TaxpayerPageShell data-taxpay-register-page="true" className={bn ? 'mx-auto w-full max-w-7xl space-y-4 pb-12 font-bengali' : 'mx-auto w-full max-w-7xl space-y-4 pb-12'}>
      <TaxpayerPageHeading
        id="certificate-preview-title"
        title={label('Tax credit certificates', 'কর ক্রেডিট সনদপত্র')}
        description={label('View issued tax credit certificates and your separately recorded payment documents.', 'ইস্যুকৃত কর ক্রেডিট সনদপত্র ও পৃথকভাবে সংরক্ষিত পেমেন্ট নথি দেখুন।')}
      />
      {activityTabs ? <TaxpayerActivityTabs actions={summaryButton} /> : <TaxpayerPageControlsRow actions={summaryButton} />}
      <section data-testid="issued-tax-credit-certificates" className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6" aria-labelledby="issued-tax-credit-title">
        <h2 id="issued-tax-credit-title" className="text-base font-semibold text-taxpay-text">{label('Issued tax credit certificates','ইস্যুকৃত কর ক্রেডিট সনদপত্র')}</h2>
        <p className="mt-2 text-sm text-taxpay-muted" role="status">{label('No issuer-verified tax credit certificates are available for this account. Government-issued certificates can be viewed and downloaded only after the issuing service is connected and ownership is verified. Payment summaries below are not tax credit certificates.',
          'এই অ্যাকাউন্টে ইস্যুকারী কর্তৃপক্ষের যাচাইকৃত কর ক্রেডিট সনদপত্র নেই। ইস্যুকারী সেবা সংযুক্ত ও মালিকানা যাচাই হলে সনদপত্র দেখা ও ডাউনলোড করা যাবে। নিচের পেমেন্ট সারসংক্ষেপ কর ক্রেডিট সনদপত্র নয়।')}</p>
      </section>
      <h2 className="text-base font-semibold text-taxpay-text">{label('Receipts & payment records','রসিদ ও পেমেন্ট রেকর্ড')}</h2>
      <section className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6" aria-labelledby="certificate-preview-title">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label={label('Choose a summary', 'সারসংক্ষেপ বাছুন')}>
          {previewOptions.map(option => (
            <UiButton key={option.id} type="button" variant="outline"
              aria-pressed={selectedPreview === option.id}
              onClick={() => { setSelectedPreview(option.id); setSummaryOpen(true); }}
              className={selectedPreview === option.id
                ? 'justify-start border-taxpay-primary bg-taxpay-primary-light px-3 py-2 text-left text-sm text-taxpay-dark'
                : 'justify-start px-3 py-2 text-left text-sm text-taxpay-text hover:bg-taxpay-background'}>
              {bn ? option.bn : option.en}
            </UiButton>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-taxpay-border bg-taxpay-background p-4">
          <p className="text-sm font-semibold text-taxpay-dark">{label('Selected document', 'নির্বাচিত নথি')}</p>
          <h2 className="mt-1 text-lg font-bold text-taxpay-text">{selectedTitle}</h2>
          <p className="mt-2 text-sm text-taxpay-muted">
            {label('Open the summary to view recorded transactions, download or print.',
              'রেকর্ডকৃত লেনদেন দেখতে, ডাউনলোড করতে বা প্রিন্ট করতে সারসংক্ষেপ খুলুন।')}
          </p>
        </div>
      </section>

      <section className="taxpay-office-register-frame account-certificate-record-register"
        aria-label={label('Recorded payments','সংরক্ষিত পেমেন্ট')} data-testid="account-certificate-record-register">
        <TaxPayOfficeRegisterToolbar
          language={language}
          title={label('Payment records','পেমেন্ট রেকর্ড')}
          description={label('Saved payment records are not government-issued certificates or verified tax credits.',
            'সংরক্ষিত পেমেন্ট রেকর্ড সরকারি সনদ বা যাচাইকৃত কর ক্রেডিট নয়।')}
          count={matchingPayments.length} total={scopedPayments.length}
          countLabel={label('records','রেকর্ড')}
          searchValue={recordSearch} onSearchChange={setRecordSearch}
          searchLabel={label('Find a payment record','পেমেন্ট রেকর্ড খুঁজুন')}
          searchPlaceholder={label('Reference or TIN','রেফারেন্স বা টিআইএন')}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen(open => !open)}
          filterLabel={label('Filter','ফিল্টার')}
          activeFilterCount={countActiveTableFilters([yearFilter])}
          onDownload={exportRecordsCsv}
          downloadLabel={label('Download payment records CSV','পেমেন্ট রেকর্ড CSV ডাউনলোড')}
          downloadDisabled={sqlLoading || sqlError || matchingPayments.length === 0}
        />
        <TaxPayOfficeRegisterFilters open={filtersOpen}>
          <TaxPayAssessmentYearFilter
            language={language}
            value={yearFilter}
            options={availableYears}
            onChange={setYearFilter}
          />
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={label('Clear filters','ফিল্টার মুছুন')}
          onClear={() => { setRecordSearch(''); setYearFilter('all'); }}
          filters={[
            ...(recordSearch.trim() ? [{ key: 'search', label: label('Search: ','অনুসন্ধান: ') + recordSearch.trim(), onRemove: () => setRecordSearch('') }] : []),
            ...(yearFilter !== 'all' ? [{ key: 'year', label: label('Assessment year: ','করবর্ষ: ') + yearFilter, onRemove: () => setYearFilter('all') }] : []),
          ]}
        />

        {sqlLoading?<TaxPayTableState>{label('Loading payment records…','পেমেন্ট রেকর্ড লোড হচ্ছে…')}</TaxPayTableState>:
         sqlError?<TaxPayTableState tone="error">{label('Payment records are temporarily unavailable.','পেমেন্ট রেকর্ড সাময়িকভাবে পাওয়া যাচ্ছে না।')}</TaxPayTableState>:
         matchingPayments.length===0?<TaxPayTableState>{scopedPayments.length
           ?label('No payment records match the search.','এই অনুসন্ধানে কোনো পেমেন্ট রেকর্ড নেই।')
           :label('No payment records in this summary.','এই সারসংক্ষেপে কোনো পেমেন্ট রেকর্ড নেই।')}</TaxPayTableState>:
         <TaxPayTransactionGrid language={language} rows={matchingPayments} getRowKey={row=>row.key}
           ariaLabel={label('Recorded payment register','সংরক্ষিত পেমেন্ট তালিকা')}
           testId="account-certificate-payment-table" mobileTestId="account-certificate-payment-cards"
           onViewRow={row=>openDocument(row.receipt)}
           cells={{
             head:row=><TransactionSummaryCell language={language} values={[row.paymentHead]} secondary={row.economicCode ? formatSourceHeadSection(row.economicCode, 'economic-code') : undefined} reference={row.paymentId}/>,
             date:row=><div className="space-y-0.5"><p className="font-semibold text-taxpay-text">{row.assessmentYear}</p><time dateTime={row.receipt.createdAt} className="block text-sm text-taxpay-muted">{formatUiDateTime(row.receipt.createdAt,language)}</time></div>,
             by:row=><TransactionPartyCell language={language} parties={row.receipt.payerName?[{name:row.receipt.payerName,tin:row.receipt.payerTin}]:[]}/>,
             for:row=><TransactionPartyCell language={language} parties={[{name:row.beneficiaryName,tin:row.taxpayerTin}]}/>,
             status:row=><p>{paymentStatusLabel(row.receipt.treasuryStatus,language,row.receipt.isSimulatedDemo)}</p>,
             amount:row=><p className="font-semibold whitespace-nowrap">{formatCurrency(row.amountMinor/100,language)}</p>
           }}/>}
        <TaxPayOfficeRegisterFooter shown={matchingPayments.length} total={scopedPayments.length}
          labels={{showing:label('Showing','দেখানো হচ্ছে'),of:label('of','মোট'),records:label('records','রেকর্ড')}}/>
      </section>

      {summaryOpen && (
        <TaxPayModal title={label('Certificate summary', 'সনদের সারসংক্ষেপ')}
          className="receipt-modal certificate-summary-modal" service="status"
          onClose={() => setSummaryOpen(false)}
          closeIconLabel={label('Close modal', 'বন্ধ করুন')}
          footer={
            <div className="receipt-view__actions receipt-view__actions--unified no-print">
              <div className="receipt-view__action-group">
                <UiButton type="button" variant="outline" title={label('Download', 'ডাউনলোড')}
                  className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
                  disabled={!summaryReady}
                  onClick={() => downloadDisplayedCertificateSummary(selectedPreview)}>
                  <Download size={18} aria-hidden="true" />
                  <span className="receipt-view__action-label">{label('Download', 'ডাউনলোড')}</span>
                </UiButton>
                <UiButton type="button" variant="primary" className="receipt-view__action receipt-view__action--primary"
                  disabled={!summaryReady}
                  onClick={() => window.print()}>
                  <Printer size={18} aria-hidden="true" />
                  <span>{label('Print summary', 'সারসংক্ষেপ প্রিন্ট')}</span>
                </UiButton>
              </div>
            </div>
          }>
          <div className={bn ? 'receipt-view receipt-view--embedded font-bengali' : 'receipt-view receipt-view--embedded'} lang={language}>
            <article className="receipt-view__paper print-card" lang={language} data-testid="certificate-summary-document">
              <header className="receipt-view__summary">
                <div className="receipt-view__summary-copy">
                  <p className="receipt-view__eyebrow">{label('Certificate summary', 'সনদের সারসংক্ষেপ')}</p>
                  <h3>{selectedTitle}</h3>
                  <p className="receipt-view__summary-subtitle">
                    {label('Recorded payment overview', 'রেকর্ডকৃত পেমেন্টের সারসংক্ষেপ')}
                  </p>
                </div>
                <div className="receipt-view__amount">
                  <span>{label('Total amount', 'সর্বমোট অর্থ')}</span>
                  <strong>{totalValue}</strong>
                  <small>{label('Recorded transactions', 'রেকর্ডকৃত লেনদেন')}</small>
                </div>
              </header>
              <div className="receipt-view__reference-strip">
                <div>
                  <span>{label('Document type', 'নথির ধরন')}</span>
                  <strong className="block break-words text-sm">{selectedTitle}</strong>
                </div>
                <div>
                  <span>{label('Number of records', 'রেকর্ডের সংখ্যা')}</span>
                  <strong className="block text-sm">{countValue}</strong>
                </div>
              </div>
              <div className="receipt-view__parties">
                <section>
                  <h3 className="receipt-view__section-title">{label('Payment overview', 'পেমেন্টের সারসংক্ষেপ')}</h3>
                  {details.slice(0, 2).map(item => (
                    <div key={item.label} className="receipt-view__detail">
                      <span>{item.label}:</span><span>{item.value}</span>
                    </div>
                  ))}
                </section>
                <section>
                  <h3 className="receipt-view__section-title">{label('Record information', 'রেকর্ডের তথ্য')}</h3>
                  {details.slice(2).map(item => (
                    <div key={item.label} className="receipt-view__detail">
                      <span>{item.label}:</span><span>{item.value}</span>
                    </div>
                  ))}
                </section>
              </div>
              <section className="receipt-view__breakdown">
                <h3 className="receipt-view__section-title">{label('Payment records', 'পেমেন্ট রেকর্ড')}</h3>
                {sqlError ? (
                  <p role="status" className="text-sm text-taxpay-muted">{label('Records are temporarily unavailable.', 'রেকর্ড সাময়িকভাবে পাওয়া যাচ্ছে না।')}</p>
                ) : scopedPayments.length === 0 ? (
                  <p role="status" className="text-sm text-taxpay-muted">{label('No matching records.', 'কোনো মিল পাওয়া যায়নি।')}</p>
                ) : (
                  <div className="receipt-view__breakdown-content">
                    <div className="receipt-view__cards" data-testid="certificate-summary-mobile">
                      {scopedPayments.map(row => (
                        <article key={row.key} className="p-3">
                          <p className="font-semibold">{row.beneficiaryName}</p>
                          <p className="break-all font-mono-plex text-sm">{row.taxpayerTin || '—'}</p>
                          <p className="mt-1 text-sm">{row.paymentHead} · {row.assessmentYear}</p>
                          <p className="mt-1 break-all font-mono-plex text-sm">{row.paymentId}</p>
                          <p className="mt-2 text-sm font-bold">{formatCurrency(row.amountMinor / 100, language)}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <UiButton type="button" variant="outline" className="px-3 text-sm"
                              onClick={()=>{setSummaryOpen(false);openDocument(row.receipt,true);}}>{documentLabel(row.receipt)}</UiButton>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className="receipt-view__table" data-testid="certificate-summary-table">
                      <table className="receipt-view__financial-table">
                        <thead>
                          <tr>
                            <th scope="col">{label('Transaction ID', 'লেনদেন আইডি')}</th>
                            <th scope="col">{label('Beneficiary / TIN','উপকারভোগী / টিআইএন')}</th>
                            <th scope="col">{label('Payment head','পেমেন্ট খাত')}</th>
                            <th scope="col">{label('Assessment year','করবর্ষ')}</th>
                            <th scope="col" className="text-right">{label('Amount (৳)', 'পরিমাণ (৳)')}</th>
                            <th scope="col">{label('Document','নথি')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scopedPayments.map(row => (
                            <tr key={row.key}>
                              <td className="break-all font-mono-plex">{row.paymentId}</td>
                              <td><strong>{row.beneficiaryName}</strong><small className="block break-all">{row.taxpayerTin||'—'}</small></td>
                              <td>{row.paymentHead}{row.economicCode&&<small className="block">{formatSourceHeadSection(row.economicCode, 'economic-code')}</small>}</td>
                              <td>{row.assessmentYear}</td>
                              <td className="text-right font-mono-plex">{formatCurrency(row.amountMinor / 100, language)}</td>
                              <td><div className="flex flex-wrap gap-2">
                                <UiButton type="button" variant="quiet" className="px-2 text-sm"
                                  onClick={()=>{setSummaryOpen(false);openDocument(row.receipt,true);}}>{documentLabel(row.receipt)}</UiButton>
                              </div></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            </article>
          </div>
        </TaxPayModal>
      )}
      {selectedReceipt&&<TaxPayModal title={canViewPaymentCertificate(selectedReceipt)
          ? label('Sohojkor payment certificate','সহজকর পেমেন্ট সনদ')
          : label('Payment details','পেমেন্টের বিবরণ')} service="status"
        className="receipt-modal" footer={<></>}
        onClose={()=>{setSelectedReceipt(null);if(receiptReturnToSummary)setSummaryOpen(true);}}>
        <ReceiptView receipt={selectedReceipt} embedded
          transactionActions={Boolean(ownerUid)}
          onPayAgain={selectedReuse?()=>{setSelectedReceipt(null);startPaymentReuse(selectedReuse);}:undefined}
          onApplyForCorrection={ownerUid?()=>{const reference=selectedReceipt.challanNo;setSelectedReceipt(null);
            navigate('corrections',{originalReference:reference,applyForCorrection:Boolean(previewAccount)});}:undefined}/>
      </TaxPayModal>}
    </TaxpayerPageShell>
  );
};
