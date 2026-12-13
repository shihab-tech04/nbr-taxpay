import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Language } from '../../../types/tax';
import { PreviewCorrectionNotifications } from '../PreviewCorrectionNotifications';
import { UiButton, UiSelect } from '../../ui/Controls';
import {
  STORY_KIND_LABELS,
  STORY_PANEL_CLASS,
  STORY_STATE_LABELS,
  formatStoryAmount,
  formatStoryDate,
  type StoryRecordItem,
  type StoryState,
} from './storyFixture';

export interface User1JourneySectionProps {
  language: Language;
  activityRecords: readonly StoryRecordItem[];
  sqlLoading: boolean;
  sqlLoadError: boolean;
  onRetryPayments: () => void;
  onSelect: (item: StoryRecordItem) => void;
  onNavigate: (route: string) => void;
  compareNewestFirst: (a: StoryRecordItem, b: StoryRecordItem) => number;
}

export const User1JourneySection: React.FC<User1JourneySectionProps> = ({
  language,
  activityRecords,
  sqlLoading,
  sqlLoadError,
  onRetryPayments,
  onSelect,
  onNavigate,
  compareNewestFirst,
}) => {
  const bn = language === 'bn';
  const tr = (en: string, bengali: string) => (bn ? bengali : en);
  const journeyEvents = [...activityRecords].sort(compareNewestFirst);
  const journeyCalendarYears = [...new Set(journeyEvents.map((item) => item.date.slice(0, 4)))];

  return (
    <section
      className={`${STORY_PANEL_CLASS} taxpayer-payment-journey`}
      aria-labelledby="taxpayer-journey-events-heading"
      data-testid="taxpay-payment-journey"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="taxpayer-journey-events-heading" className="text-lg font-semibold">
            {tr('Tax journey', 'কর যাত্রা')}
          </h2>
          <p className="mt-1 text-sm leading-6 text-taxpay-muted">
            {tr(
              'Payment activity across calendar years. Open any event for complete details.',
              'বছর অনুযায়ী পেমেন্টের কার্যক্রম। বিস্তারিত দেখতে ঘটনা খুলুন।',
            )}
          </p>
        </div>
        <UiButton type="button" variant="outline" className="text-sm inline-flex items-center gap-1.5" onClick={() => onNavigate('history')}>
          {tr('Transaction history', 'লেনদেনের ইতিহাস')} <ArrowRight size={15} aria-hidden="true" />
        </UiButton>
      </div>
      <p className="mt-3 text-sm text-taxpay-muted" role="note">
        {tr(
          'Recorded payment events only. An attempt, a saved receipt and a verified tax credit are different statuses.',
          'শুধু নথিভুক্ত পেমেন্টের ঘটনা। পেমেন্ট প্রচেষ্টা, সংরক্ষিত রসিদ এবং যাচাইকৃত কর ক্রেডিট আলাদা অবস্থা।',
        )}
      </p>
      {!journeyEvents.length &&
        (sqlLoading ? (
          <p role="status" className="mt-5 text-sm text-taxpay-muted">
            {tr('Loading payment records…', 'পেমেন্ট রেকর্ড লোড হচ্ছে…')}
          </p>
        ) : sqlLoadError ? (
          <div role="alert" className="mt-5 text-sm text-taxpay-error">
            {tr('Recorded payments could not be verified.', 'সংরক্ষিত পেমেন্ট যাচাই করা যায়নি।')}{' '}
            <UiButton type="button" variant="outline" className="text-sm" onClick={onRetryPayments}>
              {tr('Retry', 'আবার চেষ্টা করুন')}
            </UiButton>
          </div>
        ) : (
          <p role="status" className="mt-5 text-sm text-taxpay-muted">
            {tr('No transactions yet.', 'এখনও কোনো লেনদেন নেই।')}
          </p>
        ))}
      <div className="mt-5 space-y-6">
        {journeyCalendarYears.map((calendarYear) => (
          <section key={calendarYear} aria-label={calendarYear}>
            <h3 className="mb-3 text-xl font-semibold text-taxpay-text">{calendarYear}</h3>
            <ol className="space-y-0" aria-label={tr('Payment events in ', 'এই বছরের পেমেন্ট ঘটনা: ') + calendarYear}>
              {journeyEvents
                .filter((item) => item.date.startsWith(calendarYear))
                .map((item) => (
                  <li key={item.id} className="grid grid-cols-[100px_minmax(0,1fr)] gap-3 sm:grid-cols-[130px_minmax(0,1fr)]">
                    <time dateTime={item.date} className="pt-1 text-right text-sm text-taxpay-muted">
                      {formatStoryDate(item.date, bn)}
                    </time>
                    <div className="relative border-l-2 border-taxpay-border pb-5 pl-5 last:pb-0">
                      <span className="absolute -left-[6px] top-1.5 h-2.5 w-2.5 rounded-full bg-taxpay-primary" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => onSelect(item)}
                        aria-label={tr('View details for ', 'বিস্তারিত দেখুন: ') + item.title}
                        className="w-full min-w-0 rounded-lg p-1 text-left hover:bg-taxpay-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary"
                      >
                        <span className="block text-sm font-semibold text-taxpay-text">
                          {item.title} · {formatStoryAmount(item.amount, bn)}
                        </span>
                        <span className="mt-1 block break-words text-sm text-taxpay-muted">
                          {tr('Assessment Year ', 'করবর্ষ ')}
                          {item.year} · {tr(...STORY_STATE_LABELS[item.state])} · {tr(...STORY_KIND_LABELS[item.kind])}
                        </span>
                        <span className="mt-1 block break-all text-sm text-taxpay-muted">
                          {item.ref} · {item.detail}
                        </span>
                      </button>
                    </div>
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
};

export interface User1NotificationsSectionProps {
  language: Language;
  scoped: readonly StoryRecordItem[];
  authorizedPreviewScenario: boolean;
  renderStatusBadge: (state: StoryState) => React.ReactNode;
  onSelect: (item: StoryRecordItem) => void;
}

export const User1NotificationsSection: React.FC<User1NotificationsSectionProps> = ({
  language,
  scoped,
  authorizedPreviewScenario,
  renderStatusBadge,
  onSelect,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  return (
    <>
      <section className={STORY_PANEL_CLASS}>
        <h2 className="text-base font-semibold">{tr('Recent updates', 'সাম্প্রতিক আপডেট')}</h2>
        <div className="mt-3 space-y-3">
          {scoped
            .filter((x) => x.state !== 'POSTED')
            .map((x) => (
              <article className="rounded-xl border border-taxpay-border p-3" key={x.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{x.title}</h3>
                  {renderStatusBadge(x.state)}
                </div>
                <p className="mt-1 text-sm text-taxpay-muted">
                  {x.date} · {x.ref}
                </p>
                <p className="mt-2 text-sm">{x.detail}</p>
                <UiButton variant="outline" className="mt-2 text-sm" type="button" onClick={() => onSelect(x)}>
                  {tr('View reference', 'রেফারেন্স দেখুন')}
                </UiButton>
              </article>
            ))}
        </div>
      </section>
      {authorizedPreviewScenario && <PreviewCorrectionNotifications />}
    </>
  );
};

export interface User1SettingsSectionProps {
  language: Language;
  onSetLanguage: (language: Language) => void;
  onNavigateProfile: () => void;
}

export const User1SettingsSection: React.FC<User1SettingsSectionProps> = ({
  language,
  onSetLanguage,
  onNavigateProfile,
}) => {
  const tr = (en: string, bengali: string) => (language === 'bn' ? bengali : en);
  return (
    <section className={`${STORY_PANEL_CLASS} taxpayer-preferences`}>
      <h2 className="text-lg font-semibold">{tr('Display preferences', 'প্রদর্শনের পছন্দ')}</h2>
      <p className="mt-1 text-sm leading-6 text-taxpay-muted">
        {tr('Choose the language used throughout your taxpayer workspace.', 'করদাতা ওয়ার্কস্পেসের ভাষা নির্বাচন করুন।')}
      </p>
      <label className="mt-5 flex max-w-sm flex-col gap-2 text-sm font-medium" htmlFor="taxpayer-preview-language">
        {tr('Interface language', 'ইন্টারফেসের ভাষা')}
        <UiSelect
          id="taxpayer-preview-language"
          className="text-sm"
          value={language}
          onChange={(e) => onSetLanguage(e.target.value as 'en' | 'bn')}
        >
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
        </UiSelect>
      </label>
      <div className="mt-6 border-t border-taxpay-border pt-4">
        <h3 className="text-base font-semibold">{tr('Account information', 'অ্যাকাউন্টের তথ্য')}</h3>
        <UiButton type="button" variant="outline" className="mt-3 text-sm inline-flex items-center gap-1.5" onClick={onNavigateProfile}>
          {tr('View profile', 'প্রোফাইল দেখুন')}
          <ArrowRight size={16} aria-hidden="true" />
        </UiButton>
      </div>
    </section>
  );
};
