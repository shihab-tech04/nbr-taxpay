import type { Language } from '../types/tax';

export const SAVED_DRAFTS_COPY: Record<Language, {
  title: string;
  refresh: string;
  loading: string;
  loginRequired: string;
  loadError: string;
  emptyDescription: string;
  startPayment: string;
  missingDraftError: string;
  openFailedError: string;
  deleteFailedError: string;
  datePrefix: string;
  continueWork: string;
  opening: string;
  delete: string;
  confirmDelete: string;
  cancel: string;
  forPrefix: string;
}> = {
  en: {
    title: 'Saved payment drafts',
    refresh: 'Refresh',
    loading: 'Loading saved payment drafts…',
    loginRequired: 'Log in to view this account’s saved drafts.',
    loadError: 'Drafts could not be loaded. Try again.',
    emptyDescription: 'No saved payment drafts yet. Start a payment and select Save Draft to continue later.',
    startPayment: 'Start a payment',
    missingDraftError: 'This draft is no longer available. Refresh your drafts.',
    openFailedError: 'Draft could not be opened.',
    deleteFailedError: 'Draft could not be deleted.',
    datePrefix: 'Saved',
    continueWork: 'Continue',
    opening: 'Opening…',
    delete: 'Delete',
    confirmDelete: 'Confirm delete',
    cancel: 'Cancel',
    forPrefix: 'For',
  },
  bn: {
    title: 'সংরক্ষিত পেমেন্ট খসড়া',
    refresh: 'নতুন করে লোড',
    loading: 'সংরক্ষিত পেমেন্ট খসড়া লোড হচ্ছে…',
    loginRequired: 'এই অ্যাকাউন্টের সংরক্ষিত খসড়া দেখতে লগইন করুন।',
    loadError: 'খসড়াগুলো লোড করা যায়নি। আবার চেষ্টা করুন।',
    emptyDescription: 'এখনো কোনো পেমেন্ট খসড়া নেই। পেমেন্ট শুরু করে খসড়া সংরক্ষণ করলে পরে আবার চালু করতে পারবেন।',
    startPayment: 'পেমেন্ট শুরু করুন',
    missingDraftError: 'এই খসড়াটি আর পাওয়া যাচ্ছে না। খসড়াগুলো নতুন করে লোড করুন।',
    openFailedError: 'খসড়া খোলা যায়নি।',
    deleteFailedError: 'খসড়া মুছে ফেলা যায়নি।',
    datePrefix: 'সংরক্ষিত',
    continueWork: 'চালিয়ে যান',
    opening: 'খোলা হচ্ছে…',
    delete: 'মুছুন',
    confirmDelete: 'মুছে ফেলা নিশ্চিত করুন',
    cancel: 'বাতিল',
    forPrefix: 'প্রাপক',
  },
};

export const PAYMENT_DETAIL_COPY: Record<Language, {
  unableToLoadCertificate: string;
  documentNotReady: string;
  certificateActionFailed: string;
  certificateUnavailable: string;
  loadingCertificate: string;
  noChallanSelected: string;
  selectRecordHint: string;
  backToHome: string;
  backToDashboard: string;
  backToHistory: string;
}> = {
  en: {
    unableToLoadCertificate: 'Unable to load payment certificate.',
    documentNotReady: 'Document is not ready.',
    certificateActionFailed: 'Certificate action failed.',
    certificateUnavailable: 'Payment certificate unavailable',
    loadingCertificate: 'Loading payment certificate…',
    noChallanSelected: 'No challan selected',
    selectRecordHint: 'Select a payment record from the originating list to inspect its details.',
    backToHome: 'Back to home',
    backToDashboard: 'Back to dashboard',
    backToHistory: 'Back to payment history',
  },
  bn: {
    unableToLoadCertificate: 'পেমেন্ট সনদ লোড করা যায়নি।',
    documentNotReady: 'নথিটি এখনো প্রস্তুত নয়।',
    certificateActionFailed: 'সনদের কার্যক্রম সম্পন্ন করা যায়নি।',
    certificateUnavailable: 'পেমেন্ট সনদ পাওয়া যাচ্ছে না',
    loadingCertificate: 'পেমেন্ট সনদ লোড হচ্ছে…',
    noChallanSelected: 'কোনো চালান নির্বাচন করা হয়নি',
    selectRecordHint: 'বিস্তারিত দেখতে মূল তালিকা থেকে একটি পেমেন্ট রেকর্ড নির্বাচন করুন।',
    backToHome: 'মূল পাতায় ফিরুন',
    backToDashboard: 'ড্যাশবোর্ডে ফিরুন',
    backToHistory: 'পেমেন্ট ইতিহাসে ফিরুন',
  },
};

export const CERTIFICATES_NOTICE_COPY: Record<Language, {
  issuedTitle: string;
  issuedNotice: string;
}> = {
  en: {
    issuedTitle: 'Issued tax credit certificates',
    issuedNotice: 'No issuer-verified tax credit certificates are available for this account. Government-issued certificates can be viewed and downloaded only after the issuing service is connected and ownership is verified. Payment summaries below are not tax credit certificates.',
  },
  bn: {
    issuedTitle: 'ইস্যুকৃত কর ক্রেডিট সনদপত্র',
    issuedNotice: 'এই অ্যাকাউন্টে ইস্যুকারী কর্তৃপক্ষের যাচাইকৃত কর ক্রেডিট সনদপত্র নেই। ইস্যুকারী সেবা সংযুক্ত ও মালিকানা যাচাই হলে সনদপত্র দেখা ও ডাউনলোড করা যাবে। নিচের পেমেন্ট সারসংক্ষেপ কর ক্রেডিট সনদপত্র নয়।',
  },
};
