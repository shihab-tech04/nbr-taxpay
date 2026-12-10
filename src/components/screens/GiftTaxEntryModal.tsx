import {makeSingleRecipientSnapshot} from '../../contracts/singleRecipientPaymentIdentity';
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {loadAuthenticatedRegistrationProfile} from '../../services/authenticatedRegistrationProfile';
import {loadTaxpayerRegistrationProfile} from '../../services/taxpayerRegistrationProfile';
import type {TaxpayerTinProfile} from '../../contracts/taxpayerTinProfile';
import {deriveGiftTaxJourney} from '../../services/giftTaxJourney';
import {deriveGiftTaxPayerPresentation, giftTaxPayerLabels, syncGiftTaxPayerDraft} from '../../services/giftTaxPayerPresentation';
import {demoTaxpayerCardClassificationLabel} from '../../services/demoIncomeTaxType';
import {isPaymentRemarksValid,paymentRemarksLabel} from '../../services/challanRemarks';
import {useAccountIdentity} from '../../services/accountIdentity';
import {activePreviewSession} from '../../services/previewAccountSession';
import {sampleTinForUserNumber} from '../../data/sampleTinSuggestions';
import {demoTaxpayerFixtureForTin} from '../../data/demoTaxpayerCatalogue';
import {ArrowRight, ReceiptText, Search, Trash2} from 'lucide-react';
import {useTaxState} from '../../services/taxState';
import {TaxPayModal} from '../ui/TaxPayModal';
import {WalkInDiscardConfirmation} from '../ui/WalkInDiscardConfirmation';
import {PaymentChannelScreen, PaymentPayerDetails, PaymentReviewDetails, PaymentReviewTotal} from '../ui/UnifiedPaymentStages';
import {PaymentRemarksField} from '../ui/PaymentRemarksField';
import {TaxPayUnifiedTable} from '../ui/TaxPayDataTable';
import {GiftTaxPaymentResult} from './GiftTaxPaymentResult';
import {GiftTaxRoleExemptionControls,giftTaxDeclaredRoleLabel,type GiftTaxDeclaredRole} from './GiftTaxRoleExemptionControls';
import {simulateGiftTaxPayment, type GiftTaxPaymentInput, type GiftTaxPaymentOutcome} from '../../services/giftTaxPaymentGateway';
import {persistGiftTaxSimulation,persistGiftTaxSimulationFailure,readPendingGiftTax,readGuestGiftTax,giftGuestPersistenceEnabled,
  giftTaxDisconnectedDemoEnabled,prepareGiftTaxBankSlip,dismissGiftTaxPending} from '../../services/giftTaxSimulationPersistence';
import {PaymentMethodSelector,type PaymentChannel,type PaymentMethodGroup,type PaymentMethod} from '../ui/PaymentMethodSelector';
import {Pencil} from 'lucide-react';
import {SearchableSelect} from '../ui/SearchableSelect';
import {beneficiaryChoiceParts} from '../../services/beneficiaryClassificationChoice';
import {BENEFICIARY_RELATIONS,beneficiaryTagLabel,beneficiaryFinalTagLabel,validBeneficiaryClassification} from '../../services/beneficiaryTags';
import {TaxpayerTinLookup, TaxpayerTinSearchResultCard} from '../ui/TaxpayerTinLookup';
import {TaxpayerIdentityCard} from '../ui/TaxpayerIdentityCard';
import {lookupSampleTaxpayer} from '../../services/sampleTaxpayerLookup';
import {maskTinForDisplay} from '../../services/tinDisplay';
import {isOptionalReceiptEmailValid} from '../../services/receiptEmail';
import {amountInTakaWords} from '../../services/amountInWords';
import {giftTaxBreakdown, parseGiftValue} from '../../services/giftTaxEstimate';
import {GiftTaxSlabBreakdown} from './GiftTaxSlabBreakdown';
import {giftRelationshipEligibility, giftRelationshipConfirmationKey, sampleRelationshipExemptionApplies} from '../../services/giftTaxRelationshipEligibility';
import {deriveCandidateDeclaration, initialDoneeEditDeclaration, resolveDoneeCommitDeclaration, resolveDonorSaveEffects} from '../../services/giftTaxStep1State';
import {giftTaxAssessmentYear,validGiftDate} from '../../services/giftTaxDate';
import '../../styles/taxpay-unified-v3.css';
// Gift Tax can open directly from signed-in navigation, without the public chooser.
// Load the service-owned grid/control styles on every entry path.
import '../../styles/other-tax-modal.css';
import '../../styles/gift-tax-revised-journey.css';

type Party = 'donor' | 'donee';
type Person = {tin: string; name: string};
type PartyMap = Record<Party, Person | null>;
const emptyParties = (): PartyMap => ({donor: null, donee: null});
// Presentation only: keep the complete selected identity for edits and the final preview.
const selectedNameMask = (name: string): string => name.replace(/\S+/gu, word => {
  const characters = Array.from(new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(word), part => part.segment);
  return characters.length > 1 && /^\p{L}/u.test(characters[0])
    ? characters[0] + '*'.repeat(characters.length - 1) : '*'.repeat(characters.length);
});
const localToday = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Dhaka',year: 'numeric',month: '2-digit',day: '2-digit'}).formatToParts(new Date());
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const inputClass = 'gift-tax-field-control';
const secondaryClass = 'gift-tax-action gift-tax-action--secondary';

/**
 * Gift Tax V1 — approved two-screen data entry and final review.
 * The public TIN fixture is NOT NBR identity; the tax is an estimate only.
 * No authorized Gift Tax head, government payment API, or official credit-posting
 * path currently exists. Never turn this public form into a financial write.
 */
