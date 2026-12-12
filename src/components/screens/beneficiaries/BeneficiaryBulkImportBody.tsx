import React, { useRef } from 'react';
import { Check, FileSpreadsheet } from 'lucide-react';
import type { Language } from '../../../types/tax';
import { UiButton, UiInput } from '../../ui/Controls';
import { TaxPayUnifiedTable } from '../../ui/TaxPayDataTable';
import type { ImportRow, Phase, ReviewedRow } from './classificationHelpers';

export interface BeneficiaryBulkImportBodyProps {
  language: Language;
  phase: Phase;
  filename: string;
  validCount: number;
  reviewed: readonly ReviewedRow[];
  chosenCount: number;
  onReceiveFile: (file?: File) => Promise<void>;
  onUpdateRows: (updater: (old: ImportRow[]) => ImportRow[]) => void;
}

export const BeneficiaryBulkImportBody: React.FC<BeneficiaryBulkImportBodyProps> = ({
  language,
  phase,
  filename,
  validCount,
  reviewed,
  chosenCount,
  onReceiveFile,
  onUpdateRows,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);

  if (phase === 'upload') {
    return (
      <div className="space-y-3">
        <label htmlFor="beneficiary-file" className="block text-sm font-semibold">
          {tr('Upload an Excel workbook (.xlsx)', 'এক্সেল ফাইল আপলোড করুন (.xlsx)')}
        </label>
        <div
          className="rounded-lg border-2 border-dashed border-taxpay-border p-5 text-center"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void onReceiveFile(event.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheet className="mx-auto text-taxpay-primary" size={30} aria-hidden="true" />
          <p className="my-2 text-sm">{tr('Drag and drop an Excel file here', 'এখানে এক্সেল ফাইল টেনে আনুন')}</p>
          <input
            ref={fileRef}
            id="beneficiary-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(event) => {
              void onReceiveFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <UiButton variant="outline" type="button" onClick={() => fileRef.current?.click()}>
            {tr('Browse files', 'ফাইল নির্বাচন')}
          </UiButton>
        </div>
        {filename && (
          <p role="status" className="flex items-center gap-2 text-sm text-taxpay-primary">
            <Check size={17} aria-hidden="true" />
            {tr('Upload ready: ', 'আপলোড প্রস্তুত: ')}
            {filename}
          </p>
        )}
        <p className="text-sm text-taxpay-muted">
          {tr(
            'Use TIN (required) and User Name (optional) columns. .xlsx only, up to 2 MB and 1,000 rows.',
            'TIN (আবশ্যক) এবং User Name (ঐচ্ছিক) কলাম ব্যবহার করুন। শুধু .xlsx, সর্বোচ্চ ২ এমবি ও ১,০০০ সারি।',
          )}
        </p>
      </div>
    );
  }

  if (phase === 'preview') {
    return (
      <div>
        <h3 className="font-semibold">{tr('Review imported rows', 'আমদানি করা সারি পর্যালোচনা')}</h3>
        <p className="text-sm text-taxpay-muted">
          {tr(
            `${validCount} valid, ${reviewed.length - validCount} needing attention`,
            `${validCount}টি সঠিক, ${reviewed.length - validCount}টি সংশোধন প্রয়োজন`,
          )}
        </p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={validCount > 0 && chosenCount === validCount}
            onChange={(event) => onUpdateRows((old) => old.map((row) => ({ ...row, selected: event.target.checked })))}
          />
          {tr('Select all valid rows', 'সব সঠিক সারি নির্বাচন')}
        </label>
        <div className="beneficiary-import-table taxpay-table-viewport max-h-80" data-testid="beneficiary-import-table">
          <TaxPayUnifiedTable className="taxpay-unified-table w-full text-sm">
            <thead>
              <tr className="sticky top-0 text-left">
                <th>{tr('Add', 'যোগ')}</th>
                <th>{tr('TIN', 'টিআইএন')}</th>
                <th>{tr('Name (optional)', 'নাম (ঐচ্ছিক)')}</th>
                <th>{tr('Validation', 'যাচাই')}</th>
              </tr>
            </thead>
            <tbody>
              {reviewed.map((row, index) => (
                <tr key={row.sourceRow}>
                  <td>
                    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-taxpay-primary"
                        aria-label={tr('Include row ', 'সারি যোগ করুন ') + row.sourceRow}
                        checked={!row.error && row.selected}
                        disabled={Boolean(row.error)}
                        onChange={(event) =>
                          onUpdateRows((old) =>
                            old.map((value, rowIndex) => (index === rowIndex ? { ...value, selected: event.target.checked } : value)),
                          )
                        }
                      />
                    </label>
                  </td>
                  <td>
                    <UiInput
                      aria-label={tr('TIN row ', 'টিআইএন সারি ') + row.sourceRow}
                      className="max-w-36 font-mono"
                      value={row.tin}
                      onChange={(event) =>
                        onUpdateRows((old) =>
                          old.map((value, rowIndex) =>
                            index === rowIndex ? { ...value, tin: event.target.value.replace(/\D/g, '').slice(0, 12) } : value,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <UiInput
                      aria-label={tr('Name row ', 'নাম সারি ') + row.sourceRow}
                      className="min-w-36"
                      maxLength={160}
                      placeholder={tr('Optional', 'ঐচ্ছিক')}
                      value={row.name}
                      onChange={(event) =>
                        onUpdateRows((old) =>
                          old.map((value, rowIndex) => (index === rowIndex ? { ...value, name: event.target.value } : value)),
                        )
                      }
                    />
                  </td>
                  <td className={row.error ? 'text-taxpay-error' : 'text-taxpay-primary'}>{row.error || tr('Ready', 'প্রস্তুত')}</td>
                </tr>
              ))}
            </tbody>
          </TaxPayUnifiedTable>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-taxpay-border p-4">
      <h3 className="font-semibold">{tr('Confirm import', 'আমদানি নিশ্চিত করুন')}</h3>
      <p>
        {tr('Selected: ', 'নির্বাচিত: ')}
        <strong>{chosenCount}</strong>
      </p>
      <p>
        {tr('Skipped or invalid: ', 'বাদ দেওয়া বা ভুল: ')}
        <strong>{reviewed.length - chosenCount}</strong>
      </p>
      <p className="text-sm text-taxpay-muted">
        {tr('Only selected valid beneficiaries will be saved.', 'শুধু নির্বাচিত সঠিক উপকারভোগী সংরক্ষিত হবে।')}
      </p>
    </div>
  );
};
