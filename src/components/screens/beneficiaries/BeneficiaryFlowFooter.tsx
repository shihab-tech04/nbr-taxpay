import React from 'react';
import { Download } from 'lucide-react';
import type { Language } from '../../../types/tax';
import { UiButton } from '../../ui/Controls';
import { downloadBeneficiaryExcelTemplate, type Flow, type Phase } from './classificationHelpers';

export interface BeneficiaryFlowFooterProps {
  language: Language;
  flow: Flow;
  phase: Phase;
  busy: boolean;
  filename: string;
  chosenCount: number;
  targetList: string;
  listName: string;
  onBackOrClose: () => void;
  onNextPhase: (next: Phase) => void;
  onFinishImport: () => void;
}

export const BeneficiaryFlowFooter: React.FC<BeneficiaryFlowFooterProps> = ({
  language,
  flow,
  phase,
  busy,
  filename,
  chosenCount,
  targetList,
  listName,
  onBackOrClose,
  onNextPhase,
  onFinishImport,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div>
        {flow === 'bulk' && (
          <UiButton type="button" variant="outline" onClick={downloadBeneficiaryExcelTemplate}>
            <Download size={16} aria-hidden="true" />
            {tr('Download template', 'টেমপ্লেট ডাউনলোড')}
          </UiButton>
        )}
      </div>
      <div className="flex gap-2">
        <UiButton type="button" variant="outline" disabled={busy} onClick={onBackOrClose}>
          {flow === 'bulk' && phase !== 'upload' ? tr('Back', 'পেছনে') : tr('Cancel', 'বাতিল')}
        </UiButton>
        {flow === 'single' ? (
          <UiButton form="beneficiary-single-form" type="submit" variant="primary" disabled={busy}>
            {busy ? tr('Saving…', 'সংরক্ষণ হচ্ছে…') : tr('Add beneficiary', 'উপকারভোগী যোগ')}
          </UiButton>
        ) : phase === 'upload' ? (
          <UiButton type="button" variant="primary" disabled={!filename || busy} onClick={() => onNextPhase('preview')}>
            {tr('Next', 'পরবর্তী')}
          </UiButton>
        ) : phase === 'preview' ? (
          <UiButton
            type="button"
            variant="primary"
            disabled={!chosenCount || busy || !targetList || (targetList === 'new' && !listName.trim())}
            onClick={() => onNextPhase('confirm')}
          >
            {tr('Next', 'পরবর্তী')}
          </UiButton>
        ) : (
          <UiButton type="button" variant="primary" disabled={!chosenCount || busy} onClick={onFinishImport}>
            {busy ? tr('Saving…', 'সংরক্ষণ হচ্ছে…') : tr('Finish import', 'আমদানি সম্পন্ন')}
          </UiButton>
        )}
      </div>
    </div>
  );
};
