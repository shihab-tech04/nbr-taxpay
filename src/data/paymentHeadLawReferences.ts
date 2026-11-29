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
// Related provisions are verified as statutory text, not an approved ACS crosswalk.
// General rules (e.g. sections 90 and 119) do not establish a specific rate or eligibility.
const relatedGroups = [
  {
    "heads": [
      [
        9,
        "50A"
      ]
    ],
    "section": "107",
    "titleEn": "Bangladesh Bank bill discount",
    "titleBn": "বাংলাদেশ ব্যাংক বিলের ছাড়",
    "descriptionEn": "Tax is deducted on qualifying payments of bill discounts.",
    "descriptionBn": "বিলের ছাড় বাবদ প্রযোজ্য অর্থ পরিশোধে কর কর্তন করা হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        11,
        "51"
      ]
    ],
    "section": "106",
    "titleEn": "Interest or discount on securities",
    "titleBn": "সিকিউরিটিজের সুদ বা ছাড়",
    "descriptionEn": "Withholding applies to qualifying securities payments.",
    "descriptionBn": "প্রযোজ্য সিকিউরিটিজের অর্থ পরিশোধে উৎসে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        12,
        "52(1)(a)"
      ],
      [
        13,
        "52(1)(b)"
      ],
      [
        14,
        "52(1)(c)"
      ],
      [
        15,
        "52(1)(d)"
      ]
    ],
    "section": "89",
    "titleEn": "Payments to contractors and suppliers",
    "titleBn": "ঠিকাদার ও সরবরাহকারীদের অর্থ পরিশোধ",
    "descriptionEn": "Qualifying contracts, supplies, production and packaging payments are subject to withholding.",
    "descriptionBn": "প্রযোজ্য চুক্তি, সরবরাহ, উৎপাদন ও প্যাকেজিংয়ের অর্থ পরিশোধে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        16,
        "52A"
      ],
      [
        154,
        "52A(1)"
      ]
    ],
    "section": "91",
    "titleEn": "Payments for intangible property",
    "titleBn": "স্পর্শাতীত সম্পত্তির জন্য অর্থ পরিশোধ",
    "descriptionEn": "Qualifying royalty, licence and intellectual-property payments are subject to withholding.",
    "descriptionBn": "প্রযোজ্য রয়্যালটি, লাইসেন্স ও মেধাসত্ত্বের অর্থে উৎসে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        17,
        "52AA(1)(1)"
      ],
      [
        18,
        "52AA(1)(2)"
      ],
      [
        19,
        "52AA(1)(3)(i)"
      ],
      [
        20,
        "52AA(1)(3)(ii)"
      ],
      [
        21,
        "52AA(1)(3)(iii)"
      ],
      [
        22,
        "52AA(1)(3)(iv)"
      ],
      [
        23,
        "52AA(1)(3)(v)"
      ],
      [
        24,
        "52AA(1)(3)(vi)"
      ],
      [
        25,
        "52AA(1)(3)(vii)"
      ],
      [
        26,
        "52AA(1)(3)(viii)"
      ],
      [
        27,
        "52AA(1)(3)(ix)"
      ],
      [
        28,
        "52AA(1)(3)(x)"
      ],
      [
        29,
        "52AA(1)(3)(xi)"
      ],
      [
        30,
        "52AA(1)(4)"
      ],
      [
        34,
        "52AA(1)(8)"
      ],
      [
        35,
        "52AA(1)(9)"
      ],
      [
        36,
        "52AA(1)(10)"
      ],
      [
        37,
        "52AA(1)(11)"
      ],
      [
        38,
        "52AA(1)(12)"
      ],
      [
        39,
        "52AA(1)(13)"
      ],
      [
        155,
        "52AA(1)(2)(i)"
      ],
      [
        156,
        "52AA(1)(2)(ii)"
      ],
      [
        157,
        "52AA(1)(2)(iii)"
      ],
      [
        158,
        "52AA(1)(13)(i)"
      ],
      [
        159,
        "52AA(1)(13)(ii)"
      ],
      [
        160,
        "52AA(1)(15)"
      ]
    ],
    "section": "90",
    "titleEn": "Payments for services",
    "titleBn": "সেবার জন্য অর্থ পরিশোধ",
    "descriptionEn": "This general provision covers qualifying service payments to residents by specified persons; check the current rules for the particular service.",
    "descriptionBn": "নির্দিষ্ট ব্যক্তি কর্তৃক নিবাসীকে প্রযোজ্য সেবার মূল্য পরিশোধের সাধারণ বিধান; নির্দিষ্ট সেবার বর্তমান নিয়ম যাচাই করুন।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        44,
        "52C"
      ]
    ],
    "section": "111",
    "titleEn": "Compensation for acquired property",
    "titleBn": "সম্পত্তি অধিগ্রহণের ক্ষতিপূরণ",
    "descriptionEn": "Tax is withheld from qualifying acquisition compensation.",
    "descriptionBn": "প্রযোজ্য অধিগ্রহণ ক্ষতিপূরণ হতে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        45,
        "52D"
      ]
    ],
    "section": "105",
    "titleEn": "Profit from savings instruments",
    "titleBn": "সঞ্চয়পত্রের মুনাফা",
    "descriptionEn": "Withholding on savings-certificate profit is subject to statutory exemptions.",
    "descriptionBn": "আইনে নির্ধারিত অব্যাহতি সাপেক্ষে সঞ্চয়পত্রের মুনাফায় কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        46,
        "52DD"
      ]
    ],
    "section": "88",
    "titleEn": "Worker participation and welfare funds",
    "titleBn": "শ্রমিক অংশগ্রহণ ও কল্যাণ তহবিল",
    "descriptionEn": "The section addresses tax withholding on qualifying fund benefits.",
    "descriptionBn": "প্রযোজ্য তহবিলের সুবিধা পরিশোধে উৎসে কর কর্তনের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        48,
        "52I"
      ]
    ],
    "section": "96",
    "titleEn": "Letter-of-credit commission",
    "titleBn": "ঋণপত্রের কমিশন",
    "descriptionEn": "The section provides for deduction on import letter-of-credit commissions.",
    "descriptionBn": "আমদানি ঋণপত্রের কমিশন থেকে কর কর্তনের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        49,
        "52JJ"
      ]
    ],
    "section": "95",
    "titleEn": "Passenger ticket commission",
    "titleBn": "যাত্রী টিকিটের কমিশন",
    "descriptionEn": "This provision addresses withholding or collection on ticket-related commission and benefits.",
    "descriptionBn": "টিকিট সংশ্লিষ্ট কমিশন ও সুবিধায় কর কর্তন বা সংগ্রহের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        53,
        "52P"
      ]
    ],
    "section": "110",
    "titleEn": "Venue hire payments",
    "titleBn": "অনুষ্ঠানস্থল ভাড়ার অর্থ",
    "descriptionEn": "Specified venue-hire payments are subject to withholding.",
    "descriptionBn": "নির্দিষ্ট অনুষ্ঠানস্থল ভাড়ার পরিশোধে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        54,
        "52Q"
      ]
    ],
    "section": "124",
    "titleEn": "Certain income remitted from abroad",
    "titleBn": "বিদেশ থেকে প্রেরিত নির্দিষ্ট আয়",
    "descriptionEn": "Qualifying foreign remittances for services or revenue sharing may be subject to deduction.",
    "descriptionBn": "সেবা বা রেভিনিউ শেয়ারিং বাবদ বিদেশ থেকে প্রেরিত প্রযোজ্য আয়ে কর কর্তন হতে পারে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-print-1429.html"
  },
  {
    "heads": [
      [
        55,
        "52R"
      ]
    ],
    "section": "108",
    "titleEn": "International telephone calls",
    "titleBn": "আন্তর্জাতিক ফোন কল",
    "descriptionEn": "Withholding provisions address qualifying international-call payments.",
    "descriptionBn": "আন্তর্জাতিক ফোন কলের প্রযোজ্য অর্থে কর কর্তনের বিধান রয়েছে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        57,
        "52U"
      ]
    ],
    "section": "97",
    "titleEn": "Local letter-of-credit financing",
    "titleBn": "স্থানীয় ঋণপত্রের অর্থায়ন",
    "descriptionEn": "Qualifying local purchase financing is subject to tax deduction.",
    "descriptionBn": "স্থানীয় ক্রয়ের প্রযোজ্য অর্থায়নে কর কর্তনের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        59,
        "53"
      ]
    ],
    "section": "120",
    "titleEn": "Tax collected from importers",
    "titleBn": "আমদানিকারকদের থেকে কর সংগ্রহ",
    "descriptionEn": "Customs collects tax on qualifying imports.",
    "descriptionBn": "প্রযোজ্য আমদানিতে কাস্টমস কর সংগ্রহ করে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2351.html"
  },
  {
    "heads": [
      [
        60,
        "53A"
      ]
    ],
    "section": "109",
    "titleEn": "Withholding from rent",
    "titleBn": "ভাড়া থেকে উৎসে কর কর্তন",
    "descriptionEn": "Qualifying rental payments are subject to withholding.",
    "descriptionBn": "প্রযোজ্য ভাড়া পরিশোধে উৎসে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        62,
        "53B"
      ]
    ],
    "section": "121",
    "titleEn": "Manpower export",
    "titleBn": "জনশক্তি রপ্তানি",
    "descriptionEn": "The provision addresses tax collection on manpower export.",
    "descriptionBn": "জনশক্তি রপ্তানিতে কর সংগ্রহের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2351.html"
  },
  {
    "heads": [
      [
        66,
        "53C"
      ]
    ],
    "section": "133",
    "titleEn": "Public auction sales",
    "titleBn": "প্রকাশ্য নিলামে বিক্রয়",
    "descriptionEn": "Qualifying auction sales are subject to collection before transfer, with statutory exceptions.",
    "descriptionBn": "আইনি ব্যতিক্রম সাপেক্ষে নিলামে বিক্রয়ের স্বত্ব হস্তান্তরের আগে কর সংগ্রহ হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-print-1429.html"
  },
  {
    "heads": [
      [
        68,
        "53D(1)"
      ],
      [
        69,
        "53D(2)"
      ]
    ],
    "section": "93",
    "titleEn": "Film, broadcast and performance payments",
    "titleBn": "চলচ্চিত্র, সম্প্রচার ও অভিনয়ের অর্থ",
    "descriptionEn": "Qualifying programme purchases and performance payments attract withholding.",
    "descriptionBn": "প্রযোজ্য অনুষ্ঠান ক্রয় ও অভিনয়ের অর্থে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        70,
        "53DDD"
      ]
    ],
    "section": "112",
    "titleEn": "Export cash subsidy",
    "titleBn": "রপ্তানি নগদ ভর্তুকি",
    "descriptionEn": "The section addresses deduction from export cash subsidies.",
    "descriptionBn": "রপ্তানির নগদ ভর্তুকি থেকে কর কর্তনের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1718/act-chapter-print-2808.html"
  },
  {
    "heads": [
      [
        71,
        "53E(1)"
      ],
      [
        72,
        "53E(2)"
      ],
      [
        73,
        "53E(3)"
      ]
    ],
    "section": "94",
    "titleEn": "Commission, discounts and incentives",
    "titleBn": "কমিশন, ছাড় ও প্রণোদনা",
    "descriptionEn": "Specified marketing, distribution and commission payments attract withholding or collection.",
    "descriptionBn": "নির্দিষ্ট বিপণন, বিতরণ ও কমিশনের অর্থে কর কর্তন বা সংগ্রহ হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        77,
        "53G"
      ]
    ],
    "section": "100",
    "titleEn": "Insurance commission",
    "titleBn": "বিমা কমিশন",
    "descriptionEn": "Qualifying insurance business remuneration is subject to withholding.",
    "descriptionBn": "বিমা ব্যবসার প্রযোজ্য পারিশ্রমিকে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        78,
        "53GG"
      ]
    ],
    "section": "101",
    "titleEn": "General-insurance surveyors",
    "titleBn": "সাধারণ বিমা জরিপকারী",
    "descriptionEn": "The provision addresses tax deduction from surveyors' fees.",
    "descriptionBn": "জরিপকারীদের ফি থেকে কর কর্তনের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        79,
        "53H"
      ]
    ],
    "section": "125",
    "titleEn": "Transfer of property",
    "titleBn": "সম্পত্তি হস্তান্তর",
    "descriptionEn": "Qualifying property transfers require tax payment before registration.",
    "descriptionBn": "প্রযোজ্য সম্পত্তি হস্তান্তরে নিবন্ধনের আগে কর পরিশোধ প্রয়োজন।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1725/act-chapter-print-2816.html"
  },
  {
    "heads": [
      [
        83,
        "53K"
      ]
    ],
    "section": "92",
    "titleEn": "Media advertising income",
    "titleBn": "প্রচারমাধ্যমের বিজ্ঞাপন আয়",
    "descriptionEn": "Specified advertising and publicity payments are subject to deduction.",
    "descriptionBn": "নির্দিষ্ট বিজ্ঞাপন ও প্রচারের অর্থ থেকে কর কর্তন হয়।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-chapter-print-2349.html"
  },
  {
    "heads": [
      [
        89,
        "55"
      ]
    ],
    "section": "118",
    "titleEn": "Lottery and similar winnings",
    "titleBn": "লটারি ও অনুরূপ পুরস্কার",
    "descriptionEn": "The provision requires withholding from qualifying winnings.",
    "descriptionBn": "প্রযোজ্য বিজয়লব্ধ অর্থ থেকে কর কর্তনের বিধান রয়েছে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1725/act-chapter-print-2816.html"
  },
  {
    "heads": [
      [
        90,
        "56(1)(1)"
      ],
      [
        91,
        "56(1)(2)"
      ],
      [
        92,
        "56(1)(3)"
      ],
      [
        93,
        "56(1)(4)"
      ],
      [
        94,
        "56(1)(5)"
      ],
      [
        95,
        "56(1)(6)"
      ],
      [
        96,
        "56(1)(7)"
      ],
      [
        97,
        "56(1)(8)"
      ],
      [
        98,
        "56(1)(9)"
      ],
      [
        99,
        "56(1)(10)"
      ],
      [
        100,
        "56(1)(11)"
      ],
      [
        101,
        "56(1)(12)"
      ],
      [
        102,
        "56(1)(13)"
      ],
      [
        104,
        "56(1)(15)"
      ],
      [
        105,
        "56(1)(16)"
      ],
      [
        106,
        "56(1)(17)"
      ],
      [
        107,
        "56(1)(18)"
      ],
      [
        108,
        "56(1)(19)"
      ],
      [
        109,
        "56(1)(20)"
      ],
      [
        110,
        "56(1)(21)"
      ],
      [
        111,
        "56(1)(22)"
      ],
      [
        112,
        "56(1)(23)"
      ],
      [
        113,
        "56(1)(24)"
      ],
      [
        114,
        "56(1)(24)(A)"
      ],
      [
        115,
        "56(1)(25)"
      ],
      [
        116,
        "56(1)(26)"
      ],
      [
        117,
        "56(1)(27)"
      ]
    ],
    "section": "119",
    "titleEn": "Taxable payments to non-residents",
    "titleBn": "অনিবাসীদের করযোগ্য অর্থ পরিশোধ",
    "descriptionEn": "General rule for taxable payments to non-residents. Special provisions, treaties and exemption certificates may affect applicability; verify the specific transaction.",
    "descriptionBn": "অনিবাসীকে করযোগ্য অর্থ পরিশোধের সাধারণ বিধান। বিশেষ বিধান, চুক্তি ও অব্যাহতি সনদ প্রযোজ্যতা পরিবর্তন করতে পারে; নির্দিষ্ট লেনদেন যাচাই করুন।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-print-1429/section-print-51949.html"
  },
  {
    "heads": [
      [
        131,
        "123(1)"
      ]
    ],
    "section": "267",
    "titleEn": "Failure to maintain accounts",
    "titleBn": "হিসাব সংরক্ষণে ব্যর্থতা",
    "descriptionEn": "The provision permits penalties for specified accounting obligations not met without reasonable cause.",
    "descriptionBn": "যুক্তিসঙ্গত কারণ ব্যতীত নির্দিষ্ট হিসাব সংরক্ষণের বাধ্যবাধকতা না মানলে জরিমানা আরোপের বিধান।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-part-print-555.html"
  },
  {
    "heads": [
      [
        133,
        "124(1)"
      ]
    ],
    "section": "266",
    "titleEn": "Failure to file returns",
    "titleBn": "রিটার্ন দাখিলে ব্যর্থতা",
    "descriptionEn": "A penalty may be imposed for failure to submit required returns without reasonable cause.",
    "descriptionBn": "যুক্তিসঙ্গত কারণ ব্যতীত বাধ্যতামূলক রিটার্ন দাখিলে ব্যর্থ হলে জরিমানা আরোপ করা যেতে পারে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-part-print-555.html"
  },
  {
    "heads": [
      [
        140,
        "126"
      ]
    ],
    "section": "270",
    "titleEn": "Failure to comply with notice",
    "titleBn": "নোটিশ অমান্য",
    "descriptionEn": "Non-compliance with specified notices without reasonable cause may attract a penalty.",
    "descriptionBn": "যুক্তিসঙ্গত কারণ ব্যতীত নির্দিষ্ট নোটিশ অমান্য করলে জরিমানা হতে পারে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-part-print-555.html"
  },
  {
    "heads": [
      [
        141,
        "127"
      ]
    ],
    "section": "271",
    "titleEn": "Failure to pay admitted tax liability",
    "titleBn": "স্বীকৃত করদায় পরিশোধে ব্যর্থতা",
    "descriptionEn": "A penalty may apply when admitted tax remains unpaid.",
    "descriptionBn": "স্বীকৃত করদায় অপরিশোধিত থাকলে জরিমানা হতে পারে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-part-print-555.html"
  },
  {
    "heads": [
      [
        145,
        "135"
      ]
    ],
    "section": "214",
    "titleEn": "Notice of demand",
    "titleBn": "দাবির নোটিশ",
    "descriptionEn": "The tax authority issues a demand notice stating tax due, deadline and method of payment.",
    "descriptionBn": "কর কর্তৃপক্ষ প্রদেয় কর, সময়সীমা ও পরিশোধ পদ্ধতি উল্লেখ করে দাবির নোটিশ জারি করে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1429/act-part-print-550.html"
  },
  {
    "heads": [
      [
        164,
        "53F(1)(1)"
      ],
      [
        165,
        "53F(1)(2)"
      ],
      [
        166,
        "53F(1)(3)"
      ],
      [
        167,
        "53F(1)(4)"
      ]
    ],
    "section": "102",
    "titleEn": "Deposit interest or profit",
    "titleBn": "আমানতের সুদ বা মুনাফা",
    "descriptionEn": "Tax deduction on qualifying deposit interest or profit depends on the recipient category and statutory exceptions.",
    "descriptionBn": "প্রযোজ্য আমানতের সুদ বা মুনাফার কর কর্তন প্রাপকের ধরন ও আইনি ব্যতিক্রমের ওপর নির্ভর করে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-print-1429/section-print-51932.html"
  },
  {
    "heads": [
      [
        169,
        "53Q(1)"
      ]
    ],
    "section": "138",
    "titleEn": "Commercial motor vehicles",
    "titleBn": "বাণিজ্যিক মোটরযান",
    "descriptionEn": "The amended provision addresses collection in connection with commercial vehicle registration and fitness renewal.",
    "descriptionBn": "সংশোধিত বিধানে বাণিজ্যিক মোটরযানের নিবন্ধন ও ফিটনেস নবায়নে কর সংগ্রহের নিয়ম রয়েছে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-1725/act-chapter-print-2816.html"
  },
  {
    "heads": [
      [
        170,
        "53R(1)"
      ]
    ],
    "section": "139",
    "titleEn": "Inland ships",
    "titleBn": "অভ্যন্তরীণ নৌযান",
    "descriptionEn": "The provision addresses tax collection in connection with survey certificates.",
    "descriptionBn": "সার্ভে সনদ প্রদান বা নবায়নের সঙ্গে কর সংগ্রহের বিধান রয়েছে।",
    "sourceUrl": "https://bdlaws.minlaw.gov.bd/act-print-1429/section-print-51969.html"
  }
] as const;
const relatedReferences = new Map<number, LawReference>();
for (const {heads, ...provision} of relatedGroups) {
  for (const [id,sourceCode] of heads) relatedReferences.set(id, {...provision, sourceCode});
}
const banglaDigits = (value: string) => value.replace(/[0-9]/g, digit => '০১২৩৪৫৬৭৮৯'[Number(digit)]);
export function getPaymentHeadLawReference(headId:number, sourceCode:string, language:Language) {
  const reference = references[headId] ?? relatedReferences.get(headId);
  if (!reference || reference.sourceCode !== sourceCode) return null;
  const bn = language === 'bn';
  return Object.freeze({
    section: bn ? banglaDigits(reference.section) : reference.section,
    title: bn ? reference.titleBn : reference.titleEn,
    description: bn ? reference.descriptionBn : reference.descriptionEn,
    sourceUrl: reference.sourceUrl,
    crosswalkStatus: 'UNVERIFIED' as const,
  });
}
