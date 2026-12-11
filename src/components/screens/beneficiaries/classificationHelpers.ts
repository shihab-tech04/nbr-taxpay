import { BENEFICIARY_RELATIONS, beneficiaryTagLabel } from '../../../services/beneficiaryTags';
import { beneficiaryTemplate, type SpreadsheetRecord } from '../../../services/beneficiaryExcel';
import type { Beneficiary as BeneficiaryRow } from '../../../services/beneficiaries';
import type { Language as TaxLanguage } from '../../../types/tax';

export type Flow = 'single' | 'bulk';
export type Phase = 'upload' | 'preview' | 'confirm';

export interface ImportRow extends SpreadsheetRecord {
  selected: boolean;
}

export interface ReviewedRow extends ImportRow {
  error: string;
}

export const BENEFICIARY_GROUP_LIMIT = 5;

export function buildBeneficiaryClassificationMenus(language: TaxLanguage) {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const familyGroup = tr('FRIENDS & FAMILY MEMBERS', 'বন্ধু ও পরিবারের সদস্য');
  const familyChoices = BENEFICIARY_RELATIONS.map((relation) => ({
    value: `friends_family:${relation}`,
    label: beneficiaryTagLabel('friends_family', relation, language).split(' · ').at(-1) ?? relation,
    group: familyGroup,
  }));
  const classificationOptions = [
    { value: 'clients', label: tr('Clients', 'ক্লায়েন্ট'), group: tr('CLIENTS', 'ক্লায়েন্ট') },
    ...familyChoices,
    { value: 'others', label: tr('Others — specify', 'অন্যান্য — লিখুন'), group: tr('OTHERS', 'অন্যান্য') },
  ];
  const classificationFilters = [
    { value: 'all', label: tr('All tags', 'সব ট্যাগ') },
    { value: 'clients', label: tr('Clients', 'ক্লায়েন্ট'), group: tr('CLIENTS', 'ক্লায়েন্ট') },
    { value: 'friends_family', label: tr('All family & friends', 'সব বন্ধু ও পরিবার'), group: familyGroup },
    ...familyChoices,
    { value: 'others', label: tr('Others', 'অন্যান্য'), group: tr('OTHERS', 'অন্যান্য') },
    { value: 'legacy', label: tr('Uncategorized', 'শ্রেণিবিহীন'), group: tr('OTHERS', 'অন্যান্য') },
  ];
  return { classificationOptions, classificationFilters };
}

export function formatBeneficiaryGroupError(e: unknown, language: TaxLanguage, groupLimitMessage: string): string {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('BENEFICIARY_GROUP_LIMIT')) return groupLimitMessage;
  if (message.includes('BENEFICIARY_GROUP_NOT_EMPTY')) {
    return tr(
      'Move the saved beneficiaries to another list before deleting this list.',
      'এই তালিকা মুছে ফেলার আগে সংরক্ষিত উপকারভোগীদের অন্য তালিকায় স্থানান্তর করুন।',
    );
  }
  return message;
}

export function reviewImportedBeneficiaryRows(
  rows: readonly ImportRow[],
  people: readonly BeneficiaryRow[],
  targetList: string,
  language: TaxLanguage,
): ReviewedRow[] {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  const existingTins = new Set(people.filter((person) => person.list_id === targetList).map((person) => person.tin));
  const seen = new Set<string>();
  return rows.map((row) => {
    let reason = '';
    if (!/^\d{12}$/.test(row.tin)) reason = tr('TIN must contain 12 digits.', 'টিআইএন ১২ সংখ্যার হতে হবে।');
    else if (row.name.length > 160) reason = tr('Name must be 160 characters or fewer.', 'নাম ১৬০ অক্ষরের বেশি হতে পারবে না।');
    else if (existingTins.has(row.tin)) reason = tr('Already saved in this list.', 'এই তালিকায় ইতিমধ্যে আছে।');
    else if (seen.has(row.tin)) reason = tr('Duplicate TIN in this upload.', 'আপলোডে একই টিআইএন একাধিকবার আছে।');
    seen.add(row.tin);
    return { ...row, error: reason };
  });
}

export function downloadBeneficiaryExcelTemplate(): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(beneficiaryTemplate());
  link.href = url;
  link.download = 'Korbritto_Beneficiaries_Template.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
