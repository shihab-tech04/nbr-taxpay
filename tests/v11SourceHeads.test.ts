import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { classifySourceHeadReference, formatSourceHeadSection, filterV11Heads, getVerifiedHeadReferences, isV11HeadReviewBlocked, V11_HEAD_GROUPS, V11_HEAD_SOURCE, V11_SOURCE_HEADS } from '../src/data/v11SourceHeads.ts';

const baselineBytes = readFileSync(new URL('../reference/v11_original_170_heads_UNVERIFIED.json', import.meta.url));
const baseline = JSON.parse(baselineBytes.toString('utf8'));

test('the original 170 record source snapshot is unchanged and matches the code catalogue', () => {
  assert.equal(createHash('sha256').update(baselineBytes).digest('hex'),'36ee10670f683e085c4a8b7c9ed5c557a4bbcfc52c4eb8700932eecbd5a4b3c2');
  assert.equal(baseline.source_sha256,V11_HEAD_SOURCE.sourceSha256);
  assert.equal(baseline.original_records.length,170);
  assert.deepEqual(V11_SOURCE_HEADS,baseline.original_records);
  assert.deepEqual(V11_SOURCE_HEADS.map(x=>x.id), Array.from({length:170},(_,i)=>i+1));
});
test('preserve disputed identifiers and Bangla gaps verbatim',()=>{
  assert.equal(V11_SOURCE_HEADS[0].codeEn,'16A');
  assert.equal(V11_SOURCE_HEADS[0].en,'Surcharge');
  assert.equal(V11_SOURCE_HEADS[4].codeEn,'19AAAAA');
  assert.equal(V11_SOURCE_HEADS[4].bn,null);
  assert.equal(V11_SOURCE_HEADS[124].codeEn,'74');
  assert.equal(V11_SOURCE_HEADS[124].en,'Tax with return');
  assert.equal(V11_SOURCE_HEADS[149].codeEn,'56(1)(28)');
  assert.equal(V11_SOURCE_HEADS[149].map,'OWNER_REVIEW');
});
test('all seven source groups and liability vs withholding assignment are preserved',()=>{
  assert.equal(V11_HEAD_GROUPS.length,7);
  assert.equal(V11_SOURCE_HEADS.filter(h=>h.journey==='WITHHOLDING').length,127);
  assert.equal(V11_SOURCE_HEADS.filter(h=>h.journey==='LIABILITY').length,43);
});
test('ids 5 and 150 remain blocked for owner/legal review',()=>{
  assert.deepEqual(V11_SOURCE_HEADS.filter(isV11HeadReviewBlocked).map(x=>x.id),[5,150]);
});
test('search returns matching source records but never silently selects an alternative',()=>{
  assert.deepEqual(filterV11Heads('16A').map(x=>x.id).includes(1),true);
  assert.deepEqual(filterV11Heads('সারচার্জ').map(x=>x.id),[1]);
  assert.deepEqual(filterV11Heads('no-such-original-code').map(x=>x.id),[]);
  assert.deepEqual(filterV11Heads('Surcharge','Source Tax').map(x=>x.id),[]);
  assert.equal(filterV11Heads('', 'Source Tax').length,127);
});
test('snapshot provides no invented financial economicCode or legal currency claim',()=>{
  assert.equal(V11_HEAD_SOURCE.legalStatus,'UNVERIFIED');
  assert.equal(V11_HEAD_SOURCE.accountingCodeStatus,'NOT_AVAILABLE');
  assert.equal(V11_SOURCE_HEADS.every(x=>!Object.prototype.hasOwnProperty.call(x,'economicCode')),true);
});

test('legacy prototype code is never silently promoted into statutory crosswalk', () => {
  for (const head of V11_SOURCE_HEADS) {
    const refs = getVerifiedHeadReferences(head);
    assert.equal(refs.originalSourceReference, head.codeEn);
    assert.equal(refs.verifiedOrdinance1984Section, null);
    assert.equal(refs.verifiedAct2023Section, null);
    assert.equal(refs.verifiedAcsEconomicCode, null);
  }
});


