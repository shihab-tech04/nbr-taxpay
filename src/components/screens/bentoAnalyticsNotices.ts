import type { DashboardChartSource } from './dashboardBentoAnalytics';
import type { Language } from '../../types/tax';

export type AnalyticsNotice = { role: 'alert' | 'status'; text: string };

export function resolveBentoAnalyticsNotices(params: {
  language: Language;
  viewState: string;
  hasData: boolean;
  source: DashboardChartSource;
  allowExamples: boolean;
}): {
  relNotice: AnalyticsNotice | null;
  rankNotice: AnalyticsNotice;
  svcNotice: AnalyticsNotice;
  payerRoleNotice: AnalyticsNotice;
} {
  const tr = (en: string, bn: string) => (params.language === 'bn' ? bn : en);
  const { viewState, hasData, source, allowExamples } = params;

  const relNotice = ((): AnalyticsNotice | null => {
    if (hasData) return null;
    switch (viewState) {
      case 'loading':
        return { role: 'status', text: tr('Loading relationships…', 'সম্পর্কের তথ্য লোড হচ্ছে…') };
      case 'pending_identity':
        return { role: 'status', text: tr('Verifying account identity before loading payment relationships…', 'পেমেন্ট সম্পর্কের তথ্য লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…') };
      case 'error':
        return { role: 'alert', text: tr('Payment relationships unavailable. Payment records could not be loaded.', 'পেমেন্ট সম্পর্কের তথ্য পাওয়া যায়নি। পেমেন্ট রেকর্ড লোড হয়নি।') };
      case 'recipient_only':
        return { role: 'status', text: tr('No payment relationships initiated by you for this year. Payments received on your behalf are separate and are not included in payer totals.', 'এই করবর্ষে আপনার শুরু করা কোনো পেমেন্ট সম্পর্ক নেই। আপনার পক্ষে প্রাপ্ত পেমেন্ট পৃথক রাখা হয় এবং পরিশোধকারীর মোটে যুক্ত হয় না।') };
      default:
        return { role: 'status', text: tr('No payment relationships yet. Relationships will appear after you make a payment for this assessment year.', 'এখনও কোনো পেমেন্ট সম্পর্ক নেই। এই করবর্ষে পেমেন্ট করার পর সম্পর্কগুলো এখানে দেখা যাবে।') };
    }
  })();

  const rankNotice = ((): AnalyticsNotice => {
    if (hasData) {
      return { role: 'status', text: tr('No identifiable third-party beneficiaries in the selected records.', 'নির্বাচিত রেকর্ডে শনাক্তযোগ্য অন্য কোনো উপকারভোগী নেই।') };
    }
    switch (viewState) {
      case 'loading':
        return { role: 'status', text: tr('Loading recipients…', 'প্রাপকের তথ্য লোড হচ্ছে…') };
      case 'pending_identity':
        return { role: 'status', text: tr('Verifying account identity before loading recipients…', 'প্রাপকের তথ্য লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…') };
      case 'error':
        return { role: 'alert', text: tr('Payment recipients unavailable. Payment records could not be loaded.', 'পেমেন্টের প্রাপকের তথ্য পাওয়া যায়নি। পেমেন্ট রেকর্ড লোড হয়নি।') };
      case 'recipient_only':
        return { role: 'status', text: tr('No beneficiaries paid by you for this year. Allocations paid on your behalf appear under received payments.', 'এই করবর্ষে অন্য কারও জন্য আপনার কোনো পেমেন্ট নেই। আপনার পক্ষে পরিশোধিত বরাদ্দ প্রাপ্ত পেমেন্টে দেখানো হয়েছে।') };
      default:
        return {
          role: 'status',
          text: source === 'recorded' && allowExamples
            ? tr('No identifiable third-party beneficiaries in the selected records.', 'নির্বাচিত রেকর্ডে শনাক্তযোগ্য অন্য কোনো উপকারভোগী নেই।')
            : tr('No beneficiaries to show. Your highest-paid beneficiaries will appear here.', 'দেখানোর মতো উপকারভোগী নেই। যাদের জন্য সবচেয়ে বেশি পরিশোধ করেছেন তাঁরা এখানে দেখানো হবে।'),
        };
    }
  })();

  const svcNotice = ((): AnalyticsNotice => {
    switch (viewState) {
      case 'loading':
        return { role: 'status', text: tr('Loading payment service breakdown…', 'পেমেন্টের ধরন অনুযায়ী বিবরণ লোড হচ্ছে…') };
      case 'pending_identity':
        return { role: 'status', text: tr('Verifying account identity before loading payment services…', 'পেমেন্টের ধরন লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…') };
      case 'error':
        return { role: 'alert', text: tr('Payment service breakdown unavailable. Recorded payments could not be loaded.', 'পেমেন্টের ধরন অনুযায়ী বিবরণ পাওয়া যায়নি। সংরক্ষিত পেমেন্ট লোড হয়নি।') };
      case 'recipient_only':
        return { role: 'status', text: tr('No itemized account payments initiated by you for this year. Payments received on your behalf are kept separate from payer service totals.', 'এই করবর্ষে আপনার শুরু করা কোনো পৃথক পেমেন্ট বরাদ্দ নেই। আপনার পক্ষে প্রাপ্ত পেমেন্ট পরিশোধকারীর সেবার মোট থেকে পৃথক রাখা হয়।') };
      default:
        return {
          role: 'status',
          text: source === 'recorded' && allowExamples
            ? tr('No itemized recorded payments for this year. Select Examples to view the sample scenario.', 'এই করবর্ষের সংরক্ষিত পেমেন্টের পৃথক বরাদ্দ নেই। স্থানীয় নমুনা দেখতে নমুনা বাছুন।')
            : tr('No itemized account payments for this year. Your payment history may contain older records.', 'এই করবর্ষে অ্যাকাউন্টের পৃথক পেমেন্ট বরাদ্দ নেই। পুরনো রেকর্ড পেমেন্টের ইতিহাসে থাকতে পারে।'),
        };
    }
  })();

  const payerRoleNotice = ((): AnalyticsNotice => {
    switch (viewState) {
      case 'loading':
        return { role: 'status', text: tr('Loading payer allocation breakdown…', 'পরিশোধকারীর বরাদ্দ বিবরণ লোড হচ্ছে…') };
      case 'pending_identity':
        return { role: 'status', text: tr('Verifying account identity before loading payer allocations…', 'পরিশোধকারীর বরাদ্দ লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…') };
      case 'error':
        return { role: 'alert', text: tr('Payer allocation breakdown unavailable. Recorded payments could not be loaded.', 'পরিশোধকারীর বরাদ্দ বিবরণ পাওয়া যায়নি। সংরক্ষিত পেমেন্ট লোড হয়নি।') };
      case 'recipient_only':
        return { role: 'status', text: tr('No payer allocations initiated by you for this year. Received allocations paid on your behalf remain separate.', 'এই করবর্ষে আপনার শুরু করা পরিশোধকারীর কোনো বরাদ্দ নেই। আপনার পক্ষে প্রাপ্ত বরাদ্দ পৃথকভাবে দেখানো হয়েছে।') };
      default:
        return { role: 'status', text: tr('No payer allocations to chart for this year.', 'এই করবর্ষে দেখানোর মতো পরিশোধকারীর বরাদ্দ নেই।') };
    }
  })();

  return { relNotice, rankNotice, svcNotice, payerRoleNotice };
}
