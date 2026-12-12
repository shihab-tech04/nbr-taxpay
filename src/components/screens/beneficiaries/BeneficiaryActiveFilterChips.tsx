import React from 'react';
import { beneficiaryTagLabel, type BeneficiaryRelation } from '../../../services/beneficiaryTags';
import type { BeneficiaryList } from '../../../services/beneficiaries';
import type { Language } from '../../../types/tax';
import { TaxPayActiveFilterChips } from '../../ui/TaxPayDataTable';

export interface BeneficiaryActiveFilterChipsProps {
  language: Language;
  reviewTinsCount: number;
  activeList: string;
  activeListRecord?: BeneficiaryList;
  search: string;
  tagFilter: string;
  relationshipFilter: string;
  onClearAll: () => void;
  onClearReviewTins: () => void;
  onResetList: () => void;
  onClearSearch: () => void;
  onClearTag: () => void;
  onClearRelationship: () => void;
}

export const BeneficiaryActiveFilterChips: React.FC<BeneficiaryActiveFilterChipsProps> = ({
  language,
  reviewTinsCount,
  activeList,
  activeListRecord,
  search,
  tagFilter,
  relationshipFilter,
  onClearAll,
  onClearReviewTins,
  onResetList,
  onClearSearch,
  onClearTag,
  onClearRelationship,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  return (
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={tr('Clear all', 'সব ফিল্টার মুছুন')}
      onClear={onClearAll}
      filters={[
        ...(reviewTinsCount
          ? [{ key: 'review-tins', label: tr('Needs tag review', 'ট্যাগ যাচাই প্রয়োজন'), onRemove: onClearReviewTins }]
          : []),
        ...(activeList !== 'all' && activeListRecord
          ? [{ key: 'list', label: tr('List: ', 'তালিকা: ') + activeListRecord.name, onRemove: onResetList }]
          : []),
        ...(search.trim()
          ? [{ key: 'search', label: tr('Search: ', 'অনুসন্ধান: ') + search.trim(), onRemove: onClearSearch }]
          : []),
        ...(tagFilter !== 'all'
          ? [
              {
                key: 'tag',
                label:
                  tagFilter === 'clients'
                    ? tr('Clients', 'ক্লায়েন্ট')
                    : tagFilter === 'friends_family'
                      ? tr('Friends & family members', 'বন্ধু ও পরিবারের সদস্য')
                      : tagFilter === 'others'
                        ? tr('Others', 'অন্যান্য')
                        : tr('Uncategorized', 'শ্রেণিবিহীন'),
                onRemove: onClearTag,
              },
            ]
          : []),
        ...(tagFilter === 'friends_family' && relationshipFilter !== 'all'
          ? [
              {
                key: 'relationship',
                label:
                  beneficiaryTagLabel('friends_family', relationshipFilter as BeneficiaryRelation, language).split(' · ').at(-1) ??
                  relationshipFilter,
                onRemove: onClearRelationship,
              },
            ]
          : []),
      ]}
    />
  );
};
