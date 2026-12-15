import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { getVerifiedHeadReferences, isV11HeadReviewBlocked, V11_HEAD_GROUPS, V11_HEAD_SOURCE, V11_SOURCE_HEADS, type V11Head } from '../../data/v11SourceHeads';
import { verifyPublishedCandidateCatalogue } from '../../services/sourceCandidateRepository';
import { PublicPageHeader, PublicPageShell } from '../layout/PublicShellShared';
import { UiButton, UiSelect } from '../ui/Controls';
import {
  TaxPayActiveFilterChips,
  TaxPayDataGrid,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterToolbar,
} from '../ui/TaxPayDataTable';
import { countActiveTableFilters, downloadTableCsv } from '../../utils/unifiedTableHelpers';

const PER_PAGE = 20;
const labels = {
  en: {
    eyebrow: 'Public reference · Source snapshot',
    title: 'Original v11 payment-head reference',
    source: 'Controlled source snapshot — not legally verified',
    intro: 'These 170 records are preserved exactly from the v11 source and have not been verified against an official ACS workbook. Section references here are source labels, not Treasury economic account codes.',
    back: 'Back to public portal',
    registerTitle: 'Source payment heads',
    recordsLabel: 'records',
    search: 'Search source heads',
    searchPlaceholder: 'ID, name or section (e.g. 16A, Surcharge)',
    filter: 'Filter',
    clearAll: 'Clear filters',
    group: 'Original source group',
    all: 'All groups',
    noMatch: 'No source records match this search. Nothing has been automatically selected.',
    legal: 'Legal validity and current applicability: UNVERIFIED',
    noCode: 'ACS Treasury economic code: NOT VERIFIED',
    applicability: 'No verified taxpayer-class, payment-event, effective-date or income/assessment-year rule is available. No head may be offered as payable.',
    colHead: 'Payment head',
    colCode: 'Original v11 code',
    colLaw: 'Verified statute mapping',
    colStatus: 'Review status',
    note: 'Source note',
    missingBn: 'No Bangla label in original source',
    oldLaw: '1984 Ordinance',
    newLaw: '2023 Act',
    noLaw: 'Not verified',
    review: 'Owner review required',
    notCleared: 'Reference only — not payable',
    checking: 'Checking protected source provenance against Supabase…',
    matched: 'Database reference matches all 170 controlled v11 source records. Legal validity remains UNVERIFIED.',
    offline: 'Supabase reference could not be verified. Showing read-only embedded v11 snapshot; payment execution stays disabled.',
  },
  bn: {
    eyebrow: 'পাবলিক রেফারেন্স · মূল তালিকা',
    title: 'মূল v11 কর পরিশোধের খাতের তালিকা',
    source: 'সংরক্ষিত মূল তালিকা — আইনগত যাচাই হয়নি',
    intro: 'এই ১৭০টি তথ্য v11 নমুনা থেকে অপরিবর্তিত রাখা হয়েছে; সরকারি ACS মূল তালিকা থেকে যাচাই করা হয়নি। এখানে প্রদর্শিত ধারা/কোড সরকারি ট্রেজারি অর্থনৈতিক কোড নয়।',
    back: 'পাবলিক পোর্টালে ফিরুন',
    registerTitle: 'উৎসের কর খাতসমূহ',
    recordsLabel: 'রেকর্ড',
    search: 'খাত খুঁজুন',
    searchPlaceholder: 'আইডি, নাম বা ধারা (যেমন: 16A, সারচার্জ)',
    filter: 'ফিল্টার',
    clearAll: 'সব ফিল্টার মুছুন',
    group: 'মূল উৎসের বিভাগ',
    all: 'সব বিভাগ',
    noMatch: 'কোনো খাত পাওয়া যায়নি; বিকল্প কোনো খাত স্বয়ংক্রিয়ভাবে নির্বাচন করা হয়নি।',
    legal: 'বর্তমান আইনি বৈধতা: যাচাই হয়নি',
    noCode: 'ACS ট্রেজারি অর্থনৈতিক কোড: যাচাই হয়নি',
    applicability: 'করদাতার ধরন, পরিশোধের ঘটনা, কার্যকারিতার তারিখ এবং আয়বর্ষ/করবর্ষ অনুযায়ী অনুমোদিত নিয়ম পাওয়া যায়নি। কোনো খাত পরিশোধযোগ্য নয়।',
    colHead: 'কর খাত',
    colCode: 'মূল v11 কোড',
    colLaw: 'আইনগত ধারা মিল',
    colStatus: 'পর্যালোচনার অবস্থা',
    note: 'মূল উৎসের মন্তব্য',
    missingBn: 'মূল উৎসে বাংলা নাম নেই',
    oldLaw: '১৯৮৪ অধ্যাদেশ',
    newLaw: '২০২৩ আইন',
    noLaw: 'যাচাই হয়নি',
    review: 'মালিকের পর্যালোচনা প্রয়োজন',
    notCleared: 'শুধু তথ্য — পরিশোধযোগ্য নয়',
    checking: 'Supabase-এর সাথে মূল উৎসের তথ্য যাচাই করা হচ্ছে…',
    matched: 'ডাটাবেসে সংরক্ষিত ১৭০টি উৎসের রেকর্ড মূল কপির সাথে মিলেছে। আইনগত বৈধতা এখনো যাচাই হয়নি।',
    offline: 'Supabase উৎস যাচাই সম্ভব হয়নি। শুধু সংরক্ষিত v11 নমুনা দেখানো হচ্ছে; প্রকৃত পরিশোধ বন্ধ।',
  }
} as const;

