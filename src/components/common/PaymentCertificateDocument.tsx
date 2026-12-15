import React, { useState } from 'react';
import { CertificateBrandHeader } from './CertificateBrandHeader';
import { CertificateVerification } from './CertificateVerification';
import { CertificateDocumentFooter } from './CertificateDocumentFooter';
import { UnreconciledPaymentDetails } from './UnreconciledPaymentDetails';
import type { ChallanReceipt, Language } from '../../types/tax';
import { formatCurrency } from '../../services/numberFormat';
import { formatUiDateTime } from '../../utils/timeFormat';
import {
  buildPaymentCertificateModel,
  canViewPaymentCertificate,
  formatCertificateLineReferences,
  groupCertificateLinesByTaxpayer,
  isValidLocalSampleCertificateModel,
  type PaymentCertificateLine,
  type PaymentCertificateModel,
} from '../../services/paymentCertificateModel';
import { buildJurisdictionLines } from '../../utils/finalPreviewModel';
import '../../styles/payment-certificate-document.css';

interface Props {
  receipt: ChallanReceipt;
  language: Language;
  giftSimulationDetails?: React.ComponentProps<typeof UnreconciledPaymentDetails>['giftSimulationDetails'];
  simulationServiceName?: string;
  modelOverride?: PaymentCertificateModel;
}

const PAYMENT_METHOD_LABELS: Record<NonNullable<ChallanReceipt['paymentMethod']>, { en: string; bn: string }> = {
  BKASH: { en: 'bKash', bn: 'বিকাশ' },
  NAGAD: { en: 'Nagad', bn: 'নগদ' },
  ROCKET: { en: 'Rocket', bn: 'রকেট' },
  SONALI_E_SHEBA: { en: 'Sonali e-Sheba', bn: 'সোনালী ই-সেবা' },
  A_CHALLAN_CARD: { en: 'A-Challan card', bn: 'এ-চালান কার্ড' },
  BEFTN_RTGS: { en: 'BEFTN / RTGS', bn: 'বিইএফটিএন / আরটিজিএস' },
  INTERNET_BANKING: { en: 'Internet Banking', bn: 'ইন্টারনেট ব্যাংকিং' },
  VISA: { en: 'Visa', bn: 'ভিসা' },
  MASTERCARD: { en: 'Mastercard', bn: 'মাস্টারকার্ড' },
  BANK_BRANCH: { en: 'Bank branch', bn: 'ব্যাংক শাখা' },
  SIMULATED: { en: 'Simulated payment', bn: 'নমুনা পেমেন্ট' },
};

function formatAllocationHead(line: PaymentCertificateLine, language: Language): { primary: string; secondary: string[] } {
  const name = language === 'bn' ? line.descriptionBn : line.descriptionEn;
  const refs = formatCertificateLineReferences(line, language);
  const section = line.sectionReference?.trim();
  if (section && !name.toLowerCase().includes(section.toLowerCase())) {
    const primary = `${section} — ${name}`;
    return {
      primary,
      secondary: refs.filter(ref => ref.toLowerCase() !== section.toLowerCase()),
    };
  }
  return { primary: name, secondary: refs };
}