test('M-07 renders original section references with Sec. without changing source catalogue',()=>{
  assert.equal(formatSourceHeadSection('74'), 'Sec. 74');
  assert.equal(formatSourceHeadSection('68A'), 'Sec. 68A');
  assert.equal(formatSourceHeadSection('Sec. 74'), 'Sec. 74');
  assert.equal(formatSourceHeadSection('1-1141-0015-0201'), '1-1141-0015-0201');
  assert.equal(formatSourceHeadSection('50.0'), '50.0');
  assert.equal(formatSourceHeadSection('SRO214'), 'SRO214');
  assert.equal(formatSourceHeadSection('UNKNOWN-999'), 'UNKNOWN-999');
  for(const code of ['74','64','68A','68B','63','135','52(1)(a)']) assert.equal(formatSourceHeadSection(code),'Sec. '+code);
  assert.equal(formatSourceHeadSection(undefined),'—');
  for(const preserved of ['Sec. 64','Section 64','ধারা ৬৪','SRO214','SRO215','এসআরও২১৪','1144102','111456','1-1141-0015-0201','SIM-GIFT-001']) {
    assert.equal(formatSourceHeadSection(preserved),preserved);
  }
  assert.equal(V11_SOURCE_HEADS.find(head=>head.id===125)?.codeEn,'74');
  assert.equal(V11_SOURCE_HEADS.find(head=>head.id===125)?.en,'Tax with return');
  assert.equal(getVerifiedHeadReferences(V11_SOURCE_HEADS[124]).verifiedAct2023Section,null);
});

test('catalogue-derived classification covers previously omitted heads and separates source-section vs economic-code context', () => {
  const previouslyOmitted = [
    '50', '50A', '50B', '51', '52AA(1)(1)', '52AA(1)(17)',
    '56(1)(4)', '56(1)(28)', '57', '57A', '73A', '102', '103A',
    '107G', '107H', '107HH', '123(1)', '124(1)', '129B', '137', '158',
    '184C', '19F', '19G',
  ];
  for (const code of previouslyOmitted) {
    const cls = classifySourceHeadReference(code, 'source-section');
    assert.equal(cls.kind, 'source-section', code);
    assert.equal(cls.formatted, 'Sec. ' + code, code);
    assert.equal(cls.isCatalogued, true, code);
    assert.equal(cls.unverifiedLegalStatus, true, code);
  }

  for (const ambiguous of ['64', '102', '135']) {
    const asSection = classifySourceHeadReference(ambiguous, 'source-section');
    assert.equal(asSection.kind, 'source-section');
    assert.equal(asSection.formatted, 'Sec. ' + ambiguous);
    assert.equal(asSection.isCatalogued, true);
    assert.equal(asSection.unverifiedLegalStatus, true);

    const asEconomic = classifySourceHeadReference(ambiguous, 'economic-code');
    assert.equal(asEconomic.kind, 'source-section');
    assert.equal(asEconomic.formatted, ambiguous);
    assert.equal(asEconomic.isCatalogued, true);
    assert.equal(asEconomic.unverifiedLegalStatus, true);
  }

  const accounting = classifySourceHeadReference('1-1141-0015-0201', 'economic-code');
  assert.equal(accounting.kind, 'accounting-code');
  assert.equal(accounting.formatted, '1-1141-0015-0201');
  assert.equal(accounting.isCatalogued, false);
  assert.equal(accounting.unverifiedLegalStatus, true);

  for (const sro of ['SRO214', 'SRO215', 'এসআরও২১৪']) {
    const cls = classifySourceHeadReference(sro, 'source-section');
    assert.equal(cls.kind, 'sro');
    assert.equal(cls.formatted, sro);
    assert.equal(cls.isCatalogued, true);
  }

  for (const floatArtifact of ['50.0', '64.0', '135.0']) {
    const cls = classifySourceHeadReference(floatArtifact, 'source-section');
    assert.equal(cls.kind, 'numeric-artifact');
    assert.equal(cls.formatted, floatArtifact);
    assert.equal(cls.isCatalogued, false);
  }

  const explicit = classifySourceHeadReference('Section 74', 'source-section');
  assert.equal(explicit.kind, 'explicit-section-label');
  assert.equal(explicit.formatted, 'Section 74');
  assert.equal(explicit.isCatalogued, true);

  const bnExplicit = classifySourceHeadReference('ধারা ৬৪', 'source-section');
  assert.equal(bnExplicit.kind, 'explicit-section-label');
  assert.equal(bnExplicit.formatted, 'ধারা ৬৪');

  const unknown = classifySourceHeadReference('UNKNOWN-999', 'source-section');
  assert.equal(unknown.kind, 'unknown');
  assert.equal(unknown.formatted, 'UNKNOWN-999');
  assert.equal(unknown.isCatalogued, false);
  assert.equal(unknown.unverifiedLegalStatus, true);
});

