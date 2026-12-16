import {useState} from 'react';
import {lookupSampleTaxpayer} from '../../../services/sampleTaxpayerLookup';
import {initialDoneeEditDeclaration, resolveDoneeCommitDeclaration, resolveDonorSaveEffects} from '../../../services/giftTaxStep1State';
import type {Language} from '../../../types/tax';
import type {GiftTaxDeclaredRole} from '../GiftTaxRoleExemptionControls';
import {emptyParties, type Party, type PartyMap, type Person} from './helpers';

export interface RemovedPartyEntry {
  party: Party;
  person: Person;
  doneeChoice: string;
  doneeOther: string;
}

export function useGiftTaxPartyState(options: {
  language: Language;
  declaredRole: GiftTaxDeclaredRole;
  doneeChoice: string;
  doneeOther: string;
  doneeClassValid: boolean;
  committedDoneeChoice: string;
  committedDoneeOther: string;
  claimRequested: boolean;
  confirmedRelationshipKey: string | null;
  candidateClaimRequested: boolean;
  setDoneeChoice: (v: string) => void;
  setDoneeOther: (v: string) => void;
  setCommittedDoneeChoice: (v: string) => void;
  setCommittedDoneeOther: (v: string) => void;
  setClaimRequested: (v: boolean) => void;
  setConfirmedRelationshipKey: (v: string | null) => void;
  setCandidateClaimRequested: (v: boolean) => void;
  onResetDonorPayerDraft: () => void;
}) {
  const {
    language,
    declaredRole,
    doneeChoice,
    doneeOther,
    doneeClassValid,
    committedDoneeChoice,
    committedDoneeOther,
    claimRequested,
    confirmedRelationshipKey,
    candidateClaimRequested,
    setDoneeChoice,
    setDoneeOther,
    setCommittedDoneeChoice,
    setCommittedDoneeOther,
    setClaimRequested,
    setConfirmedRelationshipKey,
    setCandidateClaimRequested,
    onResetDonorPayerDraft,
  } = options;
  const bn = language === 'bn';
  const t = (en: string, bd: string) => (bn ? bd : en);

  const [tinInput, setTinInput] = useState<Record<Party, string>>({donor: '', donee: ''});
  const [searched, setSearched] = useState<PartyMap>(emptyParties);
  const [added, setAdded] = useState<PartyMap>(emptyParties);
  const [lookupError, setLookupError] = useState<Record<Party, string>>({donor: '', donee: ''});
  const [editing, setEditing] = useState<Record<Party, boolean>>({donor: false, donee: false});
  const [lastRemoved, setLastRemoved] = useState<RemovedPartyEntry | null>(null);

  const updateTin = (party: Party, value: string) => {
    setTinInput((current) => ({...current, [party]: value}));
    setSearched((current) => ({...current, [party]: null}));
    if (!editing[party]) setAdded((current) => ({...current, [party]: null}));
    setLookupError((current) => ({...current, [party]: ''}));
    if (party === 'donee') {
      setDoneeChoice('');
      setDoneeOther('');
      setCandidateClaimRequested(false);
    }
  };

  const beginEdit = (party: Party) => {
    const current = added[party];
    if (!current) return;
    setEditing((states) => ({...states, [party]: true}));
    setTinInput((values) => ({...values, [party]: current.tin}));
    setSearched((values) => ({...values, [party]: party === 'donee' ? current : null}));
    setLookupError((values) => ({...values, [party]: ''}));
    if (party === 'donee') {
      setDoneeChoice(committedDoneeChoice);
      setDoneeOther(committedDoneeOther);
      setCandidateClaimRequested(
        initialDoneeEditDeclaration({
          donorTin: added.donor?.tin,
          committedDoneeTin: current.tin,
          committedDoneeChoice,
          committedDoneeOther,
          claimRequested,
          confirmedRelationshipKey,
        }),
      );
    }
  };

  const cancelEdit = (party: Party) => {
    setEditing((states) => ({...states, [party]: false}));
    setTinInput((values) => ({...values, [party]: added[party]?.tin ?? ''}));
    setSearched((values) => ({...values, [party]: null}));
    setLookupError((values) => ({...values, [party]: ''}));
    if (party === 'donee') {
      setDoneeChoice(committedDoneeChoice);
      setDoneeOther(committedDoneeOther);
      setCandidateClaimRequested(
        initialDoneeEditDeclaration({
          donorTin: added.donor?.tin,
          committedDoneeTin: added.donee?.tin,
          committedDoneeChoice,
          committedDoneeOther,
          claimRequested,
          confirmedRelationshipKey,
        }),
      );
    }
  };

  const removeParty = (party: Party) => {
    const current = added[party];
    if (!current) return;
    setConfirmedRelationshipKey(null);
    setClaimRequested(false);
    setCandidateClaimRequested(false);
    setLastRemoved({party, person: current, doneeChoice: committedDoneeChoice, doneeOther: committedDoneeOther});
    setAdded((values) => ({...values, [party]: null}));
    setEditing((values) => ({...values, [party]: false}));
    setTinInput((values) => ({...values, [party]: ''}));
    setSearched((values) => ({...values, [party]: null}));
    setLookupError((values) => ({...values, [party]: ''}));
    if (party === 'donor') {
      // A rejected or uncommitted donee lookup belongs to the removed donor.
      // Clear it before a replacement donor is attached; committed donees
      // remain available for the existing explicit reconfirmation flow.
      if (!added.donee) {
        setTinInput(values => ({...values, donee: ''}));
        setSearched(values => ({...values, donee: null}));
        setLookupError(values => ({...values, donee: ''}));
        setEditing(values => ({...values, donee: false}));
        setDoneeChoice('');
        setDoneeOther('');
        setCommittedDoneeChoice('');
        setCommittedDoneeOther('');
      }
      if (declaredRole === 'donor') onResetDonorPayerDraft();
    }
    if (party === 'donee') {
      setDoneeChoice('');
      setDoneeOther('');
      setCommittedDoneeChoice('');
      setCommittedDoneeOther('');
    }
  };

  const undoRemoval = () => {
    if (!lastRemoved) return;
    const {party, person, doneeChoice: choice, doneeOther: other} = lastRemoved;
    const opposite = party === 'donor' ? 'donee' : 'donor';
    if (added[party] || added[opposite]?.tin === person.tin) {
      setLastRemoved(null);
      return;
    }
    setAdded((values) => ({...values, [party]: person}));
    setTinInput((values) => ({...values, [party]: person.tin}));
    setEditing((values) => ({...values, [party]: false}));
    setSearched((values) => ({...values, [party]: null}));
    setLookupError((values) => ({...values, [party]: ''}));
    setClaimRequested(false);
    setConfirmedRelationshipKey(null);
    setCandidateClaimRequested(false);
    if (party === 'donee') {
      setDoneeChoice(choice);
      setDoneeOther(other);
      setCommittedDoneeChoice(choice);
      setCommittedDoneeOther(other);
    }
    setLastRemoved(null);
  };

  const searchTin = (party: Party) => {
    const tin = tinInput[party];
    if (!/^\d{12}$/.test(tin)) {
      if (party === 'donee') setCandidateClaimRequested(false);
      setLookupError((current) => ({...current, [party]: t('Enter a valid 12-digit TIN.', 'বৈধ ১২ সংখ্যার টিআইএন লিখুন।')}));
      return;
    }
    const found = lookupSampleTaxpayer(tin);
    if (party === 'donee' && (!found || tin !== searched.donee?.tin)) {
      setCandidateClaimRequested(false);
    }
    setSearched((current) => ({...current, [party]: found ? {tin, name: bn ? found.nameBn : found.nameEn} : null}));
    setLookupError((current) => ({
      ...current,
      [party]: found ? '' : t('No available taxpayer record matches this TIN.', 'এই টিআইএনের জন্য কোনো উপলব্ধ করদাতার তথ্য পাওয়া যায়নি।'),
    }));
  };

  const addParty = (party: Party) => {
    const match = searched[party];
    if (!match || match.tin !== tinInput[party]) return;
    if (party === 'donee' && !doneeClassValid) {
      setLookupError((current) => ({
        ...current,
        donee: t('Select Tag / Relationship, and specify Others if selected.', 'ট্যাগ / সম্পর্ক নির্বাচন করুন এবং অন্যান্য বাছলে বিবরণ লিখুন।'),
      }));
      return;
    }
    const opposite = party === 'donor' ? 'donee' : 'donor';
    if (added[opposite]?.tin === match.tin) {
      setLookupError((current) => ({...current, [party]: t('Donor and donee must be different people.', 'দাতা ও গ্রহীতা পৃথক ব্যক্তি হতে হবে।')}));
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
        onResetDonorPayerDraft();
      }
      if (donorEffects.requireDoneeReconfirmation) {
        setCommittedDoneeChoice('');
        setCommittedDoneeOther('');
        setDoneeChoice('');
        setDoneeOther('');
        setCandidateClaimRequested(false);
        setSearched((current) => ({...current, donee: added.donee}));
        setTinInput((current) => ({...current, donee: added.donee?.tin ?? ''}));
      }
      setAdded((current) => ({...current, donor: match}));
      setEditing((states) => ({...states, donor: false, ...(donorEffects.requireDoneeReconfirmation ? {donee: true} : {})}));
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
      setAdded((current) => ({...current, donee: match}));
      setEditing((states) => ({...states, donee: false}));
    }
    setLastRemoved((current) => (current && current.party !== party && current.person.tin !== match.tin ? current : null));
    setLookupError((current) => ({...current, [party]: ''}));
  };

  return {
    tinInput,
    setTinInput,
    searched,
    added,
    setAdded,
    lookupError,
    setLookupError,
    editing,
    setEditing,
    lastRemoved,
    updateTin,
    beginEdit,
    cancelEdit,
    removeParty,
    undoRemoval,
    searchTin,
    addParty,
  };
}
