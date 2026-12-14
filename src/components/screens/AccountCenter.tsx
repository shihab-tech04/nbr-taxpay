import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, CircleUserRound, LogOut, RefreshCcw, Settings2, ShieldAlert } from 'lucide-react';
import { supabase, backendConfigured } from '../../services/supabaseClient';
import {claimPendingOfficeCorrections} from '../../services/officeCorrectionClaim';
import { useAccountIdentity, signOutApplicationAccount } from '../../services/accountIdentity';
import {recordAccountActivity} from '../../services/accountActivity';
import { useTaxState } from '../../services/taxState';
import { useDemoSqlProfileAndServiceRecords } from '../../services/demoSqlProfiles';
import { TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import {AccountRecentActivity} from './AccountRecentActivity';
import {TaxpayerTinInformation} from './TaxpayerTinInformation';
import {loadTaxpayerRegistrationProfile} from '../../services/taxpayerRegistrationProfile';
import {loadAuthenticatedRegistrationProfile} from '../../services/authenticatedRegistrationProfile';
import type {TaxpayerTinProfile} from '../../contracts/taxpayerTinProfile';
import { SessionPaymentNotifications } from './SessionPaymentNotifications';
import {TaxPayActiveFilterChips,TaxPayDataGrid,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {MaskedProfileValue,sensitiveProfileKind} from '../ui/MaskedProfileValue';
import {UiButton,UiInput,UiSelect} from '../ui/Controls';
import {formatUiDateOnly} from '../../utils/timeFormat';
import {countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';

export type AccountPage = 'profile' | 'settings' | 'notifications';
type DraftNotice = { id: string; owner_uid: string; created_at: string; category: string; assessment_year: string };
type ReviewNotice = {
  id: string;
  request_id: string | null;
  event_id?: string | null;
  correction_inquiry_id?: string | null;
  correction_decision_id?: string | null;
  correction_reference?: string | null;
  message_code: string;
  is_read: boolean;
  created_at: string;
};

const reviewNoticeSelect = 'id,request_id,event_id,message_code,is_read,created_at,correction_inquiry_id,correction_decision_id';
const legacyReviewNoticeSelect = 'id,request_id,event_id,message_code,is_read,created_at';

function missingCorrectionNoticeColumns(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (
    error.code === '42703' || error.code === 'PGRST204' ||
    /column .* does not exist|could not find .* column|schema cache/i.test(error.message ?? '')
  ));
}

async function readReviewNotices(client: NonNullable<typeof supabase>, uid: string): Promise<ReviewNotice[]> {
  const query = (select: string) => client.from('taxpay_in_app_notifications').select(select)
    .eq('recipient_uid', uid).order('created_at', { ascending: false }).limit(50);
  let result = await query(reviewNoticeSelect);
  // Keep existing payment review notices readable before WS3's additive
  // correction-notification migration reaches the hosted schema.
  if (result.error && missingCorrectionNoticeColumns(result.error)) result = await query(legacyReviewNoticeSelect);
  if (result.error) throw result.error;

  const notices = (result.data ?? []) as unknown as ReviewNotice[];
  const inquiryIds = [...new Set(notices
    .filter(item => item.message_code.startsWith('CORRECTION_'))
    .map(item => item.correction_inquiry_id)
    .filter((id): id is string => Boolean(id)))];
  if (!inquiryIds.length) return notices;

  const references = await client.from('taxpay_correction_inquiries')
    .select('inquiry_id,original_reference')
    .eq('requester_uid', uid).in('inquiry_id', inquiryIds);
  if (references.error) throw references.error;
  const byInquiry = new Map((references.data ?? []).map(row => [row.inquiry_id, row.original_reference]));
  return notices.map(item => item.correction_inquiry_id
    ? { ...item, correction_reference: byInquiry.get(item.correction_inquiry_id) ?? null }
    : item);
}

const I18N = {
  en: {
    profile: 'Profile', settings: 'Profile settings', notifications: 'Notifications',
    intro: 'Application account · e-TIN not linked',
    guest: 'Log in to view your account.',
    demo: 'Profile', demoNotice: 'Account details',
    unavailable: 'Log in is currently unavailable.',
    email: 'Account email', name: 'Display name', joined: 'Account created', verified: 'Email confirmed', noName: 'Not set',
    unverified: 'Not confirmed', accountId: 'Application account ID', save: 'Save preferences', saving: 'Saving…',
    preferences: 'Preferences', language: 'Interface language', alertsEnabled: 'Show my in-app draft notifications',
    alertsHelp: 'In-app notifications only.',
    notificationsTitle: 'Account notifications', noticesInfo: 'Your private draft activity and officer review updates. Review actions do not confirm a payment.',
    reviewTitle: 'Officer review updates', reviewLabel: 'Non-financial review',
    reviewReceived: 'Review request submitted', reviewAcknowledged: 'Officer acknowledged your request',
    reviewInfo: 'Officer requested additional information', reviewClosed: 'Officer completed the review',
    correctionOfficeInitiated: 'Office initiated correction review',
    correctionMakerAcknowledged: 'Correction request acknowledged', correctionReviewerVerified: 'Correction review verified',
    correctionApproverClosed: 'Correction review closed', correctionApproved: 'Correction request approved', correctionRejected: 'Correction request rejected',
    noNotices: 'No stored draft activity for this account.', noDemoNotices: 'No notifications yet.',
    load: 'Loading private activity…', loadError: 'Could not load notifications. Try again.',
    retry: 'Retry', markRead: 'Mark all as viewed', viewed: 'Viewed', new: 'New', draft: 'Draft saved',
    draftCaption: 'No payment made.', settingsSaved: 'Preferences saved to your application account.',
    readSaved: 'Notification viewing status saved to your account.', saveFailed: 'Could not save. Please retry.',
    logout: 'Log out', logoutFailed: 'Log out failed. Your account may still be logged in.',
    loggedOut: 'Logged out of this browser session.', accountAccess: 'Account login', exitDemo: 'Exit workspace',
    english: 'English', bangla: 'বাংলা', off: 'In-app notifications are turned off in this account. You can enable them under Profile settings.',
    consent: 'Changes apply to this account only.'
  },
  bn: {
    profile: 'প্রোফাইল', settings: 'প্রোফাইল সেটিংস', notifications: 'বিজ্ঞপ্তি',
    intro: 'অ্যাপ অ্যাকাউন্ট · ই-টিআইএন সংযুক্ত নয়',
    guest: 'অ্যাকাউন্ট দেখতে লগইন করুন।',
    demo: 'প্রোফাইল', demoNotice: 'অ্যাকাউন্টের বিবরণ',
    unavailable: 'লগইন আপাতত চালু নেই।',
    email: 'অ্যাকাউন্ট ইমেইল', name: 'প্রদর্শিত নাম', joined: 'অ্যাকাউন্ট তৈরির তারিখ', verified: 'ইমেইল নিশ্চিতকরণ', noName: 'দেওয়া হয়নি',
    unverified: 'নিশ্চিত হয়নি', accountId: 'অ্যাপ অ্যাকাউন্ট আইডি', save: 'পছন্দ সংরক্ষণ', saving: 'সংরক্ষণ হচ্ছে…',
    preferences: 'পছন্দসমূহ', language: 'ইন্টারফেসের ভাষা', alertsEnabled: 'আমার ড্রাফটের ইন-অ্যাপ বিজ্ঞপ্তি দেখান',
    alertsHelp: 'শুধু অ্যাপের বিজ্ঞপ্তি।',
    notificationsTitle: 'অ্যাকাউন্টের বিজ্ঞপ্তি', noticesInfo: 'আপনার ব্যক্তিগত খসড়া ও কর্মকর্তার পর্যালোচনার খবর। পর্যালোচনা মানে অর্থ পরিশোধ নিশ্চিত হওয়া নয়।',
    reviewTitle: 'কর্মকর্তার পর্যালোচনার হালনাগাদ', reviewLabel: 'অ-আর্থিক পর্যালোচনা',
    reviewReceived: 'রিভিউ অনুরোধ জমা হয়েছে', reviewAcknowledged: 'কর্মকর্তা অনুরোধ গ্রহণ করেছেন',
    reviewInfo: 'কর্মকর্তা অতিরিক্ত তথ্য চেয়েছেন', reviewClosed: 'কর্মকর্তা পর্যালোচনা শেষ করেছেন',
    correctionOfficeInitiated: 'অফিস থেকে সংশোধন পর্যালোচনা শুরু হয়েছে',
    correctionMakerAcknowledged: 'সংশোধনের অনুরোধ গ্রহণ করা হয়েছে', correctionReviewerVerified: 'সংশোধন পর্যালোচনা যাচাই হয়েছে',
    correctionApproverClosed: 'সংশোধন পর্যালোচনা শেষ হয়েছে', correctionApproved: 'সংশোধনের অনুরোধ অনুমোদিত হয়েছে', correctionRejected: 'সংশোধনের অনুরোধ প্রত্যাখ্যান করা হয়েছে',
    noNotices: 'এই অ্যাকাউন্টে সংরক্ষিত ড্রাফটের কার্যক্রম নেই।', noDemoNotices: 'এখনো কোনো বিজ্ঞপ্তি নেই।',
    load: 'ব্যক্তিগত কার্যক্রম লোড হচ্ছে…', loadError: 'বিজ্ঞপ্তি লোড করা যায়নি। আবার চেষ্টা করুন।',
    retry: 'আবার চেষ্টা', markRead: 'সবগুলো দেখা হয়েছে', viewed: 'দেখা', new: 'নতুন', draft: 'খসড়া সংরক্ষিত',
    draftCaption: 'কোনো পেমেন্ট হয়নি।', settingsSaved: 'অ্যাপ অ্যাকাউন্টে পছন্দ সংরক্ষিত হয়েছে।',
    readSaved: 'অ্যাকাউন্টে বিজ্ঞপ্তি দেখার অবস্থা সংরক্ষিত হয়েছে।', saveFailed: 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',
    logout: 'লগআউট', logoutFailed: 'লগআউট ব্যর্থ। অ্যাকাউন্ট এখনো খোলা থাকতে পারে।',
    loggedOut: 'এই ব্রাউজার থেকে লগআউট হয়েছে।', accountAccess: 'অ্যাকাউন্টে প্রবেশ', exitDemo: 'ওয়ার্কস্পেস থেকে বের হন',
    english: 'English', bangla: 'বাংলা', off: 'এই অ্যাকাউন্টে ইন-অ্যাপ বিজ্ঞপ্তি বন্ধ। প্রোফাইল সেটিংস থেকে চালু করতে পারবেন।',
    consent: 'পরিবর্তন শুধু এই অ্যাকাউন্টের জন্য।'
  }
} as const;

export function AccountCenter({ page }: { page: AccountPage }) {
  const { language, setLanguage, navigate, userRole, setUserRole, taxpayerProfile, previewAccount, logoutPreviewAccount } = useTaxState();
  const { user, loading } = useAccountIdentity();
  const demoSql = useDemoSqlProfileAndServiceRecords(previewAccount?.id ?? null);
  const t = I18N[language];
  const sample = ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'].includes(userRole);
  const [name, setName] = useState('');
  const [showNotifications, setShowNotifications] = useState(true);
  const [preferredLanguage, setPreferredLanguage] = useState<'en'|'bn'>(language);
  const [settingsOwnerUid,setSettingsOwnerUid] = useState<string | null>(null);
  const settingsReady = Boolean(user && settingsOwnerUid === user.id);
  // Private records are coupled to the Auth owner at render time, before
  // effects reset state on account change.
  const [noticeSnapshot, setNoticeSnapshot] = useState<{
    ownerUid: string; drafts: DraftNotice[]; reviews: ReviewNotice[];
  } | null>(null);
  const notices = noticeSnapshot && noticeSnapshot.ownerUid === user?.id ? noticeSnapshot.drafts : [];
  const reviewNotices = noticeSnapshot && noticeSnapshot.ownerUid === user?.id ? noticeSnapshot.reviews : [];
  const currentUidRef = useRef(user?.id ?? null);
  currentUidRef.current = user?.id ?? null;
  const isCurrentUid = (uid: string) => currentUidRef.current === uid;
  const [loadState, setLoadState] = useState<'idle'|'loading'|'error'|'ready'>('idle');
  const [revision, setRevision] = useState(0);
  const [notificationSearch,setNotificationSearch]=useState('');
  const [notificationFiltersOpen,setNotificationFiltersOpen]=useState(false);
  const [notificationCategory,setNotificationCategory]=useState<'all'|'reviews'|'drafts'>('all');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; content: string } | null>(null);
  const [previewSigningOut,setPreviewSigningOut]=useState(false);
  const [registrationRetry,setRegistrationRetry]=useState(0);
  const [registrationSnapshot,setRegistrationSnapshot]=useState<{
    ownerKey:string;status:'loading'|'ready'|'unlinked'|'error';record:TaxpayerTinProfile|null;
  }|null>(null);
  const registrationOwnerKey=user?.id?'auth:'+user.id:previewAccount?.id==='user1'?'preview:user1':null;
  const registrationRecord=registrationOwnerKey&&registrationSnapshot?.ownerKey===registrationOwnerKey&&registrationSnapshot.status==='ready'
    ?registrationSnapshot.record:null;
  const registrationStatus=registrationOwnerKey&&registrationSnapshot?.ownerKey===registrationOwnerKey
    ?registrationSnapshot.status:null;
  const title = page === 'profile' ? t.profile : page === 'settings' ? t.settings : t.notifications;
  const allowed = user?.user_metadata?.taxpay_in_app_notifications !== false;
  const readAt = typeof user?.user_metadata?.taxpay_notifications_read_at === 'string'
    ? Date.parse(user.user_metadata.taxpay_notifications_read_at) : NaN;

  useEffect(()=>{
    if(page!=='profile'||!registrationOwnerKey){setRegistrationSnapshot(null);return;}
    let active=true;
    const ownerKey=registrationOwnerKey;
    setRegistrationSnapshot({ownerKey,status:'loading',record:null});
    const load=user?.id
      ?loadAuthenticatedRegistrationProfile(user.id)
      :loadTaxpayerRegistrationProfile('user1').then(snapshot=>snapshot?.profile??null);
    void load.then(record=>{
      if(active)setRegistrationSnapshot({ownerKey,status:record?'ready':'unlinked',record});
    }).catch(()=>{
      if(active)setRegistrationSnapshot({ownerKey,status:'error',record:null});
    });
    return()=>{active=false;};
  },[page,registrationOwnerKey,registrationRetry]);

  useEffect(() => {
    setName(typeof user?.user_metadata?.taxpay_display_name === 'string'
      ? user.user_metadata.taxpay_display_name : '');
    setShowNotifications(user?.user_metadata?.taxpay_in_app_notifications !== false);
    const storedLanguage = user?.user_metadata?.taxpay_language;
    setPreferredLanguage(storedLanguage === 'bn' || storedLanguage === 'en' ? storedLanguage : language);
    setSettingsOwnerUid(user?.id ?? null);
    setBusy(false);
    setFeedback(null);
  }, [user?.id]);

  useEffect(() => {
    if (page !== 'notifications' || !user || !allowed) {
      setNoticeSnapshot(null);
      setLoadState('idle');
      return;
    }
    const client = supabase;
    if (!client) return;
    let active = true;
    const uid = user.id;
    setNoticeSnapshot(null);
    setLoadState('loading');
    const refreshNotices = () => (async () => {
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError || auth.user?.id !== uid) throw new Error('Account session expired');
      await claimPendingOfficeCorrections(client);
      const [draftResult, reviewResult] = await Promise.all([
        client.from('taxpay_payment_drafts').select('id,owner_uid,created_at,category,assessment_year')
          .eq('owner_uid', uid).order('created_at', { ascending: false }).limit(30),
        readReviewNotices(client, uid)
      ]);
      if (draftResult.error) throw draftResult.error;
      const { data: stillCurrent, error: rereadError } = await client.auth.getUser();
      if (rereadError || stillCurrent.user?.id !== uid) throw new Error('Account session changed');
      if (!active) return;
      if (!isCurrentUid(uid)) return;
      setNoticeSnapshot({ownerUid: uid,
        drafts: (draftResult.data ?? []).filter((item: DraftNotice) => item.owner_uid === uid),
        reviews: reviewResult});
      setLoadState('ready');
    })().catch(() => { if (active && isCurrentUid(uid)) { setNoticeSnapshot(null); setLoadState('error'); } });
    void refreshNotices();
    // New non-financial officer updates arrive without requiring a page reload.
    // Every poll revalidates the currently authenticated owner before and after SQL reads.
    const poll = window.setInterval(() => { void refreshNotices(); }, 12000);
    return () => { active = false; window.clearInterval(poll); };
  }, [page, user?.id, allowed, revision]);

  const savePreferences = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !supabase || !settingsReady) return;
    const requestUid = user.id;
    if (name.trim().length > 80) { setFeedback({error:true,content:t.saveFailed}); return; }
    setBusy(true); setFeedback(null);
    try {
      const { data: current, error: identityError } = await supabase.auth.getUser();
      if (identityError || current.user?.id !== user.id) throw new Error('Session changed');
      const { data: updated, error } = await supabase.auth.updateUser({ data: {
        taxpay_display_name: name.trim(),
        taxpay_in_app_notifications: showNotifications,
        taxpay_language: preferredLanguage
      }});
      if (error) throw error;
      if (!isCurrentUid(requestUid)) return;
      if (updated.user?.id !== requestUid ||
          updated.user.user_metadata?.taxpay_display_name !== name.trim() ||
          updated.user.user_metadata?.taxpay_in_app_notifications !== showNotifications ||
          updated.user.user_metadata?.taxpay_language !== preferredLanguage)
        throw new Error('Account settings were not confirmed.');
      void recordAccountActivity(requestUid,'PROFILE_SAVED','account_settings').catch(()=>undefined);
      if (!isCurrentUid(requestUid)) return;
      setLanguage(preferredLanguage);
      setFeedback({error:false,content:I18N[preferredLanguage].settingsSaved});
    } catch { if (isCurrentUid(requestUid)) setFeedback({error:true,content:t.saveFailed}); }
    finally { if (isCurrentUid(requestUid)) setBusy(false); }
  };

  const markViewed = async () => {
    if (!user || !supabase || loadState !== 'ready' || noticeSnapshot?.ownerUid !== user.id) return;
    const requestUid = user.id;
    setBusy(true); setFeedback(null);
    try {
      const { data: current, error: identityError } = await supabase.auth.getUser();
      if (identityError || current.user?.id !== user.id) throw new Error('Session changed');
      const { error } = await supabase.auth.updateUser({ data: {
        taxpay_notifications_read_at: new Date().toISOString()
      }});
      if (error) throw error;
      if (!isCurrentUid(requestUid)) return;
      const {data: session, error: sessionError} = await supabase.auth.getUser();
      if (sessionError || session.user?.id !== requestUid || !isCurrentUid(requestUid))
        throw new Error('Account session changed');
      const unread = reviewNotices.filter(n=>!n.is_read).map(n=>n.id);
      if (unread.length) {
        const { data: updated, error: reviewError } = await supabase.from('taxpay_in_app_notifications')
          .update({is_read:true}).eq('recipient_uid', requestUid).in('id',unread).select('id');
        if (!isCurrentUid(requestUid)) return;
        if (reviewError || updated?.length !== unread.length) throw new Error('Review notice read-back not confirmed');
        setNoticeSnapshot(prev=>prev?.ownerUid===requestUid
          ?{...prev,reviews:prev.reviews.map(n=>unread.includes(n.id)?{...n,is_read:true}:n)}:prev);
      }
      if (isCurrentUid(requestUid)) setFeedback({error:false,content:t.readSaved});
    } catch { if (isCurrentUid(requestUid)) setFeedback({error:true,content:t.saveFailed}); }
    finally { if (isCurrentUid(requestUid)) setBusy(false); }
  };

  const signOut = async () => {
    if (!user) return;
    const requestUid=user.id;
    setBusy(true); setFeedback(null);
    try {
      const result = await signOutApplicationAccount();
      // Successful sign-out makes the Auth owner null. A different *non-null*
      // owner means a second account took over; the old response cannot navigate
      // or change that account's settings/feedback.
      if(currentUidRef.current && !isCurrentUid(requestUid))return;
      if (!result.ok) throw new Error(result.error);
      setNoticeSnapshot(null); setUserRole('GUEST'); setFeedback({error:false,content:t.loggedOut});
      navigate('home-2');
    } catch {
      if(!currentUidRef.current || isCurrentUid(requestUid))
        setFeedback({error:true,content:t.logoutFailed});
    } finally {
      if(!currentUidRef.current || isCurrentUid(requestUid))setBusy(false);
    }
  };

  const date = (value?: string | null) => {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    return formatUiDateOnly(value, language);
  };
  const normalizedNotificationSearch=notificationSearch.trim().toLocaleLowerCase(language==='bn'?'bn-BD':'en-GB');
  const filteredReviewNotices=notificationCategory==='drafts'?[]:reviewNotices.filter(item=>
    !normalizedNotificationSearch || [item.request_id ?? '',item.correction_reference ?? '',item.message_code,
      date(item.created_at)].some(text=>text.toLocaleLowerCase().includes(normalizedNotificationSearch)));
  const filteredDraftNotices=notificationCategory==='reviews'?[]:notices.filter(item=>
    !normalizedNotificationSearch || [item.category,item.assessment_year,item.id,
      date(item.created_at)].some(text=>text.toLocaleLowerCase().includes(normalizedNotificationSearch)));
  const sampleOnly = !user && sample;
  // Preserve account metadata under the one authorized profile composition.
  // It must not be rendered again as a detached standalone card.
  const accountDetails = user && page === 'profile' ? (
    <div className="space-y-3" data-testid="profile-integrated-account-details">
                <h2>{language === 'bn' ? 'অ্যাকাউন্টের তথ্য' : 'Account details'}</h2>
                <dl className="taxpayer-account-facts">
                  <div><dt>{t.name}</dt><dd>{typeof user.user_metadata?.taxpay_display_name === 'string' && user.user_metadata.taxpay_display_name.trim() ? user.user_metadata.taxpay_display_name : t.noName}</dd></div>
                  <div><dt>{t.email}</dt><dd>{user.email
                     ?<MaskedProfileValue value={user.email} kind="email" label={t.email} language={language} allowCopy/>
                     :'—'}</dd></div>
                  <div><dt>{t.verified}</dt><dd>{user.email_confirmed_at ? date(user.email_confirmed_at) : t.unverified}</dd></div>
                  <div><dt>{t.joined}</dt><dd>{date(user.created_at)}</dd></div>
                  <div><dt>{t.accountId}</dt><dd className="taxpayer-account-id">{user.id}</dd></div>
                </dl>
                <p className="taxpayer-account-notice"><ShieldAlert size={17} aria-hidden />{t.consent}</p>
              </div>
  ) : null;
  return (
    <TaxpayerPageShell as="section" className="taxpayer-account-center" lang={language} aria-labelledby="taxpay-account-title">
      <TaxpayerPageHeading id="taxpay-account-title" className="taxpayer-account-heading"
        title={title} description={t.intro} />
      <nav className="taxpayer-account-tabs" aria-label={language === 'bn' ? 'অ্যাকাউন্ট পৃষ্ঠা' : 'Account pages'}>
        {(['profile','notifications','settings'] as const).map(route => (
          <button type="button" key={route} aria-current={page === route ? 'page' : undefined}
            onClick={() => navigate('account_' + route)}>
            {route === 'profile' ? <CircleUserRound size={17} aria-hidden /> :
              route === 'notifications' ? <Bell size={17} aria-hidden /> : <Settings2 size={17} aria-hidden />}
            {route === 'profile' ? t.profile : route === 'notifications' ? t.notifications : t.settings}
          </button>
        ))}
      </nav>
      {loading ? <p role="status" className="taxpayer-account-panel">{language === 'bn' ? 'অ্যাকাউন্ট যাচাই হচ্ছে…' : 'Checking account…'}</p>
        : !user ? (
          <section className="taxpayer-account-panel">
            <h2>{sampleOnly ? t.demo : t.accountAccess}</h2>
            <p>{sampleOnly ? t.demoNotice : !backendConfigured ? t.unavailable : t.guest}</p>
            {sampleOnly && page === 'profile' && (
              <>
                {previewAccount && demoSql.status === 'loading' && <p role="status">{language === 'bn' ? 'প্রোফাইল লোড হচ্ছে…' : 'Loading profile…'}</p>}
                {previewAccount && demoSql.status === 'error' && <p role="alert">{language === 'bn' ? 'প্রোফাইল পাওয়া যাচ্ছে না।' : 'Profile unavailable.'} {demoSql.error}</p>}
                {previewAccount && demoSql.status === 'ready' && !demoSql.profile && <p role="status">{language === 'bn' ? 'এই অ্যাকাউন্টের প্রোফাইল পাওয়া যায়নি।' : 'No profile found for this account.'}</p>}
                <dl className="taxpayer-account-facts">
                  {previewAccount && <div><dt>{language === 'bn' ? 'ইউজার আইডি' : 'User ID'}</dt><dd>{previewAccount.id}</dd></div>}
                    <div><dt>{t.name}</dt><dd>{previewAccount ? (language === 'bn' ? previewAccount.nameBn : previewAccount.nameEn) : demoSql.profile ? ((language === 'bn' ? demoSql.profile.nameBn : demoSql.profile.nameEn) ?? '—') : (language === 'bn' ? taxpayerProfile.nameBn : taxpayerProfile.nameEn)}</dd></div>
                    <div><dt>{language === 'bn' ? 'অ্যাকাউন্টের ধরন' : 'Account type'}</dt><dd>{previewAccount?.role ?? demoSql.profile?.roleCode ?? taxpayerProfile.type}</dd></div>
                    {(previewAccount || demoSql.profile) && <>
                      <div><dt>{language === 'bn' ? 'সেবার ধরন' : 'Service focus'}</dt><dd>{previewAccount ? (language === 'bn' ? previewAccount.focusBn : previewAccount.focusEn) : ((language === 'bn' ? demoSql.profile?.focusBn : demoSql.profile?.focusEn) ?? '—')}</dd></div>
                      <div><dt>{language === 'bn' ? 'করদাতা রেফারেন্স' : 'Taxpayer reference'}</dt><dd>{(()=>{
                         const tin=previewAccount?.tin ?? demoSql.profile?.tinStub ?? null;
                         const kind=typeof tin==='string'?sensitiveProfileKind('tin',tin):null;
                         return tin&&kind?<MaskedProfileValue value={tin} kind={kind}
                           label={language==='bn'?'করদাতা রেফারেন্স':'Taxpayer reference'} language={language} allowCopy profileContext/>:tin??'—';
                       })()}</dd></div>
                      <div><dt>{language === 'bn' ? 'কর সার্কেল' : 'Tax circle'}</dt><dd>{previewAccount?.taxCircle ?? demoSql.profile?.jurisdictionLabel ?? '—'}</dd></div>
                    </>}
                </dl>
                {previewAccount && <TaxpayerTinInformation language={language} record={registrationRecord} />}
              </>
            )}
            {sampleOnly && page === 'settings' && (
              <div className="taxpayer-account-fields">
                <label htmlFor="taxpay-demo-language">{t.language}</label>
                <UiSelect id="taxpay-demo-language" value={language} onChange={e => setLanguage(e.target.value as 'en'|'bn')}>
                  <option value="en">{t.english}</option><option value="bn">{t.bangla}</option>
                </UiSelect>
                <p>{t.consent}</p>
              </div>
            )}
            {page === 'notifications' && <p role="status">{t.noDemoNotices}</p>}
            <div className="taxpayer-account-actions">
              {!previewAccount && <UiButton variant="primary" onClick={() => navigate('taxpayer_login')}>{t.accountAccess}</UiButton>}
              {sampleOnly && <UiButton variant="outline" className="taxpayer-account-secondary" disabled={previewSigningOut} onClick={async () => {
                if (!previewAccount) { setUserRole('GUEST'); navigate('home-2'); return; }
                setPreviewSigningOut(true);
                setFeedback(null);
                try { await logoutPreviewAccount(); }
                catch { setFeedback({error:true,content:language==='bn'
                  ?'আপনার ভাষা বা তালিকার পরিবর্তন সংরক্ষিত হয়নি। আবার লগআউট করুন।'
                  :'Your language or list changes could not be saved. Retry logging out.'}); }
                finally { setPreviewSigningOut(false); }
              }}>{previewAccount ? t.logout : t.exitDemo}</UiButton>}
            </div>
          </section>
        ) : (
          <>
            {page === 'profile' && <AccountRecentActivity ownerUid={user.id} language={language}/>}
            {page === 'profile' && registrationStatus==='loading' && <p role="status" className="taxpayer-account-panel">{language==='bn'?'করদাতার নিবন্ধন তথ্য যাচাই হচ্ছে…':'Checking taxpayer registration information…'}</p>}
            {page === 'profile' && registrationStatus==='error' && <div className="taxpayer-account-panel"><p role="alert">{language==='bn'?'নিবন্ধন তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।':'Registration information could not be loaded. Retry.'}</p><UiButton variant="outline" onClick={()=>setRegistrationRetry(value=>value+1)}>{t.retry}</UiButton></div>}
            {page === 'profile' && <TaxpayerTinInformation key={user.id} language={language} record={registrationRecord} accountDetails={accountDetails} />}
            {(page === 'profile' || page === 'settings') && (
              <form className="taxpayer-account-panel taxpayer-account-fields" onSubmit={savePreferences}>
                <h2>{t.preferences}</h2>
                <label htmlFor="taxpay-profile-display-name">{t.name}</label>
                <UiInput id="taxpay-profile-display-name" maxLength={80} autoComplete="nickname"
                  value={settingsReady ? name : (typeof user.user_metadata?.taxpay_display_name === 'string' ? user.user_metadata.taxpay_display_name : '')}
                  onChange={e => setName(e.target.value)} />
                <label htmlFor="taxpay-profile-language">{t.language}</label>
                <UiSelect id="taxpay-profile-language" value={settingsReady ? preferredLanguage : (user.user_metadata?.taxpay_language === 'bn' ? 'bn' : user.user_metadata?.taxpay_language === 'en' ? 'en' : language)}
                  onChange={e => setPreferredLanguage(e.target.value as 'en'|'bn')}>
                  <option value="en">{t.english}</option><option value="bn">{t.bangla}</option>
                </UiSelect>
                <label className="taxpayer-account-toggle">
                  <input type="checkbox" checked={settingsReady ? showNotifications : user.user_metadata?.taxpay_in_app_notifications !== false}
                    onChange={e=>setShowNotifications(e.target.checked)}/>
                  <span>{t.alertsEnabled}</span>
                </label>
                <p>{t.alertsHelp}</p>
                <p>{t.consent}</p>
                <UiButton type="submit" variant="primary" disabled={busy || !settingsReady}>{busy ? t.saving : t.save}</UiButton>
              </form>
            )}
            {page === 'notifications' && (
              <section className="taxpayer-account-panel taxpay-office-register-frame">
                <TaxPayOfficeRegisterToolbar
                  language={language}
                  title={t.notificationsTitle}
                  description={t.noticesInfo}
                  count={allowed && loadState === 'ready' && noticeSnapshot?.ownerUid === user.id ? filteredReviewNotices.length+filteredDraftNotices.length : 0}
                  total={allowed && loadState === 'ready' && noticeSnapshot?.ownerUid === user.id ? reviewNotices.length+notices.length : 0}
                  countLabel={language==='bn'?'রেকর্ড':'Records'}
                  searchValue={notificationSearch}
                  onSearchChange={setNotificationSearch}
                  searchLabel={language==='bn'?'বিজ্ঞপ্তি খুঁজুন':'Search account notifications'}
                  searchPlaceholder={language==='bn'?'রেফারেন্স, খাত বা অবস্থা':'Search reference, category or status'}
                  filtersOpen={notificationFiltersOpen}
                  onToggleFilters={()=>setNotificationFiltersOpen(open=>!open)}
                  filterLabel={language==='bn'?'ফিল্টার':'Filter'}
                  activeFilterCount={countActiveTableFilters([notificationCategory])}
                  onDownload={()=>downloadTableCsv(
                    'Sohojkor_account_notifications.csv',
                    [language==='bn'?'ধরন':'Type',language==='bn'?'রেফারেন্স':'Reference',language==='bn'?'তারিখ':'Date',language==='bn'?'অবস্থা':'Status'],
                    [
                      ...filteredReviewNotices.map(item=>[t.reviewTitle,item.correction_reference??item.request_id??'—',date(item.created_at),item.is_read?t.viewed:t.new]),
                      ...filteredDraftNotices.map(item=>[t.draft,item.category+' · '+item.assessment_year,date(item.created_at),!Number.isFinite(readAt)||Date.parse(item.created_at)>readAt?t.new:t.viewed]),
                    ],
                  )}
                  downloadLabel={language==='bn'?'অ্যাকাউন্টের বিজ্ঞপ্তি CSV ডাউনলোড':'Download account notifications CSV'}
                  downloadDisabled={!allowed || loadState !== 'ready' || (filteredReviewNotices.length+filteredDraftNotices.length)===0}
                  actions={allowed && loadState === 'ready' && (notices.length || reviewNotices.length) ? <UiButton variant="outline" className="taxpayer-account-secondary" disabled={busy}
                    onClick={markViewed}><CheckCheck size={17} aria-hidden />{t.markRead}</UiButton> : undefined}
                />
                <TaxPayOfficeRegisterFilters open={notificationFiltersOpen}>
                  <label className="taxpayer-transaction-filter">
                    <span>{language==='bn'?'বিজ্ঞপ্তির ধরন':'Notification type'}</span>
                    <UiSelect value={notificationCategory} onChange={e=>setNotificationCategory(e.target.value as 'all'|'reviews'|'drafts')}
                      aria-label={language==='bn'?'বিজ্ঞপ্তির ধরন অনুযায়ী ফিল্টার':'Filter by notification type'}>
                      <option value="all">{language==='bn'?'সব বিজ্ঞপ্তি':'All notifications'}</option>
                      <option value="reviews">{t.reviewTitle}</option>
                      <option value="drafts">{language==='bn'?'সংরক্ষিত খসড়া':'Saved drafts'}</option>
                    </UiSelect>
                  </label>
                </TaxPayOfficeRegisterFilters>
                {!allowed ? <TaxPayTableState>{t.off}</TaxPayTableState>
                  : loadState === 'loading' || (loadState === 'ready' && noticeSnapshot?.ownerUid !== user.id) ? <TaxPayTableState>{t.load}</TaxPayTableState>
                  : loadState === 'error' ? <TaxPayTableState tone="error" title={t.loadError}
                      action={<UiButton variant="outline" className="!text-sm" onClick={()=>setRevision(n=>n+1)}>{t.retry} <RefreshCcw size={16} aria-hidden /></UiButton>}/>
                  : loadState === 'ready' && (notices.length || reviewNotices.length) ? <div data-testid="authenticated-notification-registers">
                    <TaxPayActiveFilterChips language={language}
                      clearLabel={language==='bn'?'ফিল্টার মুছুন':'Clear filters'}
                      onClear={()=>{setNotificationSearch('');setNotificationCategory('all');}}
                      filters={[
                        ...(notificationSearch.trim()?[{key:'search',label:(language==='bn'?'অনুসন্ধান: ':'Search: ')+notificationSearch.trim(),onRemove:()=>setNotificationSearch('')}]:[]),
                        ...(notificationCategory!=='all'?[{key:'category',label:notificationCategory==='reviews'?t.reviewTitle:(language==='bn'?'সংরক্ষিত খসড়া':'Saved drafts'),onRemove:()=>setNotificationCategory('all')}]:[]),
                      ]}/>
                    {reviewNotices.length>0&&<section className="space-y-3" aria-label={t.reviewTitle}>
                      <h3 className="px-4 pt-4 text-base font-semibold text-taxpay-text">{t.reviewTitle}</h3>
                      {filteredReviewNotices.length===0?
                        <TaxPayTableState>{language==='bn'?'এই অনুসন্ধানে কোনো পর্যালোচনার বিজ্ঞপ্তি নেই।':'No review updates match your search.'}</TaxPayTableState>:
                        <TaxPayDataGrid variant="tabular" language={language} rows={filteredReviewNotices} getRowKey={item=>item.id}
                          ariaLabel={t.reviewTitle} testId="authenticated-review-notification-register" mobileTestId="authenticated-review-notification-cards"
                          columns={[
                            {key:'update',header:language==='bn'?'হালনাগাদ':'Update',renderCell:item=><p className="font-semibold">{({
                              REQUEST_SUBMITTED:t.reviewReceived,
                              REQUEST_ACKNOWLEDGED:t.reviewAcknowledged,
                              REQUEST_INFO_REQUESTED:t.reviewInfo,
                              REQUEST_REVIEW_CLOSED:t.reviewClosed,
                              CORRECTION_OFFICE_INITIATED:t.correctionOfficeInitiated,
                              CORRECTION_MAKER_ACKNOWLEDGED:t.correctionMakerAcknowledged,
                              CORRECTION_REVIEWER_VERIFIED:t.correctionReviewerVerified,
                              CORRECTION_APPROVER_CLOSED:t.correctionApproverClosed,
                              CORRECTION_APPROVED:t.correctionApproved,
                              CORRECTION_REJECTED:t.correctionRejected
                            } as Record<string,string>)[item.message_code]??t.reviewLabel}</p>},
                            {key:'reference',header:language==='bn'?'রেফারেন্স':'Reference',renderCell:item=>{
                              const reference=item.correction_inquiry_id ? item.correction_reference : item.request_id;
                              return item.correction_inquiry_id && reference
                                ? <button type="button" className="break-all text-left font-mono-plex text-sm text-taxpay-primary underline underline-offset-2"
                                    aria-label={language==='bn'?'সংশোধন মামলা খুলুন: '+reference:'Open correction case: '+reference}
                                    onClick={()=>navigate('corrections',{inquiryId:item.correction_inquiry_id})}>{reference}</button>
                                : <p className="break-all font-mono-plex text-sm text-taxpay-muted">{reference ?? '—'}</p>;
                            }},
                            {key:'recorded',header:language==='bn'?'রেকর্ডের তারিখ':'Recorded',renderCell:item=><time dateTime={item.created_at} className="text-sm text-taxpay-muted">{date(item.created_at)}</time>},
                            {key:'status',header:language==='bn'?'অবস্থা':'Status',renderCell:item=><span className={tableStatusBadgeClass(item.is_read?'VIEWED':'NEW')}>{item.is_read?t.viewed:t.new}</span>}
                          ]}/>
                      }
                    </section>}
                    {notices.length>0&&<section className="space-y-3" aria-label={language==='bn'?'সংরক্ষিত খসড়া':'Saved drafts'}>
                      <h3 className="px-4 pt-4 text-base font-semibold text-taxpay-text">{language==='bn'?'সংরক্ষিত খসড়া':'Saved drafts'}</h3>
                      {filteredDraftNotices.length===0?
                        <TaxPayTableState>{language==='bn'?'এই অনুসন্ধানে কোনো খসড়া নেই।':'No saved drafts match your search.'}</TaxPayTableState>:
                        <TaxPayDataGrid variant="tabular" language={language} rows={filteredDraftNotices} getRowKey={item=>item.id}
                          ariaLabel={language==='bn'?'সংরক্ষিত খসড়া':'Saved drafts'}
                          testId="authenticated-draft-notification-register" mobileTestId="authenticated-draft-notification-cards"
                          columns={[
                            {key:'category',header:language==='bn'?'খসড়া':'Draft',renderCell:()=><div>
                              <p className="font-semibold">{t.draft}</p>
                              <p className="text-sm text-taxpay-muted">{t.draftCaption}</p>
                            </div>},
                            {key:'reference',header:language==='bn'?'কর খাত':'Payment category',renderCell:item=><p className="break-words" data-payment-service={item.category}>{item.category}</p>},
                            {key:'assessment',header:language==='bn'?'করবর্ষ ও তারিখ':'Assessment year and date',renderCell:item=><div>
                              <p>{item.assessment_year}</p>
                              <time dateTime={item.created_at} className="text-sm text-taxpay-muted">{date(item.created_at)}</time>
                            </div>},
                            {key:'status',header:language==='bn'?'অবস্থা':'Status',renderCell:item=>{const isNew=!Number.isFinite(readAt)||Date.parse(item.created_at)>readAt;return <span className={tableStatusBadgeClass(isNew?'NEW':'VIEWED')}>{isNew?t.new:t.viewed}</span>;}}
                          ]}/>
                      }
                    </section>}
                    {filteredReviewNotices.length===0&&filteredDraftNotices.length===0&&
                      <TaxPayTableState>{language==='bn'?'মিল পাওয়া যায়নি। অন্য শব্দ ব্যবহার করুন।':'No matching notifications. Try another search.'}</TaxPayTableState>}
                  </div> : <TaxPayTableState>{t.noNotices}</TaxPayTableState>}
                <TaxPayOfficeRegisterFooter
                  shown={allowed && loadState === 'ready' && noticeSnapshot?.ownerUid === user.id ? filteredReviewNotices.length+filteredDraftNotices.length : 0}
                  total={allowed && loadState === 'ready' && noticeSnapshot?.ownerUid === user.id ? reviewNotices.length+notices.length : 0}
                  labels={{showing:language==='bn'?'দেখানো হচ্ছে':'Showing',of:language==='bn'?'মোট':'of',records:language==='bn'?'রেকর্ড':'records'}}/>
              </section>
            )}
            {page === 'notifications' && <SessionPaymentNotifications language={language} />}
            <div className="taxpayer-account-actions">
              <UiButton variant="outline" className="taxpayer-account-secondary" disabled={busy} onClick={signOut}>
                <LogOut size={17} aria-hidden />{t.logout}
              </UiButton>
            </div>
          </>
        )}
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className="taxpayer-account-feedback">{feedback.content}</p>}
    </TaxpayerPageShell>
  );
}
