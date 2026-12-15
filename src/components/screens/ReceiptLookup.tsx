import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, AlertCircle } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { ChallanReceipt } from '../../types/tax';
import { ReceiptView } from '../common/ReceiptView';
import {TaxpayerActivityTabs, TaxpayerPageHeading} from '../layout/TaxpayerPageStructure';
import { validCertificateTransactionId } from '../../services/transactionId';
import { findSessionReceiptByReference, findProfileReceiptByReference } from '../../services/simulatedPaymentStory';
import {activePreviewSession} from '../../services/previewAccountSession';
import { findOwnedReceiptByReference, isVerifiedSqlOwnerReceipt, type VerifiedSqlReceiptOwner } from '../../services/confirmedPaymentCertificate';
import { useAccountIdentity } from '../../services/accountIdentity';
import { reuseRecordedPayment } from '../../services/paymentReuse';
import { UiButton, UiInput } from '../ui/Controls';

type ReceiptLookupProps = { embedded?: boolean; activityTabs?: boolean; hidePageHeading?: boolean; accountContext?: boolean };

export const ReceiptLookup: React.FC<ReceiptLookupProps> = ({ embedded = false, activityTabs = false, hidePageHeading = false, accountContext = false }) => {
  const { language, lookupReceipt, receipts, navigate, routeParams, previewAccount, startPaymentReuse } = useTaxState();
  const { user: signedInUser } = useAccountIdentity();
  // Homepage reference is kept in in-memory navigation state, never in a public URL.
  const initialReference = typeof routeParams.initialReference === 'string' ? routeParams.initialReference.trim() : '';
  const bn = language === 'bn';
  const t = (en: string, bangla: string) => bn ? bangla : en;
  const [query, setQuery] = useState(initialReference);
  const [receiptMobile, setReceiptMobile] = useState('');
  const [searchedReference, setSearchedReference] = useState('');
  const [searchResult, setSearchResult] = useState<ChallanReceipt | null | 'NOT_FOUND'>(null);
  const [sqlOwnerProof, setSqlOwnerProof] = useState<VerifiedSqlReceiptOwner | null>(null);
  const [certificateResult, setCertificateResult] = useState(false);
  const [lookupPending, setLookupPending] = useState(false);
  const [lookupError, setLookupError] = useState(false);
  // A reference without required session verification is not a confirmed no-match.
  const [needsReceiptMobile, setNeedsReceiptMobile] = useState(false);
  const lookupSequence = useRef(0);
  useEffect(() => () => { lookupSequence.current += 1; }, []);
  const resetLookup = () => {
    lookupSequence.current += 1;
    setSqlOwnerProof(null);
    setSearchResult(null);
    setCertificateResult(false);
    setLookupPending(false);
    setLookupError(false);
    setNeedsReceiptMobile(false);
  };
  // Discard in-flight results if a different account signs in.
  useEffect(() => {
    lookupSequence.current += 1;
    setSqlOwnerProof(null);
    setSearchResult(null);
    setCertificateResult(false);
    setLookupPending(false);
    setLookupError(false);
    setNeedsReceiptMobile(false);
  }, [signedInUser?.id, previewAccount?.id]);
  // Never suggest sample/session receipts in the signed-in account tracking journey.
  // Users must provide the actual reference; public lookup examples remain unchanged.
  const sampleReceipts = accountContext ? [] : receipts.filter(receipt =>
    receipt.isSimulatedDemo === true && !receipt.receiptMobile).slice(0, 3);

  const searchReference = (reference: string, mobile: string) => {
    if (!reference) return;
    const sequence = ++lookupSequence.current;
    setSqlOwnerProof(null);
    setSearchedReference(reference);
    setLookupError(false);
    // Neither a certificate reference nor an unknown receipt is a verified public SQL hit.
    // Require the same session-bound mobile proof before reporting a true no-match.
    setNeedsReceiptMobile(false);
    const parentId = reference.slice(6);
    const certificateReference = /^SK-PC-/i.test(reference) && validCertificateTransactionId(parentId);
    setCertificateResult(certificateReference);
    // A browser-local receipt is not proof of ownership after account or
    // preview-profile switching. Account holders use their verified source.
    const local = signedInUser || activePreviewSession() || certificateReference
      ? undefined : lookupReceipt(reference, mobile);
    if (local) {
      setLookupPending(false);
      setSearchResult(local);
      return;
    }

    // Signed-in records come from the existing auth.uid()-bound Taxpayer SQL.
    // Without account verification, preserve guest session/mobile recovery.
    setSearchResult(null);
    setLookupPending(true);
    void (async (): Promise<{receipt:ChallanReceipt|null;sqlOwned:boolean} | 'MOBILE_REQUIRED'> => {
      const owned = await findOwnedReceiptByReference(reference, mobile);
      if (owned.authenticated) return {receipt:owned.receipt,sqlOwned:Boolean(owned.receipt)};
      // Profile-capability and mobile/session checks can display a record,
      // but never authorize account-only Pay Again or correction actions.
      const profile = await findProfileReceiptByReference(reference, mobile);
      if (profile.checked) return {receipt:profile.receipt,sqlOwned:false};
      if (!/^01\d{9}$/.test(mobile)) return 'MOBILE_REQUIRED';
      const receipt = await findSessionReceiptByReference(certificateReference ? parentId : reference, mobile);
      return {receipt:receipt ?? null,sqlOwned:false};
    })()
      .then(result => {
        if (lookupSequence.current !== sequence) return;
        if (result === 'MOBILE_REQUIRED') {
          setNeedsReceiptMobile(true);
          return;
        }
        if (result.sqlOwned && result.receipt && signedInUser?.id &&
            validCertificateTransactionId(result.receipt.paymentTransactionId)) {
          setSqlOwnerProof({ownerUid:signedInUser.id,
            paymentTransactionId:result.receipt.paymentTransactionId!});
        } else setSqlOwnerProof(null);
        setSearchResult(result.receipt ?? 'NOT_FOUND');
      })
      .catch(() => {
        if (lookupSequence.current !== sequence) return;
        setLookupError(true);
        setSearchResult(null);
      })
      .finally(() => {
        if (lookupSequence.current === sequence) setLookupPending(false);
      });
  };
  useEffect(() => {
    if (initialReference) searchReference(initialReference, '');
    // This initial search runs only when arriving from the homepage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    searchReference(query.trim(), receiptMobile);
  };
  const verifiedOwnerReceipt = isVerifiedSqlOwnerReceipt(searchResult,sqlOwnerProof,signedInUser?.id)
    ? searchResult : null;
  const repeatCopy = useMemo(() => {
    if (!verifiedOwnerReceipt || !signedInUser?.id) return null;
    try {
      return reuseRecordedPayment([verifiedOwnerReceipt],signedInUser.id,null,
        verifiedOwnerReceipt.paymentTransactionId!);
    } catch { return null; /* Incomplete saved batches remain read-only. */ }
  },[verifiedOwnerReceipt,signedInUser?.id]);

  return (
    <section className={embedded ? 'receipt-lookup receipt-lookup--embedded' : 'receipt-lookup receipt-lookup--page'}>
      {!embedded && activityTabs && <>
        <TaxpayerPageHeading title={t('Payments & activity', 'পেমেন্ট ও লেনদেন')} />
        <TaxpayerActivityTabs />
      </>}
      <div className="receipt-lookup__content">
        {!embedded && activityTabs && <header className="receipt-lookup__page-header">
          <h2>{t('Track payment', 'পেমেন্ট অনুসন্ধান')}</h2>
          <p>{t('Find a payment record by its reference.', 'রেফারেন্স দিয়ে পেমেন্ট রেকর্ড খুঁজুন।')}</p>
        </header>}
        {!embedded && !activityTabs && !hidePageHeading && <header className="receipt-lookup__page-header">
          <h1>{t('Receipt lookup', 'রসিদ অনুসন্ধান')}</h1>
          <p>{t('Find a payment record by its reference.', 'রেফারেন্স দিয়ে পেমেন্ট রেকর্ড খুঁজুন।')}</p>
        </header>}
        {!(searchResult && searchResult !== "NOT_FOUND") && <form className="receipt-lookup__form" onSubmit={handleSearch} role="search">
          <div className="receipt-lookup__field">
            <label htmlFor="receipt-lookup-reference">
              {t('Challan, token or transaction reference', 'চালান, টোকেন বা লেনদেনের রেফারেন্স')}
            </label>
            <p id="receipt-lookup-hint" className="receipt-lookup__hint">
              {t('Enter a payment reference to check its details.', 'বিস্তারিত জানতে পেমেন্ট রেফারেন্স লিখুন।')}
            </p>
            <div className="receipt-lookup__search-row">
              <UiInput
                id="receipt-lookup-reference"
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={t('Enter a reference', 'রেফারেন্স লিখুন')}
                aria-describedby="receipt-lookup-hint"
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  resetLookup();
                }}
                className="receipt-lookup__input font-mono-plex"
              />
              <UiButton
                type="submit"
                disabled={!query.trim() || lookupPending}
                className="receipt-lookup__submit"
              >
                <Search size={18} aria-hidden="true" />
                <span>{t('Search records', 'রেকর্ড খুঁজুন')}</span>
              </UiButton>
            </div>
          </div>
          <div className="receipt-lookup__field">
            <label htmlFor="receipt-lookup-mobile">{t('Receipt mobile number', 'রসিদের মোবাইল নম্বর')}</label>
            <UiInput id="receipt-lookup-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={11}
              placeholder="01XXXXXXXXX" value={receiptMobile}
              onChange={event => { setReceiptMobile(event.target.value.replace(/\D/g, '').slice(0, 11)); resetLookup(); }}
              className="receipt-lookup__input font-mono-plex" />
            <p className="receipt-lookup__hint">{t('Required for guest receipts; verified account owners can search their own records by reference.', 'অতিথি রসিদের জন্য আবশ্যক; যাচাইকৃত অ্যাকাউন্টের মালিক রেফারেন্স দিয়ে নিজের রেকর্ড খুঁজতে পারবেন।')}</p>
          </div>
          {sampleReceipts.length > 0 && (
            <div className="receipt-lookup__examples">
              <p className="receipt-lookup__examples-label">{t('Try a reference', 'রেফারেন্স ব্যবহার করুন')}</p>
              <div className="receipt-lookup__example-list">
                {sampleReceipts.map(receipt => (
                  <UiButton
                    key={receipt.id}
                    variant="outline"
                    className="receipt-lookup__sample font-mono-plex"
                    aria-label={t('Use reference', 'রেফারেন্স ব্যবহার করুন') + ': ' + receipt.challanNo}
                    onClick={() => {
                      setQuery(receipt.challanNo);
                      setSearchedReference(receipt.challanNo);
                      resetLookup();
                      setCertificateResult(false);
                      setSearchResult(receipt);
                    }}
                  >
                    {receipt.challanNo}
                  </UiButton>
                ))}
              </div>
            </div>
          )}
        </form>}
        {needsReceiptMobile && <p role="status" className="receipt-lookup__hint" data-testid="receipt-mobile-required">
          {t('Enter the 11-digit receipt mobile number to check this reference in saved session records.', 'সংরক্ষিত সেশন রেকর্ডে এই রেফারেন্স খুঁজতে রসিদের ১১ সংখ্যার মোবাইল নম্বর লিখুন।')}
        </p>}
        {lookupPending && <p role="status" className="receipt-lookup__hint">
          {t('Checking records from this browser session…', 'এই ব্রাউজার সেশনের রেকর্ড খোঁজা হচ্ছে…')}
        </p>}
        {lookupError && <div role="alert" className="receipt-lookup__result receipt-lookup__result--error">
          <AlertCircle size={20} aria-hidden="true" />
          <p>{t('Saved session records are temporarily unavailable. Please retry; no missing-record result has been confirmed.', 'সংরক্ষিত সেশন রেকর্ড এখন পাওয়া যাচ্ছে না। আবার চেষ্টা করুন; রেকর্ড নেই বলে নিশ্চিত হওয়া যায়নি।')}</p>
        </div>}
        {searchResult === 'NOT_FOUND' && (
          <div className="receipt-lookup__result receipt-lookup__result--error" role="status" aria-live="polite">
            <AlertCircle size={20} aria-hidden="true" />
            <div className="receipt-lookup__result-copy">
              <h2>{t('No matching record', 'কোনো মিল পাওয়া যায়নি')}</h2>
              <p>{t('No record found for:', 'এই রেফারেন্সে কোনো রেকর্ড পাওয়া যায়নি:')} <strong className="font-mono-plex">{searchedReference}</strong></p>
              <p data-testid="receipt-session-only-notice">{t(
                'Only saved payments from this browser session were checked. This does not confirm whether an official payment record exists.',
                'শুধু এই ব্রাউজার সেশনে সংরক্ষিত পেমেন্ট খোঁজা হয়েছে। সরকারি পেমেন্ট রেকর্ড আছে কি না, এই ফল তা নিশ্চিত করে না।'
              )}</p>
              <UiButton variant="outline" className="receipt-lookup__issue-link" onClick={() => navigate(accountContext ? 'corrections' : 'incident')}>
                {t('Report a payment issue', 'পেমেন্টের সমস্যা জানান')}
              </UiButton>
            </div>
          </div>
        )}
        {searchResult && searchResult !== 'NOT_FOUND' && (
          <div className="receipt-lookup__found">
            <p className="sr-only" role="status">
              {t('Payment details loaded.', 'পেমেন্টের তথ্য দেখানো হয়েছে।')}
            </p>
            <ReceiptView receipt={searchResult} lookupReference={searchedReference} embedded={embedded} certificate={certificateResult}
              transactionActions={Boolean(verifiedOwnerReceipt)}
              onPayAgain={repeatCopy ? () => {
                resetLookup();
                setSearchedReference('');
                // Close the public status modal before opening the approved Pay Tax flow.
                if (embedded) navigate('home-2');
                startPaymentReuse(repeatCopy);
              } : undefined}
              onApplyForCorrection={verifiedOwnerReceipt ? () => navigate('corrections',{
                originalReference:verifiedOwnerReceipt.challanNo,
              }) : undefined}
              onBack={() => {
                resetLookup();
                setSearchedReference('');
              }} />
          </div>
        )}
      </div>
    </section>
  );
};
