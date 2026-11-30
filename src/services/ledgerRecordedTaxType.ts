import type {Language} from '../types/tax';

/** Application service classification, not official posting/credit or a legal crosswalk.
 * Only explicit source category codes or exact dedicated service labels establish a type.
 * Do not infer from bare Dhara, provider, amount, payer identity, or generic "other tax". */
const taxTypeLabels={
  income:{en:'Income Tax',bn:'আয়কর'},
  travel:{en:'Travel Tax',bn:'ভ্রমণ কর'},
  gift:{en:'Gift Tax',bn:'দানকর'}
} as const;
type RecordedTaxType=keyof typeof taxTypeLabels;
const incomeCategories=new Set(['TAX_WITH_RETURN','ADVANCE_TAX','ASSESSED_DEMAND','PENALTY','SOURCE_TAX_DEPOSIT','APPELLATE_TRIBUNAL']);

export function taxTypeFromRecordedCategory(category:unknown,language:Language):string|undefined{
  if(typeof category!=='string')return undefined;
  const type:RecordedTaxType|undefined=category==='GIFT_TAX'?'gift':category==='TRAVEL_TAX'?'travel':incomeCategories.has(category)?'income':undefined;
  return type?taxTypeLabels[type][language]:undefined;
}

/** The allocation's source service label, never the parent receipt's category:
 * mixed-service receipts must not assign a single type to unrelated allocations. */
export function taxTypeFromExplicitServiceLabel(label:unknown,language:Language):string|undefined{
  if(typeof label!=='string')return undefined;
  const normalized=label.trim().normalize('NFC').toLocaleLowerCase('en');
  const match=(Object.keys(taxTypeLabels) as RecordedTaxType[]).find(type=>
    Object.values(taxTypeLabels[type]).some(value=>value.normalize('NFC').toLocaleLowerCase('en')===normalized));
  return match?taxTypeLabels[match][language]:undefined;
}
