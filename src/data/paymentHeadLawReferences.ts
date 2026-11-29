import type { Language } from '../types/tax';

/** Informational references only. Never use these to determine eligibility, rates,
 * accounting codes, assessment-year applicability, or authorization.
 * The v11 catalogue retains its UNVERIFIED legal status. A reference is displayed
 * only when both immutable source head ID and source code match the reviewed entry.
 * Verified against Laws of Bangladesh, Income Tax Act 2023, as published on
 * 2026-11-30 (including displayed 2026 amendments). Descriptions are paraphrases.
 */
type LawReference = Readonly<{
  sourceCode: string;
  section: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  sourceUrl: string;
}>;
const advanceChapter = 'https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2353.html';
const residentChapter = 'https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html';
const references: Readonly<Record<number, LawReference>> = Object.freeze({
  8: {sourceCode:'50',section:'86',titleEn:'Withholding on employment income',titleBn:'চাকরির আয় থেকে উৎসে কর কর্তন',descriptionEn:'The person responsible for employment payments deducts tax based on the applicable average rate on estimated employment income.',descriptionBn:'চাকরির অর্থ পরিশোধের দায়িত্বপ্রাপ্ত ব্যক্তি প্রাক্কলিত চাকরির আয়ের ওপর প্রযোজ্য গড় হারে কর কর্তন করেন।',sourceUrl:residentChapter},
  10: {sourceCode:'50B',section:'87',titleEn:'Withholding on members of Parliament’s remuneration',titleBn:'সংসদ সদস্যদের সম্মানী থেকে কর কর্তন',descriptionEn:'Tax is deducted when remuneration is paid to a member of Parliament, under the applicable rules.',descriptionBn:'সংসদ সদস্যকে সম্মানী পরিশোধের সময় প্রযোজ্য বিধান অনুযায়ী কর কর্তন করা হয়।',sourceUrl:residentChapter},
  75: {sourceCode:'53F',section:'102',titleEn:'Withholding on deposit interest or profit',titleBn:'আমানতের সুদ বা মুনাফা থেকে কর কর্তন',descriptionEn:'The person responsible for paying qualifying deposit interest or profit deducts tax at credit or payment, whichever occurs first, subject to statutory conditions.',descriptionBn:'যোগ্য আমানতের সুদ বা মুনাফা হিসাবে জমা বা পরিশোধের মধ্যে যেটি আগে ঘটে, সে সময় বিধানসাপেক্ষে কর কর্তন করা হয়।',sourceUrl:'https://bdlaws.minlaw.gov.bd/act-print-1429/section-print-51932.html'},
  121: {sourceCode:'64',section:'154–155',titleEn:'Advance tax: liability and payment timing',titleBn:'অগ্রিম করের দায় ও পরিশোধের সময়',descriptionEn:'Eligible taxpayers pay advance tax during the financial year. The law sets calculation and instalment rules, subject to exceptions.',descriptionBn:'প্রযোজ্য করদাতারা অর্থবছরে অগ্রিম কর পরিশোধ করেন। ব্যতিক্রমসাপেক্ষে আইনে হিসাব ও কিস্তির নিয়ম নির্ধারিত আছে।',sourceUrl:advanceChapter},
  122: {sourceCode:'68A',section:'152',titleEn:'Advance tax on cigarette manufacturers',titleBn:'সিগারেট প্রস্তুতকারকের অগ্রিম কর',descriptionEn:'Cigarette manufacturers pay monthly advance tax on net sales, with adjustment against quarterly advance-tax instalments.',descriptionBn:'সিগারেট প্রস্তুতকারক নিট বিক্রয়ের ওপর মাসিক অগ্রিম কর পরিশোধ করেন, যা ত্রৈমাসিক অগ্রিম করের কিস্তির সঙ্গে সমন্বয়যোগ্য।',sourceUrl:advanceChapter},
  123: {sourceCode:'68B',section:'153',titleEn:'Advance tax on motor vehicle owners',titleBn:'মোটরযান মালিকদের অগ্রিম কর',descriptionEn:'The law provides for advance income tax from motor vehicle owners, including collection at registration or fitness renewal, subject to exceptions.',descriptionBn:'ব্যতিক্রমসাপেক্ষে মোটরযান মালিকদের অগ্রিম আয়কর, নিবন্ধন বা ফিটনেস নবায়নের সময় সংগ্রহের বিধান রয়েছে।',sourceUrl:advanceChapter},
  125: {sourceCode:'74',section:'173–174',titleEn:'Tax with return and late returns',titleBn:'রিটার্নের সঙ্গে কর পরিশোধ ও বিলম্ব রিটার্ন',descriptionEn:'Tax due must be paid by the time the required return is filed. Separate rules govern late returns.',descriptionBn:'বাধ্যতামূলক রিটার্ন দাখিলের সময়ের মধ্যে প্রদেয় কর পরিশোধ করতে হয়। বিলম্ব রিটার্নের জন্য পৃথক বিধান রয়েছে।',sourceUrl:'https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2355.html'},
});
const banglaDigits = (value: string) => value.replace(/[0-9]/g, digit => '০১২৩৪৫৬৭৮৯'[Number(digit)]);
export function getPaymentHeadLawReference(headId:number, sourceCode:string, language:Language) {
  const reference = references[headId];
  if (!reference || reference.sourceCode !== sourceCode) return null;
  const bn = language === 'bn';
  return Object.freeze({
    section: bn ? banglaDigits(reference.section) : reference.section,
    title: bn ? reference.titleBn : reference.titleEn,
    description: bn ? reference.descriptionBn : reference.descriptionEn,
    sourceUrl: reference.sourceUrl,
  });
}