export const HeadCatalogue: React.FC = () => {
  const { navigate, language } = useTaxState();
  const bn = language === 'bn';
  const t = labels[language];
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [sourceHeads, setSourceHeads] = useState<readonly V11Head[]>(V11_SOURCE_HEADS);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'matched' | 'offline'>('checking');

  useEffect(() => {
    let active = true;
    verifyPublishedCandidateCatalogue().then(records => {
      if (active) { setSourceHeads(records); setBackendStatus('matched'); }
    }).catch(() => {
      // Source-only display is permitted offline because the catalogue is read-only.
      // Never silently upgrade a source record into a legal or executable master.
      if (active) setBackendStatus('offline');
    });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return sourceHeads.filter(head => (group === 'ALL' || head.grpEn === group) &&
      (!needle || [String(head.id), head.code, head.codeEn, head.en, head.bn || '', head.grpBn]
        .some(text => text.toLocaleLowerCase().includes(needle))));
  }, [query, group, sourceHeads]);
  const pages = Math.max(1, Math.ceil(visible.length / PER_PAGE));
  const safePage = Math.min(page, pages);
  const displayed = visible.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE);

  const selectedGroupLabel = group === 'ALL'
    ? t.all
    : (bn ? (V11_SOURCE_HEADS.find(head => head.grpEn === group)?.grpBn ?? group) : group);

  const clearFilters = () => {
    setQuery('');
    setGroup('ALL');
    setPage(1);
  };

  return (
    <PublicPageShell as="section" aria-labelledby="source-heads-title" className={bn ? 'font-bengali' : ''}>
      <PublicPageHeader
        eyebrow={t.eyebrow}
        titleId="source-heads-title"
        title={t.title}
        description={t.intro}
        actions={
          <UiButton
            variant="outline"
            onClick={() => navigate('home-2')}
            className="px-3.5 !text-sm !text-taxpay-dark"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </UiButton>
        }
        meta={<p className="pt-1 text-sm font-semibold text-taxpay-warning">{t.source}</p>}
      >
        <div className="space-y-3">
          <p role="status" aria-live="polite" data-testid="catalogue-source-status"
            className="rounded-xl border border-taxpay-border bg-taxpay-surface-subtle px-3.5 py-2.5 text-sm font-semibold text-taxpay-text">
            {t[backendStatus]}
          </p>
          <div className="flex items-start gap-2.5 rounded-xl border border-taxpay-warning/40 bg-taxpay-warning/10 p-3.5" role="note">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-taxpay-warning" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-taxpay-text">{t.legal}</p>
              <p className="text-sm text-taxpay-text">{t.noCode}</p>
              <p className="text-sm text-taxpay-text">{t.applicability}</p>
              <p className="text-sm text-taxpay-text">{language === 'bn' ? 'সোর্স SHA-256:' : 'Source SHA-256:'} <code className="break-all">{V11_HEAD_SOURCE.sourceSha256}</code></p>
            </div>
          </div>
        </div>
      </PublicPageHeader>

      <div className="taxpay-taxpayer-reference">
      <section className="taxpay-office-register-frame">
        <TaxPayOfficeRegisterToolbar
          language={language}
          title={t.registerTitle}
          count={visible.length}
          total={V11_HEAD_SOURCE.records}
          countLabel={t.recordsLabel}
          searchValue={query}
          onSearchChange={(value) => { setQuery(value); setPage(1); }}
          searchLabel={t.search}
          searchPlaceholder={t.searchPlaceholder}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen(open => !open)}
          filterLabel={t.filter}
          activeFilterCount={countActiveTableFilters([group])}
          onDownload={() =>
            downloadTableCsv(
              'Sohojkor_source_payment_heads.csv',
              ['ID', t.group, t.colHead, 'Bangla', t.colCode, t.colStatus],
              visible.map(head => [
                head.id,
                bn ? head.grpBn : head.grpEn,
                head.en,
                head.bn || '',
                `${getVerifiedHeadReferences(head).originalSourceReference} / ${head.code}`,
                isV11HeadReviewBlocked(head) ? t.review : t.notCleared,
              ]),
            )
          }
          downloadLabel={bn ? 'কর খাতের তালিকা CSV ডাউনলোড' : 'Download source heads CSV'}
          downloadDisabled={visible.length === 0}
        />
        <TaxPayOfficeRegisterFilters open={filtersOpen}>
          <label className="taxpayer-transaction-filter" htmlFor="v11-head-group">
            <span>{t.group}</span>
            <UiSelect
              id="v11-head-group"
              value={group}
              onChange={e => { setGroup(e.target.value); setPage(1); }}
              className="!py-2 !text-sm"
            >
              <option value="ALL">{t.all}</option>
              {V11_HEAD_GROUPS.map(name => (
                <option key={name} value={name}>
                  {bn ? (V11_SOURCE_HEADS.find(head => head.grpEn === name)?.grpBn ?? name) : name}
                </option>
              ))}
            </UiSelect>
          </label>
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={t.clearAll}
          onClear={clearFilters}
          filters={[
            ...(query.trim() ? [{ key: 'search', label: (bn ? 'অনুসন্ধান: ' : 'Search: ') + query.trim(), onRemove: () => { setQuery(''); setPage(1); } }] : []),
            ...(group !== 'ALL' ? [{ key: 'group', label: selectedGroupLabel, onRemove: () => { setGroup('ALL'); setPage(1); } }] : []),
          ]}
        />
        <TaxPayDataGrid
          variant="tabular"
          language={language}
          className="!min-w-full table-fixed"
          rows={displayed}
          getRowKey={head => String(head.id)}
          ariaLabel={t.title}
          testId="head-catalogue-table"
          mobileTestId="head-catalogue-mobile-cards"
          emptyLabel={t.noMatch}
          pagination={{
            page: safePage,
            perPage: PER_PAGE,
            total: visible.length,
            onPageChange: setPage,
            alwaysShow: true,
          }}
          columns={[
            {
              key: 'head',
              header: t.colHead,
              headerClassName: 'w-[38%]',
              cellClassName: 'w-[38%] align-top',
              renderCell: head => (
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-normal text-taxpay-muted tabular-nums">ID {head.id} · {bn ? head.grpBn : head.grpEn}</p>
                  <p className="font-semibold text-taxpay-text break-words">{head.en}</p>
                  <p lang="bn" className="font-bengali text-sm text-taxpay-muted break-words">{head.bn || t.missingBn}</p>
                  {head.note && <p className="text-sm text-taxpay-muted break-words">{t.note}: {head.note}</p>}
                </div>
              ),
            },
            {
              key: 'code',
              header: t.colCode,
              headerClassName: 'w-[22%]',
              cellClassName: 'w-[22%] align-top',
              renderCell: head => {
                const refs = getVerifiedHeadReferences(head);
                return <p className="font-mono-plex text-sm font-semibold text-taxpay-text break-words">{refs.originalSourceReference} / {head.code}</p>;
              },
            },
            {
              key: 'law',
              header: t.colLaw,
              headerClassName: 'w-[22%]',
              cellClassName: 'w-[22%] align-top',
              renderCell: head => {
                const refs = getVerifiedHeadReferences(head);
                return (
                  <div className="space-y-1 text-sm text-taxpay-muted break-words">
                    <p><span className="font-semibold text-taxpay-text">{t.oldLaw}:</span> {refs.verifiedOrdinance1984Section ?? t.noLaw}</p>
                    <p><span className="font-semibold text-taxpay-text">{t.newLaw}:</span> {refs.verifiedAct2023Section ?? t.noLaw}</p>
                  </div>
                );
              },
            },
            {
              key: 'status',
              header: t.colStatus,
              headerClassName: 'w-[18%]',
              cellClassName: 'w-[18%] align-top',
              renderCell: head => {
                const blocked = isV11HeadReviewBlocked(head);
                return (
                  <span className={blocked
                    ? 'inline-flex rounded-md border border-taxpay-warning/40 bg-taxpay-warning/10 px-2.5 py-1 text-sm font-semibold text-taxpay-warning'
                    : 'text-sm font-semibold text-taxpay-muted'}>
                    {blocked ? t.review : t.notCleared}
                  </span>
                );
              },
            },
          ]}
        />
      </section>
      </div>
    </PublicPageShell>
  );
};