export const PaymentCertificateDocument: React.FC<Props> = ({
  receipt,
  language,
  giftSimulationDetails,
  simulationServiceName,
  modelOverride,
}) => {
  const [copiedKey, setCopiedKey] = useState<'cert' | 'pay' | null>(null);
  const model = modelOverride ?? buildPaymentCertificateModel(receipt);
  const bn = language === 'bn';
  const certificateAvailable = modelOverride
    ? isValidLocalSampleCertificateModel(modelOverride)
    : canViewPaymentCertificate(receipt);

  const handleCopy = (key: 'cert' | 'pay', value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey(current => (current === key ? null : current));
    }, 1800);
  };

  if (!model || !certificateAvailable) {
    return (
      <article
        className="payment-certificate-document space-y-5"
        data-testid="payment-record-readonly"
        aria-label={bn ? 'পেমেন্টের বিবরণ' : 'Payment details'}
      >
        <header className="payment-certificate-document__header" data-testid="universal-certificate-header">
          <CertificateBrandHeader
            language={language}
            title={bn ? 'পেমেন্টের বিবরণ' : 'Payment details'}
            subtitle={bn ? 'সনদ পাওয়া যাচ্ছে না' : 'Certificate unavailable'}
          />
          <div className="payment-certificate-document__summary-card">
            <div>
              <span className="payment-certificate-document__summary-label">
                {bn ? 'পেমেন্টের তারিখ ও সময়' : 'Payment date & time'}
              </span>
              <strong className="payment-certificate-document__summary-value">
                {formatUiDateTime(receipt.completedAt || receipt.createdAt, language)}
              </strong>
            </div>
            <div className="payment-certificate-document__summary-total">
              <span className="payment-certificate-document__summary-label">
                {bn ? 'রেকর্ডে মোট অর্থ' : 'Recorded total'}
              </span>
              <strong className="payment-certificate-document__summary-amount">
                {Number.isFinite(receipt.totalAmount) ? formatCurrency(receipt.totalAmount, language) : '—'}
              </strong>
            </div>
          </div>
        </header>
        <UnreconciledPaymentDetails
          receipt={receipt}
          language={language}
          giftSimulationDetails={giftSimulationDetails}
          simulationServiceName={simulationServiceName}
        />
        <CertificateDocumentFooter>
          <p role="status" data-testid="payment-certificate-unavailable">
            {bn
              ? 'এই রেকর্ডের সনদ পাওয়া যাচ্ছে না। সংরক্ষিত তথ্য শুধু দেখার জন্য।'
              : 'A payment certificate is not available for this record. Saved details are shown for reference only.'}
          </p>
          {receipt.isSimulatedDemo && (
            <p data-testid="certificate-record-type">
              {bn ? 'রেকর্ডের ধরন: নমুনা পেমেন্ট।' : 'Record type: Simulated payment.'}
            </p>
          )}
          <p>{bn?'সরকারি কর-ক্রেডিট বা ব্যাংক/ট্রেজারি নিষ্পত্তির প্রমাণ নয়।':'Not proof of government tax credit or bank or Treasury settlement.'}</p>
        </CertificateDocumentFooter>
      </article>
    );
  }

  const paymentDate = formatUiDateTime(model.paymentDate, language);
  const taxpayerGroups = groupCertificateLinesByTaxpayer(model.lines);
  const isCombined = taxpayerGroups.length > 1 || model.lines.length > 1;
  const serviceSubtitle = model.travel
    ? bn ? model.serviceBn : model.serviceEn
    : isCombined
      ? bn ? 'সম্মিলিত পেমেন্ট' : 'Combined payment'
      : bn ? model.serviceBn : model.serviceEn;

  const yearPrefix =
    model.assessmentYears.length > 1
      ? bn ? 'করবর্ষসমূহ' : 'Assessment years'
      : bn ? 'করবর্ষ' : 'Assessment year';

  const countNum = (value: number) => value.toLocaleString(bn ? 'bn-BD' : 'en-BD');
  const pluralize = (count: number, singular: string, plural: string) =>
    `${countNum(count)} ${count === 1 ? singular : plural}`;

  const summaryMetaParts: string[] = [];
  if (model.travel) {
    summaryMetaParts.push(bn ? `${countNum(taxpayerGroups.length)} জন যাত্রী` : pluralize(taxpayerGroups.length, 'passenger', 'passengers'));
  } else {
    summaryMetaParts.push(bn ? `${countNum(taxpayerGroups.length)} জন করদাতা` : pluralize(taxpayerGroups.length, 'taxpayer', 'taxpayers'));
  }
  summaryMetaParts.push(bn ? `${countNum(model.lines.length)}টি বরাদ্দ` : pluralize(model.lines.length, 'allocation', 'allocations'));
  if (model.assessmentYears.length > 0) {
    summaryMetaParts.push(
      bn
        ? `${countNum(model.assessmentYears.length)}টি করবর্ষ`
        : pluralize(model.assessmentYears.length, 'assessment year', 'assessment years'),
    );
  }

  const labels = bn
    ? {
        title: model.localPreview ? 'নমুনা পেমেন্ট সনদ' : 'পেমেন্ট সনদ',
        paymentDateTime: 'পেমেন্টের তারিখ ও সময়',
        totalAmount: 'মোট অর্থ',
        certificateRef: 'সনদ রেফারেন্স',
        paymentRef: 'পেমেন্ট রেফারেন্স',
        copy: 'কপি',
        copied: 'কপি হয়েছে',
        copyCertAria: 'সনদ রেফারেন্স কপি করুন',
        copyPayAria: 'পেমেন্ট রেফারেন্স কপি করুন',
        allocationsTitle: model.travel ? 'যাত্রী ও ভ্রমণ কর বরাদ্দ' : 'করদাতা ও পেমেন্ট বরাদ্দ',
        taxpayerCol: model.travel ? 'যাত্রী' : 'করদাতা / ই-টিআইএন',
        jurisdictionCol: model.travel ? 'ভ্রমণের তথ্য' : 'কর অধিক্ষেত্র',
        headCol: 'পেমেন্ট খাত',
        yearCol: model.travel ? 'যাত্রার তারিখ' : 'করবর্ষ',
        amountCol: 'বরাদ্দের পরিমাণ',
        subtotal: 'উপমোট',
        grandTotal: 'সর্বমোট',
        paidByTitle: 'পরিশোধকারী',
        payerName: 'পরিশোধকারীর নাম',
        payerTin: 'পরিশোধকারীর ই-টিআইএন',
        paymentMethod: 'পেমেন্ট পদ্ধতি',
        paymentEmail: 'পেমেন্টের ইমেইল',
        verificationTitle: 'পেমেন্ট রেকর্ড যাচাইকরণ',
        passport: 'পাসপোর্ট',
        nationality: 'জাতীয়তা',
        country: 'দেশ',
        age: 'বয়স',
        bangladeshi: 'বাংলাদেশি',
        foreign: 'বিদেশি',
        land: 'স্থলপথে',
        water: 'নৌপথে',
        mode: 'মাধ্যম',
        port: 'বন্দর',
        destination: 'গন্তব্য',
      }
    : {
        title: model.localPreview ? 'Sample payment certificate' : 'Payment certificate',
        paymentDateTime: 'Payment date & time',
        totalAmount: 'Total amount',
        certificateRef: 'Certificate reference',
        paymentRef: 'Payment reference',
        copy: 'Copy',
        copied: 'Copied',
        copyCertAria: 'Copy certificate reference',
        copyPayAria: 'Copy payment reference',
        allocationsTitle: model.travel ? 'Passengers and payment allocations' : 'Taxpayers and payment allocations',
        taxpayerCol: model.travel ? 'Passenger' : 'Taxpayer / e-TIN',
        jurisdictionCol: model.travel ? 'Travel route' : 'Tax jurisdiction',
        headCol: 'Payment head',
        yearCol: model.travel ? 'Travel date' : 'Assessment year',
        amountCol: 'Allocated amount',
        subtotal: 'Subtotal',
        grandTotal: 'Grand total',
        paidByTitle: 'Paid by',
        payerName: 'Payer name',
        payerTin: 'Payer e-TIN',
        paymentMethod: 'Payment method',
        paymentEmail: 'Payment email',
        verificationTitle: 'Payment record verification',
        passport: 'Passport',
        nationality: 'Nationality',
        country: 'Country',
        age: 'Age',
        bangladeshi: 'Bangladeshi',
        foreign: 'Foreign',
        land: 'Land',
        water: 'Water',
        mode: 'Mode',
        port: 'Port',
        destination: 'Destination',
      };

  const methodEntry = receipt.paymentMethod ? PAYMENT_METHOD_LABELS[receipt.paymentMethod] : undefined;
  const paymentMethodDisplay = methodEntry ? (bn ? methodEntry.bn : methodEntry.en) : '—';
  const allocationCountLabel = (count: number) =>
    bn ? `(${countNum(count)}টি বরাদ্দ)` : `(${pluralize(count, 'allocation', 'allocations')})`;

  return (
    <article
      className="payment-certificate-document"
      data-testid="payment-certificate-document"
      aria-label={labels.title}
    >
      <header className="payment-certificate-document__header" data-testid="universal-certificate-header">
        <CertificateBrandHeader
          language={language}
          title={labels.title}
          subtitle={serviceSubtitle}
          year={model.assessmentYears.length ? `${yearPrefix}: ${model.assessmentYears.join(', ')}` : undefined}
        />

        <div className="payment-certificate-document__summary-card">
          <div className="payment-certificate-document__summary-left">
            <span className="payment-certificate-document__summary-label">{labels.paymentDateTime}</span>
            <strong className="payment-certificate-document__summary-value">{paymentDate}</strong>
          </div>
          <div className="payment-certificate-document__summary-total">
            <span className="payment-certificate-document__summary-label">{labels.totalAmount}</span>
            <strong
              className="payment-certificate-document__summary-amount"
              data-testid="payment-certificate-total"
            >
              {formatCurrency(model.totalMinor / 100, language)}
            </strong>
          </div>
        </div>
      </header>

      <section className="payment-certificate-document__references" aria-label={labels.certificateRef}>
        <div className="payment-certificate-document__ref-item" data-testid="payment-certificate-reference">
          <span className="payment-certificate-document__ref-label">{labels.certificateRef}</span>
          <div className="payment-certificate-document__ref-row">
            <strong className="payment-certificate-document__ref-value font-mono-plex">
              {model.certificateReference}
            </strong>
            <button
              type="button"
              className="payment-certificate-document__copy-btn no-print"
              aria-label={labels.copyCertAria}
              onClick={() => handleCopy('cert', model.certificateReference)}
            >
              {copiedKey === 'cert' ? labels.copied : labels.copy}
            </button>
          </div>
        </div>
        <div className="payment-certificate-document__ref-item">
          <span className="payment-certificate-document__ref-label">{labels.paymentRef}</span>
          <div className="payment-certificate-document__ref-row">
            <strong className="payment-certificate-document__ref-value font-mono-plex">
              {model.paymentReference}
            </strong>
            <button
              type="button"
              className="payment-certificate-document__copy-btn no-print"
              aria-label={labels.copyPayAria}
              onClick={() => handleCopy('pay', model.paymentReference)}
            >
              {copiedKey === 'pay' ? labels.copied : labels.copy}
            </button>
          </div>
        </div>
      </section>

      <section className="payment-certificate-document__section" aria-label={labels.allocationsTitle}>
        <div className="payment-certificate-document__section-head">
          <h3 className="payment-certificate-document__section-title">{labels.allocationsTitle}</h3>
          <p className="payment-certificate-document__section-meta">{summaryMetaParts.join(' · ')}</p>
        </div>

        <div
          className="payment-certificate-document__allocation-table"
          data-testid="payment-certificate-allocation-table"
        >
          <div className="payment-certificate-document__group-stack" data-testid="payment-certificate-allocation-table-wrap">
            {taxpayerGroups.map((group) => {
              const jurisdictionLines = !model.travel
                ? buildJurisdictionLines(
                    {
                      circle: group.taxCircle,
                      range: group.taxRange,
                      zone: group.taxZone,
                    },
                    language,
                  )
                : [];
              const firstLine = group.lines[0];
              return (
                <div key={group.key} className="payment-certificate-document__group-card">
                  <table
                    className="payment-certificate-document__table"
                    aria-label={`${labels.allocationsTitle} — ${group.recipientName}`}
                  >
                    <thead>
                      <tr>
                        <th scope="col" className="payment-certificate-document__col-taxpayer">{labels.taxpayerCol}</th>
                        <th scope="col" className="payment-certificate-document__col-jurisdiction">{labels.jurisdictionCol}</th>
                        <th scope="col" className="payment-certificate-document__col-head">{labels.headCol}</th>
                        <th scope="col" className="payment-certificate-document__col-year">{labels.yearCol}</th>
                        <th scope="col" className="payment-certificate-document__col-amount">{labels.amountCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.lines.map((line, lineIndex) => {
                        const head = formatAllocationHead(line, language);
                        return (
                          <tr
                            key={`${group.key}:${lineIndex}`}
                            data-testid="payment-certificate-line-row"
                            className={lineIndex === 0 ? 'payment-certificate-document__row--first' : ''}
                          >
                            {lineIndex === 0 && (
                              <>
                                <td rowSpan={group.lines.length} className="payment-certificate-document__cell-taxpayer">
                                  <strong className="payment-certificate-document__taxpayer-name">
                                    {group.recipientName}
                                  </strong>
                                  {group.recipientTin && (
                                    <span className="payment-certificate-document__taxpayer-sub font-mono-plex">
                                      e-TIN: {group.recipientTin}
                                    </span>
                                  )}
                                  {firstLine.passportMasked && (
                                    <span className="payment-certificate-document__taxpayer-sub">
                                      {labels.passport}: {firstLine.passportMasked}
                                    </span>
                                  )}
                                  {firstLine.nationality && (
                                    <span className="payment-certificate-document__taxpayer-sub">
                                      {labels.nationality}:{' '}
                                      {firstLine.nationality === 'Bangladeshi' ? labels.bangladeshi : labels.foreign}
                                      {firstLine.country ? ` · ${firstLine.country}` : ''}
                                    </span>
                                  )}
                                  {firstLine.age !== undefined && (
                                    <span className="payment-certificate-document__taxpayer-sub">
                                      {labels.age}: {countNum(firstLine.age)}
                                    </span>
                                  )}
                                </td>
                                <td rowSpan={group.lines.length} className="payment-certificate-document__cell-jurisdiction">
                                  {model.travel ? (
                                    <div className="payment-certificate-document__jurisdiction-list">
                                      <span>{labels.mode}: {model.travel.mode === 'LAND' ? labels.land : labels.water}</span>
                                      <span>{labels.port}: {model.travel.departurePort}</span>
                                      <span>{labels.destination}: {model.travel.destination}</span>
                                    </div>
                                  ) : (
                                    <div className="payment-certificate-document__jurisdiction-list">
                                      {jurisdictionLines.map(j => (
                                        <span key={j.key}>{j.label}: {j.value}</span>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </>
                            )}
                            <td className="payment-certificate-document__cell-head">
                              <span className="payment-certificate-document__head-primary">{head.primary}</span>
                              {head.secondary.map(ref => (
                                <span key={ref} className="payment-certificate-document__head-ref font-mono-plex">
                                  {ref}
                                </span>
                              ))}
                            </td>
                            <td className="payment-certificate-document__cell-year">
                              {line.assessmentYear ?? model.travel?.travelDate ?? '—'}
                            </td>
                            <td className="payment-certificate-document__cell-amount">
                              {formatCurrency(line.amountMinor / 100, language)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="payment-certificate-document__group-subtotal">
                    <span>
                      {labels.subtotal} {allocationCountLabel(group.lines.length)}
                    </span>
                    <strong className="tabular-nums">{formatCurrency(group.subtotalMinor / 100, language)}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="payment-certificate-document__mobile-lines" data-testid="payment-certificate-mobile-lines">
          {taxpayerGroups.map((group) => {
            const jurisdictionLines = !model.travel
              ? buildJurisdictionLines(
                  { circle: group.taxCircle, range: group.taxRange, zone: group.taxZone },
                  language,
                )
              : [];
            return (
              <div key={`${group.key}:mobile`} className="payment-certificate-document__mobile-group">
                <div className="payment-certificate-document__mobile-group-head">
                  <div>
                    <strong className="block text-[#0f172a]">{group.recipientName}</strong>
                    {group.recipientTin && (
                      <span className="block text-[13px] text-[#64748b] font-mono-plex">
                        e-TIN: {group.recipientTin}
                      </span>
                    )}
                  </div>
                  {!model.travel && (
                    <div className="text-right text-[13px] text-[#475569]">
                      {jurisdictionLines.map(j => (
                        <span key={j.key} className="block">{j.label}: {j.value}</span>
                      ))}
                    </div>
                  )}
                </div>
                {group.lines.map((line, index) => {
                  const head = formatAllocationHead(line, language);
                  return (
                    <article
                      key={`${group.key}:mobile:${index}`}
                      className="payment-certificate-document__mobile-line"
                      data-testid="payment-certificate-line-card"
                    >
                      <div className="space-y-1">
                        <span className="block font-normal text-[#0f172a]">{head.primary}</span>
                        {head.secondary.map(ref => (
                          <span key={ref} className="block text-[12px] text-[#64748b] font-mono-plex">{ref}</span>
                        ))}
                        {line.passportMasked && (
                          <span className="block text-[13px] text-[#475569]">
                            {labels.passport}: {line.passportMasked}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
                        <span className="text-[#475569]">
                          {line.assessmentYear ?? model.travel?.travelDate ?? '—'}
                        </span>
                        <strong className="font-semibold tabular-nums text-[#0f172a]">
                          {formatCurrency(line.amountMinor / 100, language)}
                        </strong>
                      </div>
                    </article>
                  );
                })}
                <div className="payment-certificate-document__group-subtotal">
                  <span>{labels.subtotal} {allocationCountLabel(group.lines.length)}</span>
                  <strong className="tabular-nums">{formatCurrency(group.subtotalMinor / 100, language)}</strong>
                </div>
              </div>
            );
          })}
        </div>

        <div className="payment-certificate-document__grand-total">
          <div className="payment-certificate-document__grand-total-label">
            <strong>{labels.grandTotal}</strong>{' '}
            <span>{allocationCountLabel(model.lines.length)}</span>
          </div>
          <strong
            className="payment-certificate-document__grand-total-amount"
            data-testid="payment-certificate-total-row"
          >
            {formatCurrency(model.totalMinor / 100, language)}
          </strong>
        </div>
      </section>

      <section className="payment-certificate-document__section" aria-label={labels.paidByTitle}>
        <h3 className="payment-certificate-document__section-title">{labels.paidByTitle}</h3>
        <dl className="payment-certificate-document__paid-by-card">
          <div>
            <dt>{labels.payerName}</dt>
            <dd>{model.payerName}</dd>
          </div>
          <div>
            <dt>{labels.payerTin}</dt>
            <dd className="font-mono-plex">{model.payerTin || '—'}</dd>
          </div>
          <div>
            <dt>{labels.paymentMethod}</dt>
            <dd>{paymentMethodDisplay}</dd>
          </div>
          <div>
            <dt>{labels.paymentEmail}</dt>
            <dd className="break-all">{receipt.receiptEmail || '—'}</dd>
          </div>
        </dl>
      </section>

      {receipt.paymentRemarks && (
        <section className="payment-certificate-document__section" data-testid="receipt-payment-remarks">
          <h3 className="payment-certificate-document__section-title">
            {bn ? 'পেমেন্টের মন্তব্য' : 'Payment remarks'}
          </h3>
          <div className="payment-certificate-document__remarks-card">
            <p className="whitespace-pre-wrap break-words">{receipt.paymentRemarks}</p>
          </div>
        </section>
      )}

      <section className="payment-certificate-document__section payment-certificate-document__section--verification">
        <h3 className="payment-certificate-document__section-title">{labels.verificationTitle}</h3>
        {model.localPreview ? (
          <div className="payment-certificate-document__verification" data-testid="certificate-local-preview">
            <div className="payment-certificate-document__qr-placeholder" aria-hidden="true">
              <span>{bn ? 'কিউআর কোড' : 'QR code'}</span>
              <span>{bn ? 'শুধু লাইভ রেকর্ড' : 'Live record only'}</span>
            </div>
            <div className="payment-certificate-document__verification-copy">
              <p className="payment-certificate-document__verification-primary">
                {bn
                  ? 'সংযুক্ত পেমেন্ট রেকর্ড দেখতে কিউআর কোড স্ক্যান করুন।'
                  : 'Scan the QR code to access the linked payment record.'}
              </p>
              <p className="payment-certificate-document__verification-note">
                {bn
                  ? 'স্থানীয় নমুনা; সার্ভারে যাচাইযোগ্য নয়। অনুমোদিত অ্যাক্সেস প্রয়োজন।'
                  : 'Local sample; no server verification is available. Authorized access required.'}
              </p>
            </div>
          </div>
        ) : (
          <CertificateVerification transactionId={model.paymentTransactionId} language={language} />
        )}
      </section>

      <CertificateDocumentFooter>
        {receipt.isSimulatedDemo && (
          <p data-testid="certificate-record-type">
            {bn ? 'রেকর্ডের ধরন: নমুনা পেমেন্ট।' : 'Record type: Simulated payment.'}
          </p>
        )}
        {receipt.isSimulatedDemo && <p data-testid="certificate-treasury-not-issued">{bn ? 'ট্রেজারি স্ক্রল ইস্যু হয়নি' : 'No Treasury scroll issued'}</p>}
        <p>{bn?'এটি সরকারি কর-ক্রেডিট সনদ বা ব্যাংক/ট্রেজারি নিষ্পত্তির প্রমাণ নয়।':'This Sohojkor payment certificate records the linked payment. It is not a government tax-credit certificate or proof of bank or Treasury settlement.'}</p>
        {receipt.isWithholding && (
          <p>
            {bn
              ? 'এই রেকর্ডে কর কর্তনকারীর ব্যক্তিগত কর ক্রেডিট প্রতিষ্ঠিত হয় না।'
              : 'Withholding-agent tax credit is not established by this record.'}
          </p>
        )}
      </CertificateDocumentFooter>
    </article>
  );
};
