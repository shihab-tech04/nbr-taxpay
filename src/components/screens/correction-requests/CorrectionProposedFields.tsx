import React from 'react';
import { UiInput, UiSelect } from '../../ui/Controls';
import { ASSESSMENT_YEARS } from '../../../data/taxConstants';
import { formatSourceHeadSection } from '../../../data/v11SourceHeads';
import type { Language } from '../../../types/tax';
import { activeProposedHeads, type FieldErrorMap } from './helpers';

export interface CorrectionProposedFieldsProps {
  language: Language;
  serverMode: boolean;
  unavailablePlaceholder: string;
  currentAY: string;
  proposedAY: string;
  onProposedAYChange: (value: string) => void;
  currentCircle: string;
  proposedCircle: string;
  onProposedCircleChange: (value: string) => void;
  currentHeadCode: string;
  currentHeadName: string;
  proposedHeadCode: string;
  onProposedHeadCodeChange: (value: string) => void;
  proposalsDisabled: boolean;
  fieldErrors: FieldErrorMap;
  setFieldErrors: React.Dispatch<React.SetStateAction<FieldErrorMap>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  proposedYearRef: React.RefObject<HTMLSelectElement | null>;
}

export const CorrectionProposedFields: React.FC<CorrectionProposedFieldsProps> = ({
  language,
  serverMode,
  unavailablePlaceholder,
  currentAY,
  proposedAY,
  onProposedAYChange,
  currentCircle,
  proposedCircle,
  onProposedCircleChange,
  currentHeadCode,
  currentHeadName,
  proposedHeadCode,
  onProposedHeadCodeChange,
  proposalsDisabled,
  fieldErrors,
  setFieldErrors,
  setError,
  proposedYearRef,
}) => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);

  return (
    <fieldset className="taxpay-correction-group">
      <legend className="taxpay-correction-group__legend">{tr('Requested changes', 'প্রস্তাবিত সংশোধন')}</legend>
      <p className="text-sm text-taxpay-muted mb-3">
        {tr('Change at least one value. Leave the other fields unchanged.', 'অন্তত একটি তথ্য সংশোধন করুন। অন্য তথ্য অপরিবর্তিত রাখুন।')}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="correction-current-year" className="block text-sm font-semibold text-taxpay-text mb-1">
            {tr('Current assessment year', 'বর্তমান করবর্ষ')}
          </label>
          <UiInput id="correction-current-year" type="text" value={currentAY} placeholder={unavailablePlaceholder} readOnly />
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-proposed-year" className="block text-sm font-semibold text-taxpay-dark mb-1">
            {tr('Proposed assessment year', 'প্রস্তাবিত করবর্ষ')}
          </label>
          <UiSelect
            ref={proposedYearRef}
            id="correction-proposed-year"
            value={proposedAY}
            disabled={proposalsDisabled}
            aria-invalid={Boolean(fieldErrors.proposals)}
            aria-describedby={fieldErrors.proposals ? 'correction-proposals-error' : undefined}
            onChange={(e) => {
              onProposedAYChange(e.target.value);
              setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
              setError('');
            }}
          >
            <option value="">{tr('No change', 'পরিবর্তন নেই')}</option>
            {ASSESSMENT_YEARS.map((ay) => (
              <option key={ay} value={ay}>{ay}</option>
            ))}
          </UiSelect>
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-current-circle" className="block text-sm font-semibold text-taxpay-text mb-1">
            {tr('Current circle', 'বর্তমান সার্কেল')}
          </label>
          <UiInput id="correction-current-circle" type="text" value={currentCircle} placeholder={unavailablePlaceholder} readOnly />
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-proposed-circle" className="block text-sm font-semibold text-taxpay-dark mb-1">
            {tr('Proposed circle', 'প্রস্তাবিত সার্কেল')}
          </label>
          <UiInput
            id="correction-proposed-circle"
            type="text"
            maxLength={120}
            value={proposedCircle}
            placeholder={tr('No change', 'পরিবর্তন নেই')}
            disabled={proposalsDisabled}
            aria-invalid={Boolean(fieldErrors.proposals)}
            aria-describedby={fieldErrors.proposals ? 'correction-proposals-error' : undefined}
            onChange={(e) => {
              onProposedCircleChange(e.target.value);
              setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
              setError('');
            }}
          />
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-current-head" className="block text-sm font-semibold text-taxpay-text mb-1">
            {tr('Current payment head', 'বর্তমান কর খাত')}
          </label>
          <UiInput
            id="correction-current-head"
            type="text"
            value={currentHeadCode}
            placeholder={unavailablePlaceholder}
            readOnly
            className="font-mono-plex"
            aria-describedby={currentHeadName ? 'correction-current-head-name' : undefined}
          />
          {currentHeadName && <p id="correction-current-head-name" className="mt-1 text-sm text-taxpay-muted break-words">{currentHeadName}</p>}
        </div>

        <div className="min-w-0">
          <label htmlFor="correction-proposed-head" className="block text-sm font-semibold text-taxpay-dark mb-1">
            {tr('Proposed payment head', 'প্রস্তাবিত কর খাত')}
          </label>
          <UiSelect
            id="correction-proposed-head"
            value={proposedHeadCode}
            disabled={proposalsDisabled}
            aria-invalid={Boolean(fieldErrors.proposals)}
            aria-describedby={[!serverMode ? 'correction-proposed-head-note' : '', fieldErrors.proposals ? 'correction-proposals-error' : ''].filter(Boolean).join(' ') || undefined}
            onChange={(e) => {
              onProposedHeadCodeChange(e.target.value);
              setFieldErrors((prev) => ({ ...prev, proposals: undefined }));
              setError('');
            }}
          >
            <option value="">{tr('No change', 'পরিবর্তন নেই')}</option>
            {activeProposedHeads.map((head) => (
              <option key={head.id} value={head.economicCode}>
                {formatSourceHeadSection(head.economicCode, 'economic-code')} — {language === 'bn' ? head.nameBn : head.nameEn}
              </option>
            ))}
          </UiSelect>
          {!serverMode && (
            <p id="correction-proposed-head-note" className="mt-1 text-sm text-taxpay-muted">
              {tr('Sample catalogue options (unverified in local mode).', 'নমুনা কর খাতের তালিকা (স্থানীয় মোডে যাচাই হয়নি)।')}
            </p>
          )}
        </div>
      </div>
      {fieldErrors.proposals && <p id="correction-proposals-error" className="mt-2 text-sm font-semibold text-taxpay-error">{fieldErrors.proposals}</p>}
    </fieldset>
  );
};
