/**
 * Official domain configuration constants used across tax payment and ledger screens.
 * Separated from mock/demo fixtures so production components do not import mockData.
 */
export const ASSESSMENT_YEARS: string[] = [
  '2025-2026',
  '2024-2025',
  '2023-2024',
  '2022-2023',
  '2021-2022',
];

export const TRAVEL_TAX_RATES = [
  {
    route: 'By air to North America, South America, Europe, Africa, Australia, New Zealand, China, Japan, Hong Kong, North Korea, Vietnam, Laos, Cambodia or Taiwan',
    routeBn: 'আকাশ পথে উত্তর আমেরিকা, দক্ষিণ আমেরিকা, ইউরোপ, আফ্রিকা, অস্ট্রেলিয়া, নিউজিল্যান্ড, চীন, জাপান, হংকং, উত্তর কোরিয়া, ভিয়েতনাম, লাওস, কম্বোডিয়া বা তাইওয়ান',
    amount: 6000,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'SOURCE NOT IN INPUTS / LEGAL VALIDITY UNVERIFIED (ILLUSTRATIVE DEMO)',
  },
  {
    route: 'By air to a SAARC country',
    routeBn: 'আকাশ পথে সার্কভুক্ত কোনো দেশে',
    amount: 2000,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'SOURCE NOT IN INPUTS / LEGAL VALIDITY UNVERIFIED (ILLUSTRATIVE DEMO)',
  },
  {
    route: 'By air to any other country',
    routeBn: 'আকাশ পথে অন্য কোনো দেশে',
    amount: 4000,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'SOURCE NOT IN INPUTS / LEGAL VALIDITY UNVERIFIED (ILLUSTRATIVE DEMO)',
  },
  {
    route: 'By air within Bangladesh',
    routeBn: 'আকাশ পথে দেশের অভ্যন্তরে',
    amount: 200,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'Simulation rate from the supplied NBR v11 HTML',
  },
  {
    route: 'By land to any country',
    routeBn: 'স্থল পথে যেকোনো দেশে',
    amount: 1000,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'SOURCE NOT IN INPUTS / LEGAL VALIDITY UNVERIFIED (ILLUSTRATIVE DEMO)',
  },
  {
    route: 'By water to any country',
    routeBn: 'জল পথে যেকোনো দেশে',
    amount: 1000,
    statutoryRef: 'Section 3, Travel Tax Act 2003 (S.R.O. 2023)',
    statusNote: 'SOURCE NOT IN INPUTS / LEGAL VALIDITY UNVERIFIED (ILLUSTRATIVE DEMO)',
  },
];
