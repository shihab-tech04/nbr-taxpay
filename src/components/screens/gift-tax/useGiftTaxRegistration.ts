import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {loadAuthenticatedRegistrationProfile} from '../../../services/authenticatedRegistrationProfile';
import {loadTaxpayerRegistrationProfile} from '../../../services/taxpayerRegistrationProfile';
import type {TaxpayerTinProfile} from '../../../contracts/taxpayerTinProfile';
import {useAccountIdentity} from '../../../services/accountIdentity';
import {activePreviewSession} from '../../../services/previewAccountSession';
import {isOfflinePreviewRuntime, readOfflinePreviewId} from '../../../services/tax-state/helpers';
import {sampleTinForUserNumber} from '../../../data/sampleTinSuggestions';
import {lookupSampleTaxpayer} from '../../../services/sampleTaxpayerLookup';
import type {Language} from '../../../types/tax';
import type {useTaxState} from '../../../services/taxState';
import type {PartyMap} from './helpers';

export interface GiftTaxRegistrationState {
  user: ReturnType<typeof useAccountIdentity>['user'];
  identityLoading: boolean;
  ownPreview: ReturnType<typeof useTaxState>['previewAccount'];
  ownerKey: string | null;
  ownProfile: TaxpayerTinProfile | null;
  ownTin: string | null;
  ownName: string;
  ownPayerName: string;
  profileLoading: boolean;
  donorIdentityLoading: boolean;
  setOwnDonorAutoFilled: (
    setAdded: React.Dispatch<React.SetStateAction<PartyMap>>,
    setTinInput: React.Dispatch<React.SetStateAction<{donor: string; donee: string}>>,
    setEditing: React.Dispatch<React.SetStateAction<{donor: boolean; donee: boolean}>>,
  ) => void;
}

export function useGiftTaxRegistration(options: {
  signedIn: boolean;
  language: Language;
  previewAccount: ReturnType<typeof useTaxState>['previewAccount'];
  recovered: boolean;
  onClose: () => void;
  setAdded: React.Dispatch<React.SetStateAction<PartyMap>>;
  setTinInput: React.Dispatch<React.SetStateAction<{donor: string; donee: string}>>;
  setEditing: React.Dispatch<React.SetStateAction<{donor: boolean; donee: boolean}>>;
}) {
  const {signedIn, language, previewAccount, recovered, onClose, setAdded, setTinInput, setEditing} = options;
  const {user, loading: identityLoading} = useAccountIdentity();
  const previewSession = signedIn && !identityLoading && !user ? activePreviewSession() : null;
  const offlinePreview =
    signedIn && !identityLoading && !user && isOfflinePreviewRuntime() && previewAccount && readOfflinePreviewId() === previewAccount.id
      ? previewAccount
      : null;
  const ownPreview = (previewAccount && previewSession?.profileId === previewAccount.id ? previewAccount : null) ?? offlinePreview;
  const ownerKey =
    signedIn && !identityLoading
      ? (user?.id ?? (ownPreview && previewSession ? 'preview:' + previewSession.profileId + ':' + previewSession.paymentSessionId : null))
      : null;

  const [registration, setRegistration] = useState<{
    owner: string;
    status: 'loading' | 'ready' | 'unavailable';
    profile: TaxpayerTinProfile | null;
  } | null>(null);
  const lastOwner = useRef<string | null>(null);

  useEffect(() => {
    if (identityLoading) return;
    if (lastOwner.current && lastOwner.current !== ownerKey) {
      onClose();
      return;
    }
    if (signedIn && ownerKey) lastOwner.current = ownerKey;
  }, [ownerKey, identityLoading, signedIn, onClose]);

  useEffect(() => {
    if (!ownerKey) {
      setRegistration(null);
      return;
    }
    let active = true;
    setRegistration({owner: ownerKey, status: 'loading', profile: null});
    const read = user
      ? loadAuthenticatedRegistrationProfile(user.id)
      : ownPreview
        ? loadTaxpayerRegistrationProfile(ownPreview.id).then((row) => row?.profile ?? null)
        : Promise.resolve(null);
    void read
      .then((profile) => {
        if (active) setRegistration({owner: ownerKey, status: profile ? 'ready' : 'unavailable', profile});
      })
      .catch(() => {
        if (active) setRegistration({owner: ownerKey, status: 'unavailable', profile: null});
      });
    return () => {
      active = false;
    };
  }, [ownerKey, user, ownPreview]);

  const profile = registration?.owner === ownerKey ? registration.profile : null;
  const sampleAlias = ownPreview ? sampleTinForUserNumber(Number(ownPreview.id.slice(4))) : null;
  const ownProfile = profile && (!ownPreview || profile.tin === sampleAlias) ? profile : null;
  const ownTin = ownPreview ? sampleAlias : (ownProfile?.tin ?? null);
  const sampleIdentity = sampleAlias ? lookupSampleTaxpayer(sampleAlias) : null;
  const ownName = ownPreview ? (sampleIdentity ? (language === 'bn' ? sampleIdentity.nameBn : sampleIdentity.nameEn) : '') : (ownProfile?.taxpayerName ?? '');
  const ownPayerName = ownProfile?.taxpayerName ?? (ownPreview ? (language === 'bn' ? ownPreview.nameBn : ownPreview.nameEn) : ownName);
  const registrationLoading = Boolean(ownerKey && (!registration || registration.owner !== ownerKey || registration.status === 'loading'));
  const profileLoading = signedIn && (identityLoading || registrationLoading);
  const donorIdentityLoading = signedIn && (identityLoading || (!ownPreview && registrationLoading));

  const ownDonorAutoFilledForOwner = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!ownTin || !ownName || recovered || donorIdentityLoading) return;
    const autoFillKey = ownerKey ?? ownTin;
    if (ownDonorAutoFilledForOwner.current !== autoFillKey) {
      ownDonorAutoFilledForOwner.current = autoFillKey;
      setAdded((current) =>
        current.donor?.tin === ownTin && current.donor.name === ownName
          ? current
          : {...current, donor: {tin: ownTin, name: ownName}, donee: current.donee?.tin === ownTin ? null : current.donee},
      );
      setTinInput((current) => ({...current, donor: ownTin}));
      setEditing((current) => ({...current, donor: false}));
      return;
    }
    setAdded((current) => (current.donor?.tin === ownTin && current.donor.name !== ownName ? {...current, donor: {tin: ownTin, name: ownName}} : current));
  }, [ownerKey, ownTin, ownName, recovered, donorIdentityLoading, setAdded, setTinInput, setEditing]);

  return {
    user,
    identityLoading,
    ownPreview,
    ownerKey,
    ownProfile,
    ownTin,
    ownName,
    ownPayerName,
    profileLoading,
    donorIdentityLoading,
  };
}