test('Group 24 distinguishes identical raw strings across source-section and economic-code and preserves unknown values', () => {
  for (const code of ['74', '68A', '50', '50A', '51', '57', '52AA(1)(1)']) {
    const asSource = classifySourceHeadReference(code, 'source-section');
    assert.equal(asSource.kind, 'source-section', code);
    assert.equal(asSource.formatted, 'Sec. ' + code, code);
    assert.equal(asSource.isCatalogued, true, code);

    const asEconomic = classifySourceHeadReference(code, 'economic-code');
    assert.equal(asEconomic.kind, 'source-section', code);
    assert.equal(asEconomic.formatted, code, code);
    assert.equal(asEconomic.isCatalogued, true, code);
  }

  for (const invalidOrUnknown of ['99999', '123ABC']) {
    const asSource = classifySourceHeadReference(invalidOrUnknown, 'source-section');
    assert.equal(asSource.kind, 'unknown', invalidOrUnknown);
    assert.equal(asSource.formatted, invalidOrUnknown, invalidOrUnknown);
    assert.equal(asSource.isCatalogued, false, invalidOrUnknown);

    const asEconomic = classifySourceHeadReference(invalidOrUnknown, 'economic-code');
    assert.equal(asEconomic.kind, 'unknown', invalidOrUnknown);
    assert.equal(asEconomic.formatted, invalidOrUnknown, invalidOrUnknown);
    assert.equal(asEconomic.isCatalogued, false, invalidOrUnknown);
  }
});

test('Group 24 normalizes explicit Sec./Section/ধারা labels without double-prefixing while preserving raw evidence and caller contexts', () => {
  const cases: ReadonlyArray<readonly [string, string, boolean]> = [
    ['Sec.74', 'Sec. 74', true],
    ['Sec.  68A', 'Sec. 68A', true],
    ['sec. 68a', 'Sec. 68A', true],
    ['Sec. Sec. 74', 'Sec. 74', true],
    ['Section  64', 'Section 64', true],
    ['Section 52(1)(a)', 'Section 52(1)(a)', true],
    ['ধারা  ৬৪', 'ধারা ৬৪', true],
    ['Sec. 99999', 'Sec. 99999', false],
  ];
  for (const [input, expected, expectedCatalogued] of cases) {
    const cls = classifySourceHeadReference(input, 'source-section');
    assert.equal(cls.kind, 'explicit-section-label', input);
    assert.equal(cls.raw, input.trim(), input);
    assert.equal(cls.formatted, expected, input);
    assert.equal(cls.isCatalogued, expectedCatalogued, input);
    assert.equal(formatSourceHeadSection(input, 'source-section'), expected, input);
  }

  // Caller-level verification: CertificatesView summary table formats economicCode in economic-code context.
  const certificates = readFileSync('src/components/screens/CertificatesView.tsx', 'utf8');
  assert.doesNotMatch(certificates, /<small className="block">\{row\.economicCode\}<\/small>/);
  assert.match(certificates, /formatSourceHeadSection\(row\.economicCode,\s*'economic-code'\)/);

  // Gift Tax Donor & Donee lookup cards surface automatic taxpayer classification (Group 31).
  const giftModal = readFileSync('src/components/screens/GiftTaxEntryModal.tsx', 'utf8');
  assert.match(giftModal, /classification=\{demoTaxpayerCardClassificationLabel\(match\.tin,\s*language\)\}/);
});
