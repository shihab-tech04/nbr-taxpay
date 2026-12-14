import React, { useRef, useState } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { GLOSSARY_TERMS } from '../../data/glossaryData';
import { useTaxState } from '../../services/taxState';
import { PublicPageHeader, PublicPageShell } from '../layout/PublicShellShared';
import { UiButton, UiInput, UiSelect } from '../ui/Controls';
import { TaxPayActiveFilterChips } from '../ui/TaxPayDataTable';
import '../../styles/public-guide-p3.css';

const COPY = {
  en: {
    eyebrow: 'User guide · Reference',
    title: 'Payment terms',
    description: 'Plain-language meanings for terms used in this service. Check NBR publications for current legal requirements.',
    back: 'Back to user guide',
    search: 'Search terms',
    searchPlaceholder: 'Search in English or Bangla',
    category: 'Topic',
    all: 'All topics',
    noResults: 'No terms match this search. Try another word or clear the search.',
    clearAll: 'Clear filters',
    categories: {
      IDENTITY: 'Taxpayer identity',
      TAX: 'Tax terms',
      PAYMENT: 'Payment services',
      RECORD: 'Records and status',
      PROCESS: 'Other processes'
    }
  },
  bn: {
    eyebrow: 'ব্যবহার নির্দেশিকা · শব্দকোষ',
    title: 'কর ও পেমেন্টের শব্দ',
    description: 'এই সেবায় ব্যবহৃত শব্দের সহজ অর্থ। বর্তমান আইনি শর্ত এনবিআরের প্রকাশনায় যাচাই করুন।',
    back: 'নির্দেশিকায় ফিরুন',
    search: 'শব্দ খুঁজুন',
    searchPlaceholder: 'বাংলা বা ইংরেজিতে খুঁজুন',
    category: 'বিষয়',
    all: 'সব বিষয়',
    noResults: 'এই অনুসন্ধানে কোনো শব্দ মেলেনি। অন্য শব্দ লিখুন বা অনুসন্ধান মুছুন।',
    clearAll: 'সব ফিল্টার মুছুন',
    categories: {
      IDENTITY: 'করদাতার পরিচয়',
      TAX: 'কর বিষয়ক শব্দ',
      PAYMENT: 'পেমেন্ট সেবা',
      RECORD: 'রেকর্ড ও অবস্থা',
      PROCESS: 'অন্যান্য প্রক্রিয়া'
    }
  }
} as const;

type Category = keyof typeof COPY.en.categories;
const CATEGORIES = Object.keys(COPY.en.categories) as Category[];

