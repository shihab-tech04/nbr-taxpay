import {
  deleteBeneficiaryList,
  renameBeneficiaryList,
  transferBeneficiaryGroup,
  type Beneficiary,
  type BeneficiaryList,
} from '../../../services/beneficiaries';
import { parseBeneficiaryWorkbook } from '../../../services/beneficiaryExcel';
import {
  beneficiaryOwnerContextUnchanged,
  type BeneficiaryOwnerContext,
} from '../../../services/beneficiaryFormOwner';
import type { Language } from '../../../types/tax';
import type { ImportRow } from './classificationHelpers';

export async function renameBeneficiaryGroupOperation(params: {
  owner: string | null;
  editingList: BeneficiaryList;
  editingListName: string;
  listEditOwner: BeneficiaryOwnerContext;
  currentOwner: BeneficiaryOwnerContext;
  language: Language;
  accountChangedMessage: string;
  reload: (preferredList?: string) => Promise<{ lists: BeneficiaryList[]; people: Beneficiary[] }>;
}): Promise<{ closedOnly?: boolean; notice?: { en: string; bn: string }; error?: string }> {
  const tr = (en: string, bengali: string) => (params.language === 'bn' ? bengali : en);
  if (!beneficiaryOwnerContextUnchanged(params.listEditOwner, params.currentOwner)) {
    return { error: params.accountChangedMessage };
  }
  const normalized = params.editingListName.trim();
  if (!normalized || normalized.length > 80) {
    return { error: tr('Enter a list name of up to 80 characters.', 'সর্বোচ্চ ৮০ অক্ষরের একটি তালিকার নাম লিখুন।') };
  }
  if (normalized === params.editingList.name) {
    return { closedOnly: true };
  }
  try {
    await renameBeneficiaryList(params.owner, params.editingList.id, normalized);
    await params.reload(params.editingList.id);
    return { notice: { en: 'List name updated.', bn: 'তালিকার নাম পরিবর্তন হয়েছে।' } };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      error: message.includes('name already exists')
        ? tr('A list with this name already exists.', 'এই নামে একটি তালিকা ইতিমধ্যে আছে।')
        : message,
    };
  }
}

export async function removeBeneficiaryGroupOperation(params: {
  editingList: BeneficiaryList;
  people: readonly Beneficiary[];
  lists: readonly BeneficiaryList[];
  transferTarget: string;
  listEditOwner: BeneficiaryOwnerContext;
  getCurrentOwner: () => BeneficiaryOwnerContext;
  language: Language;
  accountChangedMessage: string;
  groupErrorMessage: (e: unknown) => string;
  reload: (preferredList?: string) => Promise<{ lists: BeneficiaryList[]; people: Beneficiary[] }>;
}): Promise<{ ok: boolean; error?: string; notice?: { en: string; bn: string } }> {
  const tr = (en: string, bengali: string) => (params.language === 'bn' ? bengali : en);
  const context = params.listEditOwner;
  if (!beneficiaryOwnerContextUnchanged(context, params.getCurrentOwner())) {
    return { ok: false, error: params.accountChangedMessage };
  }
  const toDelete = params.editingList.id;
  const sourcePeople = params.people.filter((person) => person.list_id === toDelete);
  const target = sourcePeople.length ? params.transferTarget : '';
  if (sourcePeople.length && (!target || target === toDelete || !params.lists.some((list) => list.id === target))) {
    return { ok: false, error: params.groupErrorMessage(new Error('BENEFICIARY_GROUP_NOT_EMPTY')) };
  }
  try {
    if (target) await transferBeneficiaryGroup(context.ownerUid, toDelete, target);
    else await deleteBeneficiaryList(context.ownerUid, toDelete);
    if (!beneficiaryOwnerContextUnchanged(context, params.getCurrentOwner())) {
      throw new Error(params.accountChangedMessage);
    }
    const saved = await params.reload(target || 'all');
    if (
      saved.lists.some((list) => list.id === toDelete) ||
      sourcePeople.some((person) => !saved.people.some((row) => row.id === person.id && row.list_id === target))
    ) {
      throw new Error(
        tr(
          'Could not verify group transfer. Refresh before retrying.',
          'গ্রুপ স্থানান্তর যাচাই করা যায়নি। আবার চেষ্টা করার আগে রিফ্রেশ করুন।',
        ),
      );
    }
    return { ok: true, notice: { en: 'Beneficiary list deleted.', bn: 'উপকারভোগীর তালিকা মুছে ফেলা হয়েছে।' } };
  } catch (e) {
    return { ok: false, error: params.groupErrorMessage(e) };
  }
}

export async function parseBeneficiaryImportFileOperation(
  file: File,
  language: Language,
  groupErrorMessage: (e: unknown) => string,
): Promise<{ rows?: ImportRow[]; filename?: string; error?: string }> {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  try {
    const imported = await parseBeneficiaryWorkbook(file);
    if (!imported.length) {
      throw new Error(tr('The Excel file contains no beneficiaries.', 'এক্সেল ফাইলে কোনো উপকারভোগী নেই।'));
    }
    return {
      rows: imported.map((row) => ({ ...row, selected: true })),
      filename: file.name,
    };
  } catch (e) {
    return { error: groupErrorMessage(e) };
  }
}