export function GiftTaxEntryModal({onClose, onBack, signedIn = false}: {onClose: () => void; onBack?: () => void; signedIn?: boolean}) {
  const {language, navigate, previewAccount} = useTaxState();
  const {user,loading:identityLoading}=useAccountIdentity();
  const previewSession=signedIn&&!identityLoading&&!user?activePreviewSession():null;
  const ownPreview=previewAccount&&previewSession?.profileId===previewAccount.id?previewAccount:null;
  const ownerKey=signedIn&&!identityLoading?(user?.id??(ownPreview&&previewSession?'preview:'+previewSession.profileId+':'+previewSession.paymentSessionId:null)):null;
  const [registration,setRegistration]=useState<{owner:string;status:'loading'|'ready'|'unavailable';profile:TaxpayerTinProfile|null}|null>(null);
  const lastOwner=useRef<string|null>(null);
  useEffect(()=>{
    if(identityLoading)return;
    if(lastOwner.current&&lastOwner.current!==ownerKey){onClose();return;}
    if(signedIn&&ownerKey)lastOwner.current=ownerKey;
  },[ownerKey,identityLoading,signedIn,onClose]);
  useEffect(()=>{
    if(!ownerKey){setRegistration(null);return;}
    let active=true;
    setRegistration({owner:ownerKey,status:'loading',profile:null});
    const read=user?loadAuthenticatedRegistrationProfile(user.id):ownPreview?loadTaxpayerRegistrationProfile(ownPreview.id).then(row=>row?.profile??null):Promise.resolve(null);
    void read.then(profile=>{if(active)setRegistration({owner:ownerKey,status:profile?'ready':'unavailable',profile});})
      .catch(()=>{if(active)setRegistration({owner:ownerKey,status:'unavailable',profile:null});});
    return()=>{active=false;};
  },[ownerKey]);
  const profile=registration?.owner===ownerKey?registration.profile:null;
  const sampleAlias=ownPreview?sampleTinForUserNumber(Number(ownPreview.id.slice(4))):null;
  // Only reuse contact/jurisdiction fields from the authorized matching owner record.
  // The preview alias remains the exact existing synthetic payment identity.
  const ownProfile=profile&&(!ownPreview||profile.tin===sampleAlias)?profile:null;
  const ownTin=ownPreview?sampleAlias:ownProfile?.tin??null;
  const sampleIdentity=sampleAlias?lookupSampleTaxpayer(sampleAlias):null;
  const ownName=ownPreview?(sampleIdentity?(language==='bn'?sampleIdentity.nameBn:sampleIdentity.nameEn):''):ownProfile?.taxpayerName??'';
  const ownPayerName=ownProfile?.taxpayerName??(ownPreview?(language==='bn'?ownPreview.nameBn:ownPreview.nameEn):ownName);
  const profileLoading=signedIn&&(identityLoading||Boolean(ownerKey&&(!registration||registration.owner!==ownerKey||registration.status==='loading')));
  const bn = language === 'bn';
  const t = (en: string, bd: string) => bn ? bd : en;
  const connectedGuest=!signedIn&&giftGuestPersistenceEnabled;
  const disconnectedDemoMode=giftTaxDisconnectedDemoEnabled();
  const guestSimulation=connectedGuest||(!signedIn&&disconnectedDemoMode);
  const [recovered] = useState(()=>signedIn?readPendingGiftTax():readGuestGiftTax());
  const recoveryStarted=useRef(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(recovered?4:1);
  const [tinInput, setTinInput] = useState<Record<Party, string>>({donor: '', donee: ''});
  const [searched, setSearched] = useState<PartyMap>(emptyParties);
  const [added, setAdded] = useState<PartyMap>(emptyParties);
  const [lookupError, setLookupError] = useState<Record<Party, string>>({donor: '', donee: ''});
  const [giftAmount, setGiftAmount] = useState('');
  const [dateOfGift, setDateOfGift] = useState('');
  const [remarks, setRemarks] = useState('');
  // Same walk-in payer/receipt fields as the approved Taxpayer Final Preview.
  // Connected guest and fictional profile simulations use the existing checked SQL path.
  const [payerName, setPayerName] = useState('');
  const [receiptPhone, setReceiptPhone] = useState('');
  const [receiptEmail, setReceiptEmail] = useState('');
  const [payerStageUsed,setPayerStageUsed]=useState(false);
  const [remarksReturnToPreview,setRemarksReturnToPreview]=useState(false);
  const [payerTin, setPayerTin] = useState('');
  const [payerLookup, setPayerLookup] = useState<Person | null>(null);
  const [payerLookupSearchedTin, setPayerLookupSearchedTin] = useState('');
  const [payerError, setPayerError] = useState<'name'|'phone'|'email'|'tin'|null>(null);
  const [formError, setFormError] = useState('');
  const [invalidGiftField, setInvalidGiftField] = useState<'amount' | 'date' | null>(null);
  const [doneeChoice, setDoneeChoice] = useState('');
  const [doneeOther, setDoneeOther] = useState('');
  // Candidate identity/relationship is distinct from the selected, committed payment details.
  const [committedDoneeChoice, setCommittedDoneeChoice] = useState('');
  const [committedDoneeOther, setCommittedDoneeOther] = useState('');
  const [confirmedRelationshipKey, setConfirmedRelationshipKey] = useState<string|null>(null);
  const [declaredRole,setDeclaredRole]=useState<GiftTaxDeclaredRole>('donor');
  const [claimRequested,setClaimRequested]=useState(false);
  const [candidateClaimRequested,setCandidateClaimRequested]=useState(false);
  const [editing, setEditing] = useState<Record<Party, boolean>>({donor: false, donee: false});
  const [lastRemoved, setLastRemoved] = useState<{
    party: Party; person: Person; doneeChoice: string; doneeOther: string;
  } | null>(null);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const [paymentInput, setPaymentInput] = useState<GiftTaxPaymentInput | null>(recovered?.input??null);
  const [paymentOutcome, setPaymentOutcome] = useState<GiftTaxPaymentOutcome | null>(recovered?
    recovered.phase==='bank'?{kind:'SIMULATED_PENDING',reference:'SIM-GIFT-'+recovered.input.idempotencyKey}:
    recovered.phase==='failed'?{kind:'SIMULATED_FAILED',reason:language==='bn'?'আগের নমুনা পেমেন্ট প্রত্যাখ্যাত হয়েছে। অন্য পদ্ধতিতে আবার চেষ্টা করুন।':'The previous sample payment was declined. Retry with another method.',retryable:true}:
    {kind:'SIMULATED_SYNC_PENDING',reference:'SIM-GIFT-'+recovered.input.idempotencyKey,method:recovered.method}:null);
  const [paymentAttemptKey, setPaymentAttemptKey] = useState<string | null>(recovered?.input.idempotencyKey??null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [checkoutOpen,setCheckoutOpen]=useState(false);
  const [paymentChannel,setPaymentChannel]=useState<PaymentChannel|null>(null);
  const [paymentMethod,setPaymentMethod]=useState<PaymentMethod|null>(null);
  const [paymentMethodGroup,setPaymentMethodGroup]=useState<PaymentMethodGroup|null>(null);
  const [paymentAcknowledged,setPaymentAcknowledged]=useState(false);
  const [simulateDecline,setSimulateDecline]=useState(false);
  // Each stage owns its initial scroll position; never inherit the previous
  // long review/checkout scroll offset when the modal swaps content.
  useLayoutEffect(() => {
    document.querySelector<HTMLElement>('.gift-tax-dialog .taxpay-modal__body')?.scrollTo({top: 0, left: 0});
  }, [step, checkoutOpen]);
  const requestClose = () => {
    if(paymentBusy)return;
    if(paymentOutcome?.kind==='SIMULATED_SYNC_PENDING'&&(signedIn?readPendingGiftTax():readGuestGiftTax())){onClose();return;}
    setExitPromptOpen(true);
  };
  const doneeClass = beneficiaryChoiceParts(doneeChoice);
  const doneeClassValid = validBeneficiaryClassification(doneeClass.tag, doneeClass.relationship, doneeOther);
  const doneeOptions = [
    {value: 'clients', label: t('Clients', 'ক্লায়েন্ট'), group: t('CLIENTS', 'ক্লায়েন্ট')},
    ...BENEFICIARY_RELATIONS.map(relation => ({
      value: 'friends_family:' + relation,
      label: beneficiaryFinalTagLabel('friends_family', relation, language) ?? relation,
      group: t('FRIENDS & FAMILY MEMBERS', 'বন্ধু ও পরিবারের সদস্য'),
    })),
    {value: 'others', label: t('Others — specify', 'অন্যান্য — লিখুন'), group: t('OTHERS', 'অন্যান্য')},
  ];
  const committedDoneeClass = beneficiaryChoiceParts(committedDoneeChoice);
  const committedDoneeValid = validBeneficiaryClassification(
    committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther
  );
  const doneeClassLabel = beneficiaryTagLabel(committedDoneeClass.tag || null,
    committedDoneeClass.relationship || null, language, committedDoneeOther);
  const number = (value: number) => new Intl.NumberFormat(bn ? 'bn-BD' : 'en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}).format(value);
  const parsedAmount = parseGiftValue(giftAmount);
  const relationshipEligibility = giftRelationshipEligibility(committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther);
  const confirmationKey = giftRelationshipConfirmationKey(added.donor?.tin, added.donee?.tin, committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther);
  const relationshipExempt = claimRequested && sampleRelationshipExemptionApplies(confirmationKey, confirmedRelationshipKey);
  const candidateDeclaration = deriveCandidateDeclaration({
    donorTin: added.donor?.tin,
    candidateDoneeTin: searched.donee?.tin,
    doneeChoice,
    doneeOther,
    candidateClaimRequested,
  });
  const declaredRoleLabel=giftTaxDeclaredRoleLabel(declaredRole,language);
  const facilitating=declaredRole==='facilitator';
  const payerLabels=giftTaxPayerLabels(declaredRole,language);
  const contactHeading=payerLabels.heading;
  const contactNameLabel=payerLabels.nameLabel;
  const contactTinLabel=payerLabels.tinLabel;
  const contactPhoneLabel=payerLabels.phoneLabel;
  const contactEmailLabel=payerLabels.emailLabel;
  const previewContactHeading=payerLabels.previewHeading;
  const claimStatusLabel=!claimRequested?t('Not claimed','দাবি করা হয়নি'):relationshipExempt?t('Confirmed for sample only','শুধু নমুনার জন্য নিশ্চিত'):t('Requested — not applied','দাবি করা হয়েছে — প্রযোজ্য হয়নি');
  // The single visible checkbox carries an explicit relationship declaration
  // only for an eligible exact donor/donee pair. This is still sample-only;
  // it never supplies official exemption evidence or payment authorization.
  const changeClaim=(requested:boolean)=>{
    setClaimRequested(requested);
    setConfirmedRelationshipKey(requested&&confirmationKey!==null?confirmationKey:null);
    setCandidateClaimRequested(requested);
  };
  const changeDeclaredRole=(role:GiftTaxDeclaredRole)=>{
    if(role===declaredRole)return;
    // Role changes affect only the payer's contact draft. Keep the selected
    // donor, donee, relationship declaration and gift calculation intact.
    setDeclaredRole(role);
    setPayerName('');setPayerTin('');setReceiptPhone('');setReceiptEmail('');
    setPayerLookup(null);setPayerLookupSearchedTin('');setPayerError(null);setFormError('');
    setPayerStageUsed(true);
  };
  const toggleRelationshipConfirmation=()=>{
    if(!confirmationKey)return;
    if(relationshipExempt){setConfirmedRelationshipKey(null);return;}
    setClaimRequested(true);setConfirmedRelationshipKey(confirmationKey);
  };
  // Current simulation has no verified annual donor history. Use the existing explicit zero-prior-gift assumption.
  const breakdown=parsedAmount===null?null:giftTaxBreakdown(parsedAmount,relationshipExempt);
  const estimatedTax=breakdown===null?null:breakdown.taxMinor/100;
  const assessmentYear=giftTaxAssessmentYear(dateOfGift);
  const appliedRates=breakdown?.slabs.filter(slab=>slab.taxableMinor>0).map(slab=>new Intl.NumberFormat(bn?'bn-BD':'en-IN').format(slab.rate)+'%')??[];
  const previewRateLabel=breakdown===null?'—':breakdown.relationshipExempt?(bn?'০%':'0%'):appliedRates.length?appliedRates.join(' / '):t('Not applicable — no taxable amount','প্রযোজ্য নয় — করযোগ্য পরিমাণ নেই');
  const eligibilityLabel = relationshipExempt ? t('0% — qualifying relationship (sample only)', '০% — যোগ্য সম্পর্ক (শুধু নমুনা)')
    : relationshipEligibility === 'full_sibling_required' ? t('Full brother or sister declaration required', 'আপন ভাই বা বোনের ঘোষণা প্রয়োজন')
    : relationshipEligibility === 'qualifying_relationship' ? t('Qualifying relationship — claim required for sample estimate', 'যোগ্য সম্পর্ক — নমুনা হিসাবের জন্য দাবি প্রয়োজন')
    : t('Relationship exemption not established', 'সম্পর্কভিত্তিক অব্যাহতি প্রতিষ্ঠিত নয়');
  // F-178 immutable parent contract: Unicode character and UTF-8 byte limits.
  const remarksValid=isPaymentRemarksValid(remarks);
  const payerPresentation=deriveGiftTaxPayerPresentation({
    signedIn,
    declaredRole,
    selectedDonor:added.donor,
    ownTin,
    ownPayerName,
    verifiedProfile:ownProfile,
  });
  const {
    selectedDonorMatchesProfile,
    selectedDonorMatchesRegistration,
    donorRoleIdentityMismatch,
    payerProfileBound,
    suggestedName:suggestedPayerName,
    suggestedTin:suggestedPayerTin,
    suggestedPhone:suggestedPayerPhone,
    suggestedEmail:suggestedPayerEmail,
    readOnlyName:readOnlyPayerName,
    readOnlyTin:readOnlyPayerTin,
    readOnlyPhone:readOnlyPayerPhone,
    readOnlyEmail:readOnlyPayerEmail,
    facilitatorAccountDetails,
    facilitatorBindingUnavailable,
  }=payerPresentation;
  const selectedDemoDonor=added.donor?demoTaxpayerFixtureForTin(added.donor.tin):null;
  // An exact matching registration row stays authoritative, including when
  // jurisdiction fields are blank. Without that row, known fictional donors
  // use the shared demo catalogue; unknown TINs stay unavailable.
  const donorTaxZone=selectedDonorMatchesRegistration?ownProfile?.taxesZone??null:selectedDemoDonor?.jurisdiction.taxZone??null;
  const donorTaxCircle=selectedDonorMatchesRegistration?ownProfile?.taxesCircle??null:selectedDemoDonor?.jurisdiction.taxCircle??null;
  const donorTaxRange=selectedDonorMatchesRegistration?ownProfile?.taxesRange??null:selectedDemoDonor?.jurisdiction.taxRange??null;
  const selectedDoneeMatchesProfile=Boolean(signedIn&&ownTin&&added.donee?.tin===ownTin);
  const selectedDoneeMatchesRegistration=Boolean(selectedDoneeMatchesProfile&&ownProfile&&ownProfile.tin===added.donee?.tin);
  const selectedDemoDonee=added.donee?demoTaxpayerFixtureForTin(added.donee.tin):null;
  const doneeTaxZone=selectedDoneeMatchesRegistration?ownProfile?.taxesZone??null:selectedDemoDonee?.jurisdiction.taxZone??null;
  const doneeTaxCircle=selectedDoneeMatchesRegistration?ownProfile?.taxesCircle??null:selectedDemoDonee?.jurisdiction.taxCircle??null;
  const unavailableJurisdictionLabel=t('Not available in selected demo profile','নির্বাচিত ডেমো প্রোফাইলে নেই');
  const candidateName=payerName||suggestedPayerName;
  const candidatePhone=receiptPhone||suggestedPayerPhone;
  const candidateEmail=receiptEmail||suggestedPayerEmail;
  const candidateTin=payerTin||suggestedPayerTin;
  // Keep verified or retrieved read-only identity synced without inventing missing values
  // or copying another person's identity across donor and facilitator roles.
  useLayoutEffect(()=>{
    if(recovered||profileLoading||step!==5)return;
    const synced=syncGiftTaxPayerDraft({payerName,payerTin,receiptPhone,receiptEmail},payerPresentation);
    if(synced.payerName!==payerName)setPayerName(synced.payerName);
    if(synced.payerTin!==payerTin)setPayerTin(synced.payerTin);
    if(synced.receiptPhone!==receiptPhone)setReceiptPhone(synced.receiptPhone);
    if(synced.receiptEmail!==receiptEmail)setReceiptEmail(synced.receiptEmail);
  },[recovered,profileLoading,step,declaredRole,donorRoleIdentityMismatch,facilitatorBindingUnavailable,
    suggestedPayerName,suggestedPayerTin,suggestedPayerPhone,suggestedPayerEmail,
    readOnlyPayerName,readOnlyPayerTin,readOnlyPayerPhone,readOnlyPayerEmail]);
  const facilitatorUnavailableBlocked=Boolean(facilitating&&signedIn&&facilitatorBindingUnavailable);
  const payerFieldsValid=remarksValid&&!profileLoading&&!donorRoleIdentityMismatch&&!facilitatorUnavailableBlocked&&
    (!payerProfileBound||((!suggestedPayerName||payerName===suggestedPayerName)&&
      (!suggestedPayerTin||payerTin===suggestedPayerTin)&&
      (!suggestedPayerPhone||receiptPhone===suggestedPayerPhone)&&
      (!suggestedPayerEmail||receiptEmail===suggestedPayerEmail)))&&
    payerName.trim().length>=2&&/^01[3-9]\d{8}$/.test(receiptPhone)&&
    isOptionalReceiptEmailValid(receiptEmail)&&(!payerTin||/^\d{12,13}$/.test(payerTin));
  const journey=deriveGiftTaxJourney(breakdown?.taxMinor??null);
  const ownDonor=Boolean(signedIn&&ownTin&&ownName&&added.donor?.tin===ownTin);
  const ownDonorAutoFilledForOwner=useRef<string|null>(null);
  useLayoutEffect(()=>{
    if(!ownTin||!ownName||recovered||profileLoading)return;
    const autoFillKey=ownerKey??ownTin;
    if(ownDonorAutoFilledForOwner.current!==autoFillKey){
      ownDonorAutoFilledForOwner.current=autoFillKey;
      setAdded(current=>current.donor?.tin===ownTin&&current.donor.name===ownName?current:
        {...current,donor:{tin:ownTin,name:ownName},donee:current.donee?.tin===ownTin?null:current.donee});
      setTinInput(current=>({...current,donor:ownTin}));setEditing(current=>({...current,donor:false}));
      return;
    }
    // Language toggles only refresh the localized own-donor name when the signed-in user is still the selected donor.
    setAdded(current=>current.donor?.tin===ownTin&&current.donor.name!==ownName
      ?{...current,donor:{tin:ownTin,name:ownName}}
      :current);
  },[ownerKey,ownTin,ownName,recovered,profileLoading]);
  const bothAdded = Boolean(added.donor && added.donee && added.donor.tin !== added.donee.tin && !editing.donor && !editing.donee && committedDoneeValid);

  const updateTin = (party: Party, value: string) => {
    setTinInput(current => ({...current, [party]: value}));
    setSearched(current => ({...current, [party]: null}));
    // Editing a candidate never destroys the already-added person.
    if (!editing[party]) setAdded(current => ({...current, [party]: null}));
    setLookupError(current => ({...current, [party]: ''}));
    if (party === 'donee') {setDoneeChoice(''); setDoneeOther(''); setCandidateClaimRequested(false);}
  };
  const beginEdit = (party: Party) => {
    const current = added[party];
    if (!current) return;
    setEditing(states => ({...states, [party]: true}));
    setTinInput(values => ({...values, [party]: current.tin}));
    setSearched(values => ({...values, [party]: party === 'donee' ? current : null}));
    setLookupError(values => ({...values, [party]: ''}));
    if (party === 'donee') {
      setDoneeChoice(committedDoneeChoice);
      setDoneeOther(committedDoneeOther);
      setCandidateClaimRequested(initialDoneeEditDeclaration({
        donorTin: added.donor?.tin,
        committedDoneeTin: current.tin,
        committedDoneeChoice,
        committedDoneeOther,
        claimRequested,
        confirmedRelationshipKey,
      }));
    }
  };
  const cancelEdit = (party: Party) => {
    setEditing(states => ({...states, [party]: false}));
    setTinInput(values => ({...values, [party]: added[party]?.tin ?? ''}));
    setSearched(values => ({...values, [party]: null}));
    setLookupError(values => ({...values, [party]: ''}));
    if (party === 'donee') {
      setDoneeChoice(committedDoneeChoice);
      setDoneeOther(committedDoneeOther);
      setCandidateClaimRequested(initialDoneeEditDeclaration({
        donorTin: added.donor?.tin,
        committedDoneeTin: added.donee?.tin,
        committedDoneeChoice,
        committedDoneeOther,
        claimRequested,
        confirmedRelationshipKey,
      }));
    }
  };
  const removeParty = (party: Party) => {
    const current = added[party];
    if (!current) return;
    setConfirmedRelationshipKey(null);setClaimRequested(false);setCandidateClaimRequested(false);
    setLastRemoved({party, person: current,
      doneeChoice: committedDoneeChoice, doneeOther: committedDoneeOther});
    setAdded(values => ({...values, [party]: null}));
    setEditing(values => ({...values, [party]: false}));
    setTinInput(values => ({...values, [party]: ''}));
    setSearched(values => ({...values, [party]: null}));
    setLookupError(values => ({...values, [party]: ''}));
    if (party === 'donor' && declaredRole === 'donor') {
      setPayerName(''); setPayerTin(''); setReceiptPhone(''); setReceiptEmail('');
      setPayerLookup(null); setPayerLookupSearchedTin(''); setPayerError(null);
    }
    if (party === 'donee') {
      setDoneeChoice(''); setDoneeOther('');
      setCommittedDoneeChoice(''); setCommittedDoneeOther('');
    }
  };
  const undoRemoval = () => {
    if (!lastRemoved) return;
    const {party, person, doneeChoice: choice, doneeOther: other} = lastRemoved;
    const opposite = party === 'donor' ? 'donee' : 'donor';
    // Undo must never overwrite a newly added party, restore duplicate identities, or restore a stale exemption claim.
    if (added[party] || added[opposite]?.tin === person.tin) {setLastRemoved(null); return;}
    setAdded(values => ({...values, [party]: person}));
    setTinInput(values => ({...values, [party]: person.tin}));
    setEditing(values => ({...values, [party]: false}));
    setSearched(values => ({...values, [party]: null}));
    setLookupError(values => ({...values, [party]: ''}));
    setClaimRequested(false);
    setConfirmedRelationshipKey(null);
    setCandidateClaimRequested(false);
    if (party === 'donee') {
      setDoneeChoice(choice); setDoneeOther(other);
      setCommittedDoneeChoice(choice); setCommittedDoneeOther(other);
    }
    setLastRemoved(null);
  };
  const searchTin = (party: Party) => {
    const tin = tinInput[party];
    if (!/^\d{12}$/.test(tin)) {
      if (party === 'donee') setCandidateClaimRequested(false);
      setLookupError(current => ({...current, [party]: t('Enter a valid 12-digit TIN.', 'বৈধ ১২ সংখ্যার টিআইএন লিখুন।')}));
      return;
    }
    const found = lookupSampleTaxpayer(tin);
    if (party === 'donee' && (!found || tin !== searched.donee?.tin)) {
      setCandidateClaimRequested(false);
    }
    setSearched(current => ({...current, [party]: found ? {tin, name: bn ? found.nameBn : found.nameEn} : null}));
    setLookupError(current => ({
      ...current,
      [party]: found ? '' : t('No available taxpayer record matches this TIN.', 'এই টিআইএনের জন্য কোনো উপলব্ধ করদাতার তথ্য পাওয়া যায়নি।'),
    }));
  };
  const addParty = (party: Party) => {
    const match = searched[party];
    if (!match || match.tin !== tinInput[party]) return;
    if (party === 'donee' && !doneeClassValid) {
      setLookupError(current => ({...current, donee: t('Select Tag / Relationship, and specify Others if selected.', 'ট্যাগ / সম্পর্ক নির্বাচন করুন এবং অন্যান্য বাছলে বিবরণ লিখুন।')}));
      return;
    }
    const opposite = party === 'donor' ? 'donee' : 'donor';
    if (added[opposite]?.tin === match.tin) {
      setLookupError(current => ({...current, [party]: t('Donor and donee must be different people.', 'দাতা ও গ্রহীতা পৃথক ব্যক্তি হতে হবে।')}));
      return;
    }
    if (party === 'donor') {
      const donorEffects = resolveDonorSaveEffects({
        previousDonorTin: added.donor?.tin,
        nextDonorTin: match.tin,
        hasCommittedDonee: Boolean(added.donee),
      });
      if (donorEffects.clearDeclaration) {
        setConfirmedRelationshipKey(null);
        setClaimRequested(false);
        setCandidateClaimRequested(false);
      }
      if (donorEffects.donorChanged && declaredRole === 'donor') {
        setPayerName('');setPayerTin('');setReceiptPhone('');setReceiptEmail('');setPayerLookup(null);setPayerLookupSearchedTin('');
      }
      if (donorEffects.requireDoneeReconfirmation) {
        setCommittedDoneeChoice('');setCommittedDoneeOther('');
        setDoneeChoice('');setDoneeOther('');
        setCandidateClaimRequested(false);
        setSearched(current=>({...current,donee:added.donee}));
        setTinInput(current=>({...current,donee:added.donee?.tin??''}));
      }
      setAdded(current => ({...current, donor: match}));
      setEditing(states => ({...states, donor: false, ...(donorEffects.requireDoneeReconfirmation ? {donee: true} : {})}));
    } else {
      const resolved = resolveDoneeCommitDeclaration({
        donorTin: added.donor?.tin,
        candidateDoneeTin: match.tin,
        doneeChoice,
        doneeOther,
        candidateClaimRequested,
      });
      setCommittedDoneeChoice(doneeChoice);
      setCommittedDoneeOther(doneeOther);
      setClaimRequested(resolved.claimRequested);
      setConfirmedRelationshipKey(resolved.confirmedRelationshipKey);
      setAdded(current => ({...current, donee: match}));
      setEditing(states => ({...states, donee: false}));
    }
    // Preserve recovery of the other party unless the new selection makes it invalid.
    setLastRemoved(current => current && current.party !== party && current.person.tin !== match.tin ? current : null);
    setLookupError(current => ({...current, [party]: ''}));
  };
  const continueToDetails = () => {
    if (!bothAdded) return;
    setFormError('');
    setStep(2);
  };
  const continueToPreview = () => {
    if (parsedAmount === null || estimatedTax === null) {
      setInvalidGiftField('amount');
      setFormError(t('Enter a valid gift amount above zero (up to two decimals).', 'শূন্যের বেশি বৈধ দানের পরিমাণ লিখুন (সর্বোচ্চ দুই দশমিক স্থান)।'));
      document.getElementById('gift-tax-amount')?.focus();
      return;
    }
    if (!validGiftDate(dateOfGift, localToday())) {
      setInvalidGiftField('date');
      setFormError(t('Select a valid gift date, not in the future.', 'ভবিষ্যতের নয়, এমন বৈধ দানের তারিখ নির্বাচন করুন।'));
      document.getElementById('gift-tax-date')?.focus();
      return;
    }
    if (!bothAdded) {setStep(1); return;}
    if(profileLoading){setFormError(t('Wait for your profile to finish loading.','প্রোফাইল লোড শেষ হলে এগিয়ে যান।'));return;}
    setInvalidGiftField(null);
    setFormError('');
    setPaymentAttemptKey(null);
    setPaymentInput(null);
    setPaymentOutcome(null);
    setCheckoutOpen(false);
    setPaymentChannel(null);setPaymentMethod(null);setPaymentMethodGroup(null);setPaymentAcknowledged(false);
    if(journey?.showPaymentRemarks){
      const synced=syncGiftTaxPayerDraft({payerName:candidateName,payerTin:candidateTin,receiptPhone:candidatePhone,receiptEmail:candidateEmail},payerPresentation);
      setPayerName(synced.payerName);setPayerTin(synced.payerTin);
      setReceiptPhone(synced.receiptPhone);setReceiptEmail(synced.receiptEmail);
      setPayerStageUsed(true);setRemarksReturnToPreview(false);setStep(5);
    }else{setPayerStageUsed(false);setStep(3);}
  };
  // Complete the EXISTING sample bank journey without suggesting Treasury settlement:
  // Reuse the immutable SIM reference; never charge real funds.
  const continueSimulatedBankPayment = async () => {
    if (!paymentInput || paymentOutcome?.kind!=='SIMULATED_PENDING' || paymentBusy) return;
    setPaymentBusy(true);
    try{if(!canRunGiftSimulation)return;setPaymentOutcome(signedIn||connectedGuest||disconnectedDemoMode
      ?await persistGiftTaxSimulation(paymentInput,'BANK_BRANCH',guestSimulation)
      :{kind:'SIMULATED_SUCCESS',reference:paymentOutcome.reference,method:'BANK_BRANCH',createdAt:new Date().toISOString()});}
    catch{/* Retain the unconfirmed slip for explicit retry. */}
    finally{setPaymentBusy(false);}
  };
  const retryGiftSync=async()=>{
    if(!paymentInput||paymentOutcome?.kind!=='SIMULATED_SYNC_PENDING'||paymentBusy)return;
    setPaymentBusy(true);
    try{if(!canRunGiftSimulation)return;setPaymentOutcome(await persistGiftTaxSimulation(paymentInput,paymentOutcome.method,guestSimulation));}
    catch{/* Retain the original recovery reference, not a new attempt. */}
    finally{setPaymentBusy(false);}
  };
  const validatePayer = () => {
    if(donorRoleIdentityMismatch){
      setFormError(t('The selected donor does not match your linked profile. Choose Facilitator, or return to Step 1 and change the donor.',
        'নির্বাচিত দাতা আপনার সংযুক্ত প্রোফাইলের সঙ্গে মেলে না। সহায়তাকারী নির্বাচন করুন, অথবা ধাপ ১-এ ফিরে দাতা পরিবর্তন করুন।'));
      return false;
    }
    if(facilitatorUnavailableBlocked){
      setFormError(t('Authoritative linked account details are required to continue as a logged-in facilitator. Complete your linked registration profile, change the donor in Step 1, or log out for a walk-in payment.',
        'লগইন করা সহায়তাকারী হিসেবে এগোতে আপনার সংযুক্ত অ্যাকাউন্টের যাচাইকৃত নিবন্ধন তথ্য প্রয়োজন। সংযুক্ত প্রোফাইল সম্পূর্ণ করুন, ধাপ ১-এ দাতা পরিবর্তন করুন, অথবা ওয়াক-ইন পেমেন্টের জন্য লগআউট করুন।'));
      return false;
    }
    if (payerName.trim().length < 2) {
      setPayerError('name');document.getElementById('gift-review-payer-name')?.focus();return false;
    }
    if (!/^01[3-9]\d{8}$/.test(receiptPhone)) {
      setPayerError('phone');document.getElementById('gift-review-phone')?.focus();return false;
    }
    if (!isOptionalReceiptEmailValid(receiptEmail)) {
      setPayerError('email');document.getElementById('gift-review-email')?.focus();return false;
    }
    if (payerTin && !/^\d{12,13}$/.test(payerTin)) {
      setPayerError('tin');document.getElementById('gift-review-payer-tin')?.focus();return false;
    }
    if(!remarksValid){setPayerError(null);setFormError('');document.getElementById('gift-tax-final-remarks')?.focus();return false;}
    if(!payerFieldsValid){setFormError(t('Review the payer details before continuing.','এগিয়ে যাওয়ার আগে পরিশোধকারীর তথ্য যাচাই করুন।'));return false;}
    setPayerError(null);setFormError('');return true;
  };
  const canRunGiftSimulation=!user&&!identityLoading&&(signedIn?Boolean(ownPreview):!activePreviewSession());
  useEffect(()=>{
    if((!connectedGuest&&!disconnectedDemoMode)||!recovered||identityLoading)return;
    if(!canRunGiftSimulation){onClose();return;}
    const shouldRetry=disconnectedDemoMode?recovered.phase!=='bank'&&recovered.phase!=='failed':recovered.phase==='complete';
    if(shouldRetry&&!recoveryStarted.current){recoveryStarted.current=true;void retryGiftSync();}
  },[connectedGuest,disconnectedDemoMode,recovered,identityLoading,canRunGiftSimulation,onClose]);
  const proceedToApprovedChannel=()=>{
    if(estimatedTax===0&&canRunGiftSimulation){setFormError('');void attemptSimulatedPayment();return;}
    if(estimatedTax===0){setFormError(t('Gift Tax certificate issuance is not configured. No certificate or payment has been created.','দানকর সনদ ইস্যুর ব্যবস্থা চালু নেই। কোনো সনদ বা পেমেন্ট তৈরি হয়নি।'));return;}
    if(!payerFieldsValid){setStep(5);setPayerStageUsed(true);return;}
    if(!canRunGiftSimulation){setFormError(t('Official Gift Tax payment is not configured. No payment was initiated.','সরকারি দানকর পরিশোধের ব্যবস্থা চালু নেই। কোনো পেমেন্ট শুরু হয়নি।'));return;}
    setFormError('');setCheckoutOpen(true);
  };
  /** Use the existing payment-method journey, but never submit fictional Gift Tax through an unauthorized service head. */
  const attemptSimulatedPayment = async () => {
    if (!canRunGiftSimulation||paymentBusy || !added.donor || !added.donee || !committedDoneeValid ||
        !bothAdded || parsedAmount === null || estimatedTax === null ||
        !validGiftDate(dateOfGift, localToday())) {
      setFormError(t('Review all required Gift Tax fields before payment.', 'পরিশোধের আগে দানকরের আবশ্যিক তথ্য যাচাই করুন।'));
      setStep(3);
      return;
    }
    const giftMinor = Math.round(parsedAmount * 100);
    const taxMinor = Math.round(estimatedTax * 100);
    if (!Number.isSafeInteger(giftMinor) || !Number.isSafeInteger(taxMinor)) {
      setFormError(t('Gift amount is outside the supported range.', 'দানের পরিমাণ সমর্থিত সীমার বাইরে।'));
      return;
    }
    const key = paymentAttemptKey ?? crypto.randomUUID();
    setPaymentAttemptKey(key);
    const nextInput: GiftTaxPaymentInput = {
      donor: {tin: added.donor.tin, name: added.donor.name},
      // Only a new attempt opts in; older persisted requests replay exactly.
      ...(paymentAttemptKey===null
        ?{recipientIdentitySnapshot:makeSingleRecipientSnapshot(added.donor.tin,added.donor.name)}
        :paymentInput?.recipientIdentitySnapshot
          ?{recipientIdentitySnapshot:paymentInput.recipientIdentitySnapshot}:{}),
      donee: {tin: added.donee.tin, name: added.donee.name,
        tag: committedDoneeClass.tag as GiftTaxPaymentInput['donee']['tag'],
        relationship: committedDoneeClass.relationship || null,
        otherLabel: committedDoneeClass.tag === 'others' ? committedDoneeOther.trim() : null},
      giftAmountMinor: giftMinor, estimatedTaxMinor: taxMinor,
      // Keep the existing SQL/API string contract; the approved form no longer collects gift description.
      description: '', giftDate: dateOfGift, remarks:taxMinor>0?remarks:'', idempotencyKey: key,
      donorJurisdiction:{zone:donorTaxZone,circle:donorTaxCircle,range:donorTaxRange,
        source:selectedDonorMatchesRegistration?'REGISTRATION':selectedDemoDonor?'DEMO_FIXTURE':'UNAVAILABLE'},
      relationshipClaim:relationshipExempt?'confirmed_sample':claimRequested?'requested':'not_claimed',
      ...(taxMinor>0?{declaredRole,payer:{name:payerName.trim(),phone:receiptPhone,email:receiptEmail.trim(),noticeReference:'',tin:payerTin}}:{}),
    };
    setPaymentInput(nextInput);
    if(taxMinor>0 && !remarksValid) {
      setFormError('');
      setCheckoutOpen(false);
      setStep(5);
      return;
    }
    if(taxMinor>0 && (!payerFieldsValid || !paymentChannel || !paymentMethod || !paymentAcknowledged)) {
      setFormError(t('Choose a payment channel and confirm the simulation details.', 'পেমেন্ট মাধ্যম বেছে নিয়ে সিমুলেশনের তথ্য নিশ্চিত করুন।'));
      setCheckoutOpen(true);return;
    }
    setPaymentBusy(true);
    try {
      const nextOutcome=simulateGiftTaxPayment(nextInput,paymentMethod??'SIMULATED',simulateDecline);
      if((connectedGuest||disconnectedDemoMode)&&nextOutcome.kind==='SIMULATED_PENDING')
        prepareGiftTaxBankSlip(nextInput,guestSimulation);
      const persistedOutcome=(signedIn||connectedGuest||disconnectedDemoMode)&&nextOutcome.kind==='SIMULATED_SUCCESS'
        ?await persistGiftTaxSimulation(nextInput,nextOutcome.method,guestSimulation)
        :disconnectedDemoMode&&nextOutcome.kind==='SIMULATED_FAILED'
          ?await persistGiftTaxSimulationFailure(nextInput,paymentMethod??'SIMULATED',nextOutcome,guestSimulation)
          :nextOutcome;
      setPaymentOutcome(persistedOutcome);
    } catch {
      setPaymentOutcome({kind:'SIMULATED_FAILED',reason:t('Unable to prepare the simulation. Retry without losing your details.','সিমুলেশন প্রস্তুত হয়নি। তথ্য না হারিয়ে আবার চেষ্টা করুন।'),retryable:true});
    } finally {
      setPaymentBusy(false);
      setStep(4);
    }
  };
  const line = (label: string, value: React.ReactNode) => <div className="flex items-start justify-between gap-3 border-b border-slate-200 py-2.5 last:border-0">
    <dt className="text-sm text-slate-600">{label}</dt>
    <dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-900">{value}</dd>
  </div>;
  const undoBanner = lastRemoved ? (
    <div className="gift-tax-undo-banner" data-testid="gift-tax-undo-banner">
      <button type="button" className="gift-tax-undo" onClick={undoRemoval} data-testid="gift-tax-undo">
        {t('Undo removal of ', 'ফিরিয়ে আনুন: ')}
        {lastRemoved.party === 'donor' ? t('donor', 'দাতা') : t('donee', 'গ্রহীতা')}
      </button>
    </div>
  ) : null;
  const doneeSectionVisible = Boolean(added.donor && !editing.donor);
  const partyLookup = (party: Party) => {
    const confirmed = added[party];
    const match = searched[party];
    const title = party === 'donor' ? t('Donor', 'দাতা') : t('Donee', 'গ্রহীতা');
    const showUndoInSection = lastRemoved && (
      (party === 'donor' && (lastRemoved.party === 'donor' || !doneeSectionVisible)) ||
      (party === 'donee' && lastRemoved.party === 'donee' && doneeSectionVisible)
    );
    return <section className="gift-tax-person-section" data-testid={'gift-' + party + '-section'}>
      <h2 className="unified-taxpayer-workspace__heading">
        {confirmed && !editing[party]
          ? title
          : editing[party]
            ? (party === 'donor' ? t('Edit donor', 'দাতা সম্পাদনা') : t('Edit donee', 'গ্রহীতা সম্পাদনা'))
            : (party === 'donor' ? t('Add donor', 'দাতা যোগ করুন') : t('Add donee', 'গ্রহীতা যোগ করুন'))}
      </h2>
      {(!confirmed || editing[party]) && <p className="unified-taxpayer-workspace__subheading">
        {editing[party]
          ? (party === 'donee'
              ? t('Update details below, search a new TIN, or cancel to keep the current donee.', 'নিচের তথ্য হালনাগাদ করুন, নতুন টিআইএন খুঁজুন অথবা আগের গ্রহীতাকে রাখতে বাতিল করুন।')
              : t('Search for a replacement, or cancel to keep the current person.', 'নতুন ব্যক্তি খুঁজুন, অথবা আগের ব্যক্তিকে রাখতে বাতিল করুন।'))
          : t('Enter a TIN and search.', 'টিআইএন লিখে অনুসন্ধান করুন।')}
      </p>}
      {showUndoInSection && undoBanner}
      {confirmed && !editing[party] ? <TaxpayerIdentityCard
        className="gift-tax-confirmed-person"
        contentClassName="gift-tax-confirmed-person__content"
        identityClassName="gift-tax-confirmed-person__identity"
        nameClassName="block break-words"
        identifierClassName="block text-sm text-slate-600"
        actionsClassName="gift-tax-confirmed-person__actions"
        testId={'gift-confirmed-' + party}
        nameTestId={'gift-confirmed-name-' + party}
        name={selectedNameMask(confirmed.name)}
        identifier={maskTinForDisplay(confirmed.tin)}
        meta={party === 'donee' && committedDoneeChoice ? <div className="gift-tax-confirmed-person__meta">
          <span className="gift-tax-confirmed-person__relationship" data-testid="gift-committed-relationship">
            {beneficiaryFinalTagLabel(committedDoneeClass.tag || null, committedDoneeClass.relationship || null, language, committedDoneeOther) ?? doneeClassLabel}
          </span>
          <div className="gift-tax-confirmed-person__exemption" data-testid="gift-committed-exemption">
            <span>{eligibilityLabel}</span>
            <span>{t('Exemption claim: ', 'অব্যাহতির দাবি: ')}<strong>{claimStatusLabel}</strong></span>
          </div>
        </div> : undefined}
        actions={<>
          <button type="button" className={secondaryClass} onClick={() => beginEdit(party)}>{t('Change','পরিবর্তন করুন')}</button>
          {party === 'donee' && claimRequested && <button type="button" className={secondaryClass}
            data-testid="gift-withdraw-exemption" onClick={() => changeClaim(false)}>
            {t('Withdraw claim', 'দাবি প্রত্যাহার')}
          </button>}
          <button type="button" className={secondaryClass + ' gift-tax-confirmed-person__remove'}
            aria-label={t('Remove ', 'সরান: ') + title} title={t('Remove from this payment', 'এই পেমেন্ট থেকে সরান')}
            onClick={() => removeParty(party)}>
            <Trash2 size={16} aria-hidden="true" />
            <span>{t('Remove', 'সরান')}</span>
          </button>
        </>}
      /> : <>
        {editing[party] && <div className="gift-tax-editing-notice" role="status">
          <span>{t('Current selection stays in this payment until a replacement is added.',
            'নতুন ব্যক্তি যোগ না করা পর্যন্ত বর্তমান নির্বাচন এই পেমেন্টে থাকবে।')}</span>
          <button type="button" className={secondaryClass} onClick={() => cancelEdit(party)}>
            {t('Cancel editing', 'সম্পাদনা বাতিল')}
          </button>
        </div>}
        <TaxpayerTinLookup language={language} tinId={'gift-' + party + '-tin'} nameId={'gift-' + party + '-name'}
          tin={tinInput[party]} name={match?.name ?? ''} onTinChange={value => updateTin(party, value)}
          onClear={() => updateTin(party, '')} onSearch={() => searchTin(party)}
          canSearch={/^\d{12}$/.test(tinInput[party])} omitNameField directDigitEdit submitOnEnter
          showClearButton={false} suggestedTins={[]}
          tinLabel={party === 'donor' ? t('Donor TIN', 'দাতার টিআইএন') : t('Donee TIN', 'গ্রহীতার টিআইএন')}
          searchLabel={t('Search ', 'খুঁজুন: ') + (party === 'donor' ? t('donor information', 'দাতার তথ্য') : t('donee information', 'গ্রহীতার তথ্য'))}
          inputTestId={'gift-' + party + '-tin-input'} className="unified-taxpayer-workspace__shared-lookup" />
        <div className="unified-taxpayer-workspace__result" aria-live="polite">
          {!match && !lookupError[party] && <div className="unified-taxpayer-workspace__empty">
            <Search size={24} aria-hidden="true" />
            <span>{t('Search a TIN to view taxpayer information.', 'করদাতার তথ্য দেখতে টিআইএন অনুসন্ধান করুন।')}</span>
          </div>}
          {lookupError[party] && <p className="unified-taxpayer-workspace__error" role="alert">{lookupError[party]}</p>}
          {match && <>
            <TaxpayerTinSearchResultCard language={language} tin={match.tin} name={match.name}
              classification={demoTaxpayerCardClassificationLabel(match.tin, language)}
              testId={'gift-' + party + '-result'}
              {...(party === 'donor' ? {onAdd: () => addParty(party), canAdd: true, addLabel: editing.donor ? t('Save changes', 'পরিবর্তন সংরক্ষণ করুন') : t('Add donor', 'দাতা যোগ করুন')} : {})} />
            {party === 'donee' && <div className="gift-tax-donee-completion" data-testid="gift-donee-classification">
              <label htmlFor="gift-donee-relationship" className="gift-tax-field-label">
                {t('Donee’s relationship to the donor', 'দাতার সঙ্গে গ্রহীতার সম্পর্ক')} *
              </label>
              <SearchableSelect id="gift-donee-relationship" required viewportPortal
                ariaLabel={t('Donee tag / relationship', 'গ্রহীতার ট্যাগ / সম্পর্ক')}
                value={doneeChoice} onChange={value => {
                  if (value !== doneeChoice) setCandidateClaimRequested(false);
                  setDoneeChoice(value);
                  setDoneeOther('');
                  setLookupError(current => ({...current,donee:''}));
                }}
                options={doneeOptions} placeholder={t('Select a tag or relationship', 'ট্যাগ বা সম্পর্ক নির্বাচন করুন')}
                searchPlaceholder={t('Search relationships', 'সম্পর্ক খুঁজুন')}
                className="gift-tax-relationship-trigger" />
              {doneeChoice === 'others' && <div>
                <label htmlFor="gift-donee-other" className="gift-tax-field-label">{t('Specify relationship', 'সম্পর্ক লিখুন')} *</label>
                <input id="gift-donee-other" className={inputClass} maxLength={80} value={doneeOther}
                  required aria-invalid={doneeOther.trim().length === 0}
                  onChange={event => {
                    setDoneeOther(event.target.value);
                    setCandidateClaimRequested(false);
                    setLookupError(current => ({...current,donee:''}));
                  }} />
              </div>}
              {doneeClassValid && <GiftTaxRoleExemptionControls
                mode="exemption"
                language={language}
                role={declaredRole}
                onRoleChange={changeDeclaredRole}
                claimRequested={candidateClaimRequested}
                onClaimChange={requested => setCandidateClaimRequested(requested)}
                eligibility={candidateDeclaration.eligibility}
                confirmed={candidateDeclaration.candidateConfirmed}
                canConfirm={candidateDeclaration.canConfirm}
                onConfirm={() => setCandidateClaimRequested(current => !current)}
              />}
              <div className="gift-tax-donee-completion__footer">
                <p className="gift-tax-donee-completion__helper" role="status" data-testid="gift-donee-next-step">
                  {doneeClassValid
                    ? (editing.donee
                        ? t('Relationship selected. Save changes to continue.', 'সম্পর্ক নির্বাচন হয়েছে। এগোতে পরিবর্তন সংরক্ষণ করুন।')
                        : t('Relationship selected. Add this person to your payment.', 'সম্পর্ক নির্বাচন হয়েছে। এই ব্যক্তিকে পেমেন্টে যোগ করুন।'))
                    : doneeChoice === 'others'
                      ? t('Enter the relationship above to continue.', 'এগোতে উপরে সম্পর্ক লিখুন।')
                      : t('Select a relationship above to enable Add donee.', 'গ্রহীতা যোগ করতে উপরে সম্পর্ক নির্বাচন করুন।')}
                </p>
                <button type="button" className="gift-tax-action gift-tax-action--primary gift-tax-add-donee" disabled={!doneeClassValid}
                  onClick={() => addParty('donee')}>
                  {editing.donee ? t('Save changes', 'পরিবর্তন সংরক্ষণ করুন') : t('Add donee', 'গ্রহীতা যোগ করুন')}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>}
            <p className="gift-tax-lookup-notice">
              {t('Sample lookup only — not an NBR verified identity.', 'শুধু নমুনা অনুসন্ধান — NBR যাচাইকৃত পরিচয় নয়।')}
            </p>
          </>}
        </div>
      </>}
    </section>;
  };
  // Use the approved unified payment container; Step 1 is single column (760px), Step 2 keeps the 60:40 summary rail.
  const workspace = (testId: string, content: React.ReactNode, rail: React.ReactNode) =>
    <div className="payment-flow-embedded payment-flow-embedded--unified gift-tax-workspace"
      data-testid={testId}>
      <div className="payment-flow-embedded__content">
        <div className="payment-form-layout payment-flow-embedded__identity unified-taxpayer-workspace">
          <section className="payment-form-layout__sections unified-taxpayer-workspace__editor gift-tax-main">
            {content}
          </section>
          {rail}
        </div>
      </div>
    </div>;

  const progressTotal=step===2&&journey?journey.stages.length:(payerStageUsed||(step===5&&!remarksReturnToPreview))?4:3;
  const progressCurrent=step===5?3:step===3?progressTotal:step;
  const roleControls=(mode:'role'|'exemption')=><GiftTaxRoleExemptionControls mode={mode} language={language} role={declaredRole} onRoleChange={changeDeclaredRole} claimRequested={claimRequested} onClaimChange={changeClaim} eligibility={relationshipEligibility} confirmed={relationshipExempt} canConfirm={confirmationKey!==null} onConfirm={toggleRelationshipConfirmation}/>;
  return <><TaxPayModal title={step === 4 ? t('Payment result','পেমেন্টের ফলাফল')
    : step === 5 ? contactHeading : step === 3 ? (checkoutOpen ? t('Payment channel','পেমেন্ট চ্যানেল')
      : t('Final preview','চূড়ান্ত পর্যালোচনা')) : t('Gift tax','দানকর')}
    ariaLabel={t('Gift tax', 'দানকর')} service="gift"
    className={
      'gift-tax-dialog taxpay-v5-locked' +
      (step === 1 ? ' gift-tax-entry-stage' : '') +
      (step === 2 ? ' gift-tax-details-stage' : '') +
      (step >= 3 ? ' gift-tax-approved-stage' : '') +
      (step === 5 ? ' gift-tax-payer-stage' : '') +
      (step === 4 ? ' gift-tax-result-stage' : '')
    }
    progress={step === 4 || (step === 3 && checkoutOpen) ? undefined : {current: progressCurrent, total: progressTotal, label: t('Steps', 'ধাপ'),
      subtitle: signedIn ? t('Gift tax', 'দানকর') : t('Walk-in payment', 'ওয়াক-ইন পেমেন্ট'),
      accessibilityLabel: t('Payment progress', 'পেমেন্টের অগ্রগতি'),
      accessibilityValueText: t(`Step ${progressCurrent} of ${progressTotal}`, `${new Intl.NumberFormat('bn-BD').format(progressTotal)} ধাপের ${new Intl.NumberFormat('bn-BD').format(progressCurrent)} নম্বর ধাপ`)}}
    closeIconLabel={t('Close Gift Tax', 'দানকর বন্ধ করুন')}
    onClose={requestClose}
    onBack={paymentOutcome?.kind==='SIMULATED_SYNC_PENDING'||paymentBusy?undefined:step === 1 ? onBack : () => {
       if(recovered&&step===4){onClose();return;}
      if(step===4){setStep(3);setCheckoutOpen(false)}
      else if(step===3&&checkoutOpen)setCheckoutOpen(false);
      else if(step===5){setStep(remarksReturnToPreview?3:2);setRemarksReturnToPreview(false);}
      else setStep(step===3?(payerStageUsed?5:2):1);
    }}
    backLabel={step === 1 ? t('Back to Other tax payments', 'অন্যান্য কর পরিশোধে ফিরুন') : t('Back to previous Gift Tax screen', 'আগের দানকর স্ক্রিনে ফিরুন')}
    hideFooter={step === 4}
    footer={<div className="payment-flow-embedded__footer-actions">
      {step === 1 ? <button type="button" className="tax-service-choice__continue"
        disabled={!bothAdded} onClick={continueToDetails}>
        {t('Continue to gift & tax information', 'দান ও করের তথ্যে এগিয়ে যান')}
        <ArrowRight size={18} aria-hidden="true" />
      </button> : step === 2 ? <button type="button" className="tax-service-choice__continue"
        onClick={continueToPreview}>
        {journey?.nextAfterGift==='payer'?payerLabels.continueLabel:t('Continue to final preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}
        <ArrowRight size={18} aria-hidden="true" />
      </button> : step === 5 ? <button type="button" className="tax-service-choice__continue" disabled={facilitatorUnavailableBlocked||donorRoleIdentityMismatch} onClick={()=>{if(validatePayer()){setStep(3);setRemarksReturnToPreview(false);}}}>
        {t('Continue to final preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}<ArrowRight size={18} aria-hidden="true"/>
      </button> : step === 3 ? <button type="button" className="tax-service-choice__continue"
        onClick={() => {
          if(!checkoutOpen){proceedToApprovedChannel();return;}
          void attemptSimulatedPayment();
        }} disabled={paymentBusy || (checkoutOpen && (estimatedTax??0)>0 && (!paymentChannel || !paymentMethod || !paymentAcknowledged))}
        aria-busy={paymentBusy}>
        {estimatedTax === 0 ? (canRunGiftSimulation?t('Generate sample certificate','নমুনা সনদ তৈরি করুন'):t('Generate certificate','সনদ তৈরি করুন'))
          : checkoutOpen ? t('Confirm sample payment','নমুনা পেমেন্ট নিশ্চিত করুন')
          : t('Make payment','পেমেন্ট করুন')}
        <ArrowRight size={18} aria-hidden="true" />
      </button> : null}
    </div>}>
    {step === 1 && workspace('gift-tax-entry-form',
      <>{signedIn&&profileLoading&&<p role="status" className="gift-tax-lookup-notice">{t('Loading your donor profile…','দাতার প্রোফাইল লোড হচ্ছে…')}</p>}
        {signedIn&&!profileLoading&&!ownTin&&!ownDonor&&<p className="gift-tax-lookup-notice" role="status">{t('Your linked donor profile is unavailable. Use the existing TIN search to review a sample record.','সংযুক্ত দাতা প্রোফাইল পাওয়া যায়নি। নমুনা তথ্য দেখতে বিদ্যমান টিআইএন অনুসন্ধান করুন।')}</p>}
        {!(signedIn&&profileLoading)&&partyLookup('donor')}{doneeSectionVisible&&partyLookup('donee')}
      </>,
      null
    )}
    {step === 2 && workspace('gift-tax-details-form',
      <>
        <div className="gift-tax-details-intro"><h2 className="unified-taxpayer-workspace__heading">{t('Gift & tax information', 'দান ও করের তথ্য')}</h2>
          <p className="unified-taxpayer-workspace__subheading">{t('Enter and review the details of the gift.', 'দানের বিবরণ লিখুন ও যাচাই করুন।')}</p></div>
        <div className="gift-tax-details-grid">
          <div><label htmlFor="gift-tax-date" className="gift-tax-field-label">{t('Date of gift', 'দানের তারিখ')} *</label>
            <input id="gift-tax-date" className={inputClass} type="date" max={localToday()}
              value={dateOfGift} required aria-invalid={invalidGiftField === 'date'}
              aria-describedby={invalidGiftField === 'date' ? 'gift-tax-date-error' : undefined}
              onChange={event => {setDateOfGift(event.target.value);setFormError('');setInvalidGiftField(null);}} />
            {invalidGiftField === 'date' && <p id="gift-tax-date-error" role="alert"
              className="unified-taxpayer-workspace__error">{formError}</p>}</div>
          <div><label htmlFor="gift-tax-amount" className="gift-tax-field-label">{t('Gift amount (৳)', 'দানের পরিমাণ (৳)')} *</label>
            <input id="gift-tax-amount" className={inputClass} inputMode="decimal" autoComplete="off" placeholder="2500000"
              value={giftAmount} required aria-invalid={invalidGiftField === 'amount'}
              aria-describedby={invalidGiftField === 'amount' ? 'gift-tax-amount-error' : undefined}
              onChange={event => {setGiftAmount(event.target.value);setFormError('');setInvalidGiftField(null);}} />
            {invalidGiftField === 'amount' && <p id="gift-tax-amount-error" role="alert"
              className="unified-taxpayer-workspace__error">{formError}</p>}</div>
        </div>
        {formError && !invalidGiftField && <p role="alert" className="unified-taxpayer-workspace__error">{formError}</p>}
        <p className="gift-tax-lookup-notice">{t('Where applicable, the estimate assumes the annual ৳20,000 allowance is available. Prior gifts and official exemption eligibility are not verified.', 'প্রযোজ্য ক্ষেত্রে বার্ষিক ২০,০০০ টাকার অব্যাহতি অব্যবহৃত ধরে হিসাব করা হয়। আগের দান ও সরকারি অব্যাহতির যোগ্যতা যাচাই করা হয়নি।')}</p>
      </>,
      <aside className="unified-taxpayer-workspace__rail gift-tax-aside payment-form-summary"
        data-testid="gift-tax-payment-summary">
        <h3 className="unified-taxpayer-workspace__rail-title"><ReceiptText size={17} aria-hidden="true"/>{t('Payment summary', 'পেমেন্ট সারসংক্ষেপ')}</h3>
        <p className="payment-form-summary__eyebrow">{t('Estimated gift tax', 'আনুমানিক দানকর')}</p>
        <p className="payment-form-summary__total" data-testid="gift-tax-estimate"
          aria-live="polite" aria-atomic="true">{estimatedTax === null ? '—' : '৳ ' + number(estimatedTax)}</p>
        <p className="payment-form-summary__amount-words">{amountInTakaWords(estimatedTax, language) ?? '—'}</p>
        <dl className="gift-tax-summary-lines payment-form-summary__rows">
          {line(t('Assessment year','করবর্ষ'),<output data-testid="gift-details-assessment-year" aria-live="polite">{assessmentYear??'—'}</output>)}
          {line(t('Total gift amount','মোট দানের পরিমাণ'),<span data-testid="gift-summary-gift">{breakdown===null?'—':'৳ '+number(breakdown.giftMinor/100)}</span>)}
          {line(relationshipExempt?t('Claimed exempted amount (sample)','দাবিকৃত অব্যাহতিপ্রাপ্ত পরিমাণ (নমুনা)'):t('Standard exempted amount (estimate)','সাধারণ অব্যাহতিপ্রাপ্ত পরিমাণ (আনুমানিক)'),<span data-testid="gift-summary-exempt">{breakdown===null?'—':'৳ '+number(breakdown.exemptMinor/100)}</span>)}
          {line(t('Taxable amount','করযোগ্য পরিমাণ'),<span data-testid="gift-summary-taxable">{breakdown===null?'—':'৳ '+number(breakdown.taxableMinor/100)}</span>)}
          {line(t('Applicable Gift Tax percentage','প্রযোজ্য দানকরের হার'),previewRateLabel)}
          {line(t('Relationship exemption', 'সম্পর্কভিত্তিক অব্যাহতি'), <span data-testid="gift-exemption-summary">{eligibilityLabel}</span>)}
          {line(t('Exemption claim','অব্যাহতির দাবি'),<span role="status" data-testid="gift-claim-summary">{claimStatusLabel}</span>)}
        </dl>
        <GiftTaxSlabBreakdown breakdown={breakdown} language={language} formatAmount={number}/>
      </aside>
    )}

    {step === 3 && checkoutOpen && <div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-checkout"
      data-testid="gift-tax-checkout">
      <PaymentChannelScreen language={language} testId="gift-approved-channel">
        <PaymentMethodSelector language={language} channel={paymentChannel} methodGroup={paymentMethodGroup}
          method={paymentMethod}
          onChannelChange={(channel,method)=>{setPaymentChannel(channel);setPaymentMethod(method);setPaymentMethodGroup(null);setPaymentAcknowledged(false);}}
          onGroupChange={group=>{setPaymentMethodGroup(group);setPaymentMethod(null);setPaymentAcknowledged(false);}}
          onMethodChange={method=>{setPaymentMethod(method);setPaymentAcknowledged(false);}}
          simulateDecline={simulateDecline} onSimulateDeclineChange={setSimulateDecline}/>
        {paymentChannel && paymentMethod && <label className="payment-review__ack">
          <input type="checkbox" checked={paymentAcknowledged}
            onChange={event=>setPaymentAcknowledged(event.target.checked)} />
          <span>{t('I have checked the donor, donee, gift details and estimated tax. This is a sample, not an official payment.',
            'দাতা, গ্রহীতা, দানের তথ্য ও আনুমানিক কর যাচাই করেছি। এটি নমুনা, সরকারি পেমেন্ট নয়।')}</span>
        </label>}
        <p className="gift-tax-lookup-notice mx-4 mb-4" role="note">
          {t('Sample payment — no funds, official challan or donor tax credit will be created.',
            'নমুনা পেমেন্ট — অর্থ, সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হবে না।')}
        </p>
        {formError && <p className="unified-taxpayer-workspace__error" role="alert">{formError}</p>}
      </PaymentChannelScreen>
    </div>}
    {step===5&&journey?.showPaymentRemarks&&<div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-preview" data-testid="gift-tax-payer-stage">
      <section className="payment-review payment-review--unified-v5"><div className="payment-review__main">
          {roleControls('role')}
          {donorRoleIdentityMismatch&&<div className="gift-tax-lookup-notice rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 space-y-2.5" role="alert" data-testid="gift-tax-donor-role-mismatch">
            <p>{t('The selected donor does not match your linked profile. Choose Facilitator to continue for this donor, or return to Step 1 and change the donor.','নির্বাচিত দাতা আপনার সংযুক্ত প্রোফাইলের সঙ্গে মেলে না। এই দাতার হয়ে এগোতে সহায়তাকারী নির্বাচন করুন, অথবা ধাপ ১-এ ফিরে দাতা পরিবর্তন করুন।')}</p>
            <button type="button" className={secondaryClass} onClick={()=>{setFormError('');setStep(1);}}>{t('Change donor in Step 1','ধাপ ১-এ দাতা পরিবর্তন করুন')}</button>
          </div>}
          {facilitatorUnavailableBlocked&&<div className="gift-tax-lookup-notice rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 space-y-2.5" role="alert" data-testid="gift-facilitator-binding-notice">
            <p>{t('Authoritative linked account details are unavailable for this logged-in account, so manual facilitator entry is disabled. Update your linked account registration profile, select yourself as donor in Step 1, or log out for a walk-in payment.',
              'এই লগইন অ্যাকাউন্টের যাচাইকৃত নিবন্ধন তথ্য পাওয়া যায়নি, তাই নিজ হাতে অন্য সহায়তাকারীর তথ্য বসানো যাবে না। সংযুক্ত প্রোফাইলের নিবন্ধন তথ্য হালনাগাদ করুন, ধাপ ১-এ নিজের টিআইএন দাতা হিসেবে নির্বাচন করুন, অথবা ওয়াক-ইন পেমেন্টের জন্য লগআউট করুন।')}</p>
            <button type="button" className={secondaryClass} onClick={()=>{setFormError('');setStep(1);}}>{t('Change donor in Step 1','ধাপ ১-এ দাতা পরিবর্তন করুন')}</button>
          </div>}
          <PaymentPayerDetails language={language} facilitator={facilitating} title={contactHeading}
            headingId="gift-approved-payer-title" hideHint
            accountDetails={facilitatorAccountDetails ?? undefined}>
            {facilitatorUnavailableBlocked ? (
              <p className="gift-tax-lookup-notice" data-testid="gift-facilitator-unavailable-guard">
                {t('Logged-in facilitator payments use only verified linked account identity and cannot substitute another person manually.',
                  'লগইন অবস্থায় সহায়তাকারী হিসেবে কেবল সংযুক্ত অ্যাকাউন্টের যাচাইকৃত পরিচিতি ব্যবহৃত হয়; হাতে অন্য ব্যক্তির তথ্য বসানো অনুমোদিত নয়।')}
              </p>
            ) : (
              <>
                <div className="payment-identity__receipt-row">
                  <div>
                    <label htmlFor="gift-review-payer-name">{contactNameLabel} *</label>
                    <input id="gift-review-payer-name" className="gift-tax-field-control"
                      autoComplete="name" required placeholder={t('Your full name','আপনার পূর্ণ নাম')}
                      value={payerName} readOnly={readOnlyPayerName} aria-readonly={readOnlyPayerName||undefined} aria-invalid={payerError==='name'}
                      onChange={e=>{if(!readOnlyPayerName){setPayerName(e.target.value);setPayerError(null)}}}/>
                    {payerError==='name'&&<p role="alert">{readOnlyPayerName?t('Your linked account name is unavailable. Update your account profile.','সংযুক্ত অ্যাকাউন্টের নাম পাওয়া যায়নি। অ্যাকাউন্ট প্রোফাইল হালনাগাদ করুন।'):t('Enter a name of at least two characters.','অন্তত দুই অক্ষরের নাম লিখুন।')}</p>}
                  </div>
                  <div>
                    <label htmlFor="gift-review-phone">{contactPhoneLabel} *</label>
                    <input id="gift-review-phone" className="gift-tax-field-control"
                      type="tel" inputMode="numeric" autoComplete="tel-national"
                      placeholder="01XXXXXXXXX" maxLength={11} required
                      value={receiptPhone} readOnly={readOnlyPayerPhone} aria-readonly={readOnlyPayerPhone||undefined} aria-invalid={payerError==='phone'}
                      onChange={e=>{if(!readOnlyPayerPhone){setReceiptPhone(e.target.value.replace(/\D/g,'').slice(0,11));setPayerError(null)}}}/>
                    {payerError==='phone'&&<p role="alert">{t('Enter a valid Bangladeshi mobile number.','সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।')}</p>}
                  </div>
                  <div>
                    <label htmlFor="gift-review-email">{contactEmailLabel}</label>
                    <input id="gift-review-email" type="email" className="gift-tax-field-control"
                      autoComplete="email" maxLength={254} placeholder="name@example.com"
                      value={receiptEmail} readOnly={readOnlyPayerEmail} aria-readonly={readOnlyPayerEmail||undefined} aria-invalid={payerError==='email'}
                      onChange={e=>{if(!readOnlyPayerEmail){setReceiptEmail(e.target.value);setPayerError(null)}}}/>
                    {payerError==='email'&&<p role="alert">{t('Enter a valid email or leave blank.','সঠিক ইমেইল দিন অথবা খালি রাখুন।')}</p>}
                  </div>
                </div>
                <div className="gift-tax-payer-tin" data-testid="gift-tax-payer-tin">
                  <TaxpayerTinLookup language={language} directDigitEdit
                    tinId="gift-review-payer-tin" nameId="gift-review-payer-lookup-name"
                    tin={payerTin} name={payerLookup?.name??''}
                    onTinChange={value=>{if(!readOnlyPayerTin){setPayerTin(value);setPayerLookup(null);setPayerLookupSearchedTin('');setPayerError(null)}}}
                    onSearch={()=>{const found=lookupSampleTaxpayer(payerTin);
                      const foundName=found?(bn?found.nameBn:found.nameEn):'';
                      setPayerLookupSearchedTin(payerTin);
                      setPayerLookup(found?{tin:payerTin,name:foundName}:null);
                      if(found&&!readOnlyPayerName&&!payerName.trim()){setPayerName(foundName);setPayerError(null);}
                    }}
                    onClear={()=>{if(!readOnlyPayerTin){setPayerTin('');setPayerLookup(null);setPayerLookupSearchedTin('');setPayerError(null)}}}
                    omitNameField maxTinLength={13} requiredTin={false} readonlyTin={readOnlyPayerTin}
                    canSearch={!readOnlyPayerTin&&/^\d{12,13}$/.test(payerTin)}
                    tinLabel={contactTinLabel+' '+t('(optional)','(ঐচ্ছিক)')}
                    searchLabel={payerLabels.searchLabel}
                    tinPlaceholder={t('12- or 13-digit TIN','১২ বা ১৩ সংখ্যার টিআইএন')}
                    invalidTin={payerError==='tin'}/>
                  {payerError==='tin'&&<p role="alert">{t('Use 12 or 13 digits, or leave blank.',
                    '১২ বা ১৩ সংখ্যা লিখুন, অথবা খালি রাখুন।')}</p>}
                  {!readOnlyPayerTin&&payerLookup&&payerLookup.tin===payerTin&&<>
                    <TaxpayerTinSearchResultCard
                      identityRole={facilitating?'facilitator':'taxpayer'}
                      language={language}
                      tin={payerLookup.tin}
                      name={payerLookup.name}
                      classification={demoTaxpayerCardClassificationLabel(payerLookup.tin,language)}
                      testId="gift-facilitator-tin-result"
                    />
                    <p className="gift-tax-lookup-notice">
                      {t('Sample lookup only — not an NBR verified identity. Your entered name stays editable.',
                        'শুধু নমুনা অনুসন্ধান — NBR যাচাইকৃত পরিচয় নয়। আপনার লেখা নাম সম্পাদনাযোগ্য থাকবে।')}
                    </p>
                  </>}
                  {!readOnlyPayerTin&&!payerLookup&&payerLookupSearchedTin&&payerLookupSearchedTin===payerTin&&(
                    <p role="status" className="gift-tax-lookup-notice" data-testid="gift-facilitator-tin-not-found">
                      {t('No sample taxpayer record matches this TIN. You can still continue with manual facilitator details.',
                        'এই টিআইএনের জন্য কোনো নমুনা করদাতার তথ্য পাওয়া যায়নি। তবুও হাতে লেখা সহায়তাকারীর তথ্য দিয়ে এগোতে পারবেন।')}
                    </p>
                  )}
                </div>
              </>
            )}
          </PaymentPayerDetails>
          <PaymentRemarksField
            id="gift-tax-final-remarks"
            validationId="gift-remarks-limit"
            language={language}
            value={remarks}
            onChange={nextValue=>{setRemarks(nextValue);setFormError('');}}
            placeholder={t('e.g. Gift document or payment reference','যেমন দানের দলিল বা পেমেন্ট রেফারেন্স')}
            textareaClassName="gift-tax-field-control"
            rows={4}
            variant="unified"
          />

      {formError&&<p className="unified-taxpayer-workspace__error" role="alert">{formError}</p>}
      </div></section>
    </div>}
    {step === 3 && !checkoutOpen && <div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-preview"
      data-testid="gift-tax-review">
      <section className="payment-review payment-review--unified-v5"
        aria-labelledby="gift-tax-review-heading">
        <div className="payment-review__main">
          <PaymentReviewDetails language={language} headingId="gift-tax-review-heading"
            testId="unified-v3-gift-payment-details" actions={
              <div className="unified-v3-review__actions">
                <button type="button" onClick={()=>setStep(1)}>
                  <Pencil size={14} aria-hidden="true"/>{t('Donor / Donee','দাতা / গ্রহীতা')}
                </button>
                <button type="button" aria-label={t('Edit gift information','দানের তথ্য সম্পাদনা')} onClick={()=>setStep(2)}>
                  <Pencil size={14} aria-hidden="true"/>{t('Gift & amount','দান ও পরিমাণ')}
                </button>
              </div>}>
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table gift-tax-approved-table gift-tax-parties-table"
                aria-label={t('Donor and donee information','দাতা ও গ্রহীতার তথ্য')}>
                <thead><tr>
                  <th scope="col">{t('Field','বিবরণ')}</th>
                  <th scope="col">{t('Donor','দাতা')}</th>
                  <th scope="col">{t('Donee','গ্রহীতা')}</th>
                </tr></thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Masked name','মাস্ককৃত নাম')}</th>
                    <td data-testid="gift-preview-donor-name">{selectedNameMask(added.donor?.name??'')}</td>
                    <td data-testid="gift-preview-donee-name">{selectedNameMask(added.donee?.name??'')}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Masked TIN','মাস্ককৃত টিআইএন')}</th>
                    <td data-testid="gift-preview-donor">{maskTinForDisplay(added.donor?.tin)}</td>
                    <td data-testid="gift-preview-donee">{maskTinForDisplay(added.donee?.tin)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Tax zone','কর অঞ্চল')}</th>
                    <td data-testid="gift-preview-zone">{donorTaxZone||unavailableJurisdictionLabel}</td>
                    <td data-testid="gift-preview-donee-zone">{doneeTaxZone||unavailableJurisdictionLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Tax circle','কর সার্কেল')}</th>
                    <td data-testid="gift-preview-circle">{donorTaxCircle||unavailableJurisdictionLabel}</td>
                    <td data-testid="gift-preview-donee-circle">{doneeTaxCircle||unavailableJurisdictionLabel}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table unified-v3-review__table--kv gift-tax-kv-table"
                aria-label={t('Gift information','দানের তথ্য')}>
                <thead><tr>
                  <th scope="col" colSpan={2}>{t('Gift information','দানের তথ্য')}</th>
                </tr></thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Date of gift','দানের তারিখ')}</th>
                    <td data-testid="gift-preview-date">{dateOfGift}</td>
                  </tr>
                  <tr>
                    <th scope="row">{canRunGiftSimulation ? t('Assessment year (sample)','করবর্ষ (নমুনা)') : t('Assessment year','করবর্ষ')}</th>
                    <td data-testid="gift-preview-assessment-year">{assessmentYear??'—'}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Relationship','সম্পর্ক')}</th>
                    <td data-testid="gift-preview-relationship">{doneeClassLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Gift amount','দানের পরিমাণ')}</th>
                    <td data-testid="gift-preview-gift-amount">{'৳ '+number(parsedAmount??0)}</td>
                  </tr>
                  {journey?.showPaymentRemarks&&<tr>
                    <th scope="row">{t('Declared role','ঘোষিত ভূমিকা')}</th>
                    <td data-testid="gift-role-preview">{declaredRoleLabel}</td>
                  </tr>}
                  <tr>
                    <th scope="row">{t('Tax liability belongs to','কর দায় যাঁর')}</th>
                    <td>{t('Donor','দাতা')} ({selectedNameMask(added.donor?.name??'')})</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Through','মাধ্যম')}</th>
                    <td>{selectedNameMask(added.donee?.name??'')}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('On behalf of','যার পক্ষে')}</th>
                    <td>{selectedNameMask(added.donor?.name??'')}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table unified-v3-review__table--kv gift-tax-kv-table"
                aria-label={t('Tax calculation','কর হিসাব')}>
                <thead><tr>
                  <th scope="col" colSpan={2}>{t('Tax calculation','কর হিসাব')}</th>
                </tr></thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Relationship exemption','সম্পর্কভিত্তিক অব্যাহতি')}</th>
                    <td data-testid="gift-exemption-preview">{eligibilityLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Exemption claim','অব্যাহতির দাবি')}</th>
                    <td data-testid="gift-claim-preview">{claimStatusLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Exempted amount','অব্যাহতিপ্রাপ্ত পরিমাণ')}</th>
                    <td data-testid="gift-preview-exempt">{breakdown===null?'—':'৳ '+number(breakdown.exemptMinor/100)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Taxable amount','করযোগ্য পরিমাণ')}</th>
                    <td data-testid="gift-preview-taxable">{breakdown===null?'—':'৳ '+number(breakdown.taxableMinor/100)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Applicable tax rate','প্রযোজ্য করের হার')}</th>
                    <td data-testid="gift-preview-rates">{previewRateLabel}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <p className="gift-tax-lookup-notice" data-testid="gift-preview-metadata-notice">{t('Jurisdiction is shown from the selected donor’s and donee’s available demo profile or matching linked profile. The assessment year is projected from the gift date; this is not an official assessment.','নির্বাচিত দাতা ও গ্রহীতার ডেমো প্রোফাইল বা মিলে যাওয়া সংযুক্ত প্রোফাইলে থাকা কর অঞ্চল ও সার্কেল দেখানো হয়। দানের তারিখ থেকে করবর্ষ নির্ধারণ করা হয়েছে; এই হিসাব সরকারি কর নির্ধারণ নয়।')}</p>
            <PaymentReviewTotal language={language}
              label={t('Estimated Gift Tax total','আনুমানিক দানকরের মোট')}
              amount={estimatedTax??0}
              formatted={'৳ '+number(estimatedTax??0)}
              testId="gift-preview-total"
              outputTestId="gift-preview-payable"
              wordsTestId="gift-preview-total-in-words"/>
          </PaymentReviewDetails>
          {journey?.showPaymentRemarks&&<PaymentPayerDetails language={language} facilitator={facilitating}
            title={previewContactHeading} headingId="gift-approved-payer-title"
            actions={<div className="unified-v3-review__actions">
              <button type="button" onClick={()=>{setFormError('');setRemarksReturnToPreview(true);setStep(5);}}>
                <Pencil size={14} aria-hidden="true"/>{t('Edit','সম্পাদনা করুন')}
              </button>
            </div>}
            summaryFields={[
              {label:contactNameLabel,value:payerName||'—'},
              {label:contactPhoneLabel,value:receiptPhone||'—'},
              {label:payerLabels.previewEmailLabel,value:receiptEmail||'—'},
              {label:contactTinLabel,value:maskTinForDisplay(payerTin)},
              {label:paymentRemarksLabel(language),value:remarks||'—',fullWidth:true},
            ]}/>}
          {formError&&<p className="unified-taxpayer-workspace__error" role="alert">{formError}</p>}
          {canRunGiftSimulation && <>
            <p role="status" className="gift-tax-lookup-notice" data-testid="gift-tax-review-complete">
              {t('Sample review. No money was charged, and no official challan or donor credit has been created.',
                'নমুনা পর্যালোচনা। কোনো টাকা কাটা হয়নি এবং সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হয়নি।')}
            </p>
            <button type="button" className="gift-tax-close-preview"
              onClick={requestClose}>{t('Close preview','পর্যালোচনা বন্ধ করুন')}</button>
          </>}
        </div>
      </section>
    </div>}
    {step === 4 && paymentInput && paymentOutcome && (!recovered||!identityLoading&&!user) && <div
      className="gift-tax-approved-flow gift-tax-result-workspace"
      data-testid="gift-tax-result-workspace">
      <GiftTaxPaymentResult signedIn={signedIn} language={language} input={paymentInput} outcome={paymentOutcome}
        onBack={()=>{
          dismissGiftTaxPending(guestSimulation);
          if(recovered){onClose();return;}
          if(paymentOutcome.kind==='SIMULATED_PENDING'){
            setPaymentInput(null);setPaymentOutcome(null);setPaymentAttemptKey(null);
          }
          setCheckoutOpen(false);setStep(3);
        }}
        onRetry={()=>{setCheckoutOpen(true);setStep(3);setPaymentAcknowledged(false);}}
        onContinueBank={continueSimulatedBankPayment}
        onRefresh={retryGiftSync} busy={paymentBusy}
        onLogin={()=>{dismissGiftTaxPending(guestSimulation);onClose();navigate('taxpayer_login');}}/>
    </div>}
  </TaxPayModal>
    {exitPromptOpen && <WalkInDiscardConfirmation language={language} onKeepEditing={() => setExitPromptOpen(false)} onDiscard={()=>{dismissGiftTaxPending(guestSimulation);onClose();}} />}
  </>;
}