export const GlossaryView: React.FC = () => {
  const { language, navigate } = useTaxState();
  const bn = language === 'bn';
  const copy = COPY[bn ? 'bn' : 'en'];
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [catFilter, setCatFilter] = useState<'ALL' | Category>('ALL');
  const resetFilters = () => {
    setSearch('');
    setCatFilter('ALL');
    searchRef.current?.focus();
  };
  const query = search.trim().toLocaleLowerCase();

  const filtered = GLOSSARY_TERMS.filter(term => {
    const matchCategory = catFilter === 'ALL' || term.category === catFilter;
    const matchSearch = !query || [
      term.termEn, term.termBn, term.acronym || '', term.definitionEn, term.definitionBn
    ].some(value => value.toLocaleLowerCase().includes(query));
    return matchCategory && matchSearch;
  });

  const activeChips = [
    ...(query ? [{ key: 'search', label: (bn ? 'অনুসন্ধান: ' : 'Search: ') + search.trim(), accessibleLabel: bn ? 'অনুসন্ধান ফিল্টার সরান' : 'Remove search filter', onRemove: () => setSearch('') }] : []),
    ...(catFilter !== 'ALL' ? [{ key: 'category', label: copy.categories[catFilter], onRemove: () => setCatFilter('ALL') }] : []),
  ];

  return (
    <PublicPageShell as="section" className={'public-glossary ' + (bn ? 'font-bengali' : '')} aria-labelledby="public-glossary-title">
      <PublicPageHeader
        eyebrow={copy.eyebrow}
        titleId="public-glossary-title"
        title={copy.title}
        description={copy.description}
        actions={
          <UiButton
            variant="outline"
            onClick={() => navigate('user_guide')}
            className="px-3.5 !text-sm !text-taxpay-dark"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {copy.back}
          </UiButton>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_14rem]">
          <div className="space-y-1.5">
            <label htmlFor="public-glossary-search" className="block text-sm font-semibold text-taxpay-text">{copy.search}</label>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-taxpay-border bg-white px-3.5 transition focus-within:ring-2 focus-within:ring-taxpay-primary">
              <Search className="size-[18px] shrink-0 text-taxpay-muted" aria-hidden="true" />
              <UiInput
                ref={searchRef}
                id="public-glossary-search"
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder={copy.searchPlaceholder}
                autoComplete="off"
                className="!min-h-0 !border-0 !bg-transparent !p-0 min-w-0 flex-1 text-base text-taxpay-text outline-none focus-visible:!outline-none placeholder:text-taxpay-muted"
              />
              {search && (
                <UiButton
                  variant="quiet"
                  aria-label={bn ? 'অনুসন্ধান মুছুন' : 'Clear search'}
                  className="!min-h-8 !size-8 shrink-0 !p-0 !text-taxpay-muted"
                  onClick={() => { setSearch(''); searchRef.current?.focus(); }}
                >
                  <X className="size-4" aria-hidden="true" />
                </UiButton>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="public-glossary-topic" className="block text-sm font-semibold text-taxpay-text">{copy.category}</label>
            <UiSelect
              id="public-glossary-topic"
              value={catFilter}
              onChange={event => setCatFilter(event.target.value as 'ALL' | Category)}
              className="rounded-xl !text-sm"
            >
              <option value="ALL">{copy.all}</option>
              {CATEGORIES.map(category => <option key={category} value={category}>{copy.categories[category]}</option>)}
            </UiSelect>
          </div>
        </div>
      </PublicPageHeader>

      <section className="rounded-[20px] border border-taxpay-border bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p role={filtered.length ? 'status' : undefined} className="text-sm font-semibold text-taxpay-muted tabular-nums">
            {bn
              ? `${new Intl.NumberFormat('bn-BD').format(filtered.length)}টি শব্দ`
              : `${filtered.length} ${filtered.length === 1 ? 'term' : 'terms'}`}
          </p>
        </div>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={copy.clearAll}
          onClear={resetFilters}
          filters={activeChips}
        />
        {filtered.length ? (
          <div className="public-glossary-terms mt-3" aria-live="polite">
            {filtered.map(term => (
              <article className="public-glossary-term" key={term.termEn}>
                <div className="public-glossary-term-head">
                  <div className="public-glossary-term-name">
                    <h2>{term.termEn}</h2>
                    {term.acronym && <span className="rounded-md bg-taxpay-light px-2 py-0.5 text-sm font-semibold text-taxpay-dark">{term.acronym}</span>}
                  </div>
                  <span className="rounded-md bg-taxpay-surface-subtle px-2.5 py-1 text-sm font-semibold text-taxpay-text">{copy.categories[term.category]}</span>
                </div>
                <p className="public-glossary-term-bn">{term.termBn}</p>
                <p className="public-glossary-definition">{bn ? term.definitionBn : term.definitionEn}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="public-glossary-empty">
            <p role="status">{copy.noResults}</p>
            {activeChips.length === 0 && (
              <UiButton
                variant="outline"
                onClick={resetFilters}
                className="mt-3 !text-sm"
              >
                {copy.clearAll}
              </UiButton>
            )}
          </div>
        )}
      </section>
    </PublicPageShell>
  );
};
