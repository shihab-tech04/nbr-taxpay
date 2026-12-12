import {
  TRAVEL_TAX_ECONOMIC_CODE,
  TRAVEL_TAX_YEAR,
  assessTravelPassenger,
  dhakaTravelDate,
  isPlannedTravelDate,
  travelPassengerAge,
  validateTravelParty,
  type TravelMode,
  type TravelPassenger,
} from '../../../data/travelTax2026';
import { parseRecoverableTravelPayment, type PendingTravelPayment } from '../../../services/travelPendingPayment';
import type { ChallanReceipt } from '../../../types/tax';

export type PassengerIdentityIssue = {
  id: string;
  message: string;
  field?: 'passport' | 'name' | 'birth-date' | 'country' | 'medical';
};

export function maskPassport(passport: string): string {
  return passport.length <= 4 ? '••••' : '••••' + passport.slice(-4);
}

export function readPendingTravelPayment(key: string, sessionId: string): PendingTravelPayment | null {
  try {
    return parseRecoverableTravelPayment(sessionStorage.getItem(key), sessionId);
  } catch {
    return null; // Storage may be unavailable in a private browser session.
  }
}

export function translateTravel(language: 'en' | 'bn', en: string, bangla: string): string {
  return language === 'bn' ? bangla : en;
}

export function formatTravelAgeExplanation(language: 'en' | 'bn', age: number): string {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  if (age <= 5) {
    return tr(
      'Age ' + age + ' on travel date: no tax in this preview (5 or younger).',
      'ভ্রমণের তারিখে বয়স ' + age + ': এই প্রিভিউতে কর নেই (৫ বছর বা কম)।',
    );
  }
  if (age <= 12) {
    return tr(
      'Age ' + age + ' on travel date: half rate (6–12).',
      'ভ্রমণের তারিখে বয়স ' + age + ': অর্ধেক হার (৬–১২ বছর)।',
    );
  }
  return tr(
    'Age ' + age + ' on travel date: full rate (13+).',
    'ভ্রমণের তারিখে বয়স ' + age + ': পূর্ণ হার (১৩ বছর বা বেশি)।',
  );
}

export function validateTravelDetailsInput(
  language: 'en' | 'bn',
  selectedPort: string,
  destination: string,
  travelDate: string,
): string | null {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  if (!selectedPort) return tr('Select a departure port.', 'যাত্রা শুরুর বন্দর নির্বাচন করুন।');
  if (!destination.trim()) return tr('Select or enter a destination.', 'গন্তব্য নির্বাচন বা লিখুন।');
  if (!travelDate) return tr('Select your travel date.', 'ভ্রমণের তারিখ নির্বাচন করুন।');
  if (!isPlannedTravelDate(travelDate)) {
    return tr('Select today or a future travel date.', 'আজকের বা ভবিষ্যতের ভ্রমণের তারিখ নির্বাচন করুন।');
  }
  return null;
}

export function getPassengerIdentityIssue(
  language: 'en' | 'bn',
  passengers: TravelPassenger[],
  id: string,
): PassengerIdentityIssue | null {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  const index = passengers.findIndex(item => item.id === id);
  const item = passengers[index];
  if (!item || index < 0) {
    return { id, message: tr('Passenger details need correction.', 'যাত্রীর তথ্য সংশোধন প্রয়োজন।'), field: 'passport' };
  }
  const prefix = tr('Passenger ', 'যাত্রী ') + (index + 1) + ': ';
  if (item.passport.trim().length < 6) {
    return { id: item.id, message: prefix + tr('enter a valid passport number.', 'বৈধ পাসপোর্ট নম্বর দিন।'), field: 'passport' };
  }
  const passport = item.passport.trim().toUpperCase();
  const duplicateEarlierPassenger = passengers.slice(0, index).some(
    other => other.passport.trim().toUpperCase() === passport,
  );
  if (duplicateEarlierPassenger) {
    return {
      id: item.id,
      message: prefix + tr('this passport is already used by another passenger.', 'এই পাসপোর্ট অন্য যাত্রী ইতিমধ্যে ব্যবহার করেছেন।'),
      field: 'passport',
    };
  }
  if (item.nationality === 'BD' && item.identitySource !== 'PASSPORT_SAMPLE') {
    return {
      id: item.id,
      message: prefix + tr('check the selected sample passport first.', 'প্রথমে নির্বাচিত নমুনা পাসপোর্ট যাচাই করুন।'),
      field: 'passport',
    };
  }
  if (item.name.trim().length < 2) {
    return { id: item.id, message: prefix + tr('enter a passenger name.', 'যাত্রীর নাম লিখুন।'), field: 'name' };
  }
  if (item.nationality === 'FOREIGN') {
    if (!item.country.trim()) {
      return { id: item.id, message: prefix + tr('enter the country of nationality.', 'জাতীয়তার দেশ দিন।'), field: 'country' };
    }
    if (travelPassengerAge(item.birthDate, dhakaTravelDate()) === null) {
      return { id: item.id, message: prefix + tr('enter a valid date of birth.', 'বৈধ জন্মতারিখ দিন।'), field: 'birth-date' };
    }
  }
  if (item.medicalPortReferral) {
    return {
      id: item.id,
      message: prefix + tr('medical exemption requires assessment at the departure port.', 'চিকিৎসাজনিত অব্যাহতির জন্য বন্দরে সরাসরি যাচাই প্রয়োজন।'),
      field: 'medical',
    };
  }
  return null;
}

export function validateTravelPassengersProblem(
  language: 'en' | 'bn',
  passengers: TravelPassenger[],
  travelDate: string,
): string | null {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  const problem = validateTravelParty(passengers, travelDate);
  if (!problem) return null;
  if (problem.includes('same passport')) {
    return tr(problem, 'একটি পাসপোর্ট একাধিকবার যোগ করা যাবে না।');
  }
  if (problem.includes('Medical')) {
    return tr(problem, 'চিকিৎসাজনিত কর অব্যাহতির কাগজপত্র বন্দরে সরাসরি জমা দিতে হবে।');
  }
  if (problem.includes('verification')) {
    return tr(problem, 'বাংলাদেশি পাসপোর্ট যাচাই API এখনো সংযুক্ত নয়। কেবল নমুনা পরিচয় দিয়ে প্রবাহ পরীক্ষা করা যাবে।');
  }
  return tr(problem, 'প্রত্যেক যাত্রীর নাম ও বৈধ পাসপোর্ট তথ্য দিন।');
}

export function findInvalidPassengerIds(passengers: TravelPassenger[]): Set<string> {
  const seenPassports = new Set<string>();
  const invalidIds = new Set<string>();
  passengers.forEach(item => {
    const passport = item.passport.trim().toUpperCase();
    const repeated = !!passport && seenPassports.has(passport);
    if (passport) seenPassports.add(passport);
    if (
      repeated ||
      item.passport.trim().length < 6 ||
      item.name.trim().length < 2 ||
      (item.nationality === 'BD' && item.identitySource !== 'PASSPORT_SAMPLE') ||
      (item.nationality === 'FOREIGN' && (!item.country.trim() || !item.birthDate)) ||
      item.medicalPortReferral
    ) {
      invalidIds.add(item.id);
    }
  });
  return invalidIds;
}

export function scrollPassengerActionIntoView(
  passengerId: string,
  actionSelector: string,
  smooth = false,
): void {
  requestAnimationFrame(() => {
    const card = Array.from(document.querySelectorAll<HTMLElement>('[data-passenger-id]'))
      .find(element => element.getAttribute('data-passenger-id') === passengerId);
    if (!card) return;
    const transitions = card.getAnimations({ subtree: true })
      .filter(animation => animation.playState === 'running');
    void Promise.all(transitions.map(animation => animation.finished.catch(() => undefined))).then(() => {
      const action = card.querySelector<HTMLElement>(actionSelector);
      const main = action?.closest<HTMLElement>('.travel-flow__main');
      const body = action?.closest<HTMLElement>('.taxpay-modal__body');
      const canScroll = (element: HTMLElement | null | undefined) => Boolean(element &&
        ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) &&
        element.scrollHeight > element.clientHeight + 1);
      const scroller = canScroll(main) ? main : canScroll(body) ? body : null;
      if (!action || !scroller || !action.isConnected) return;
      const footer = action.closest('.taxpay-modal')?.querySelector('.taxpay-modal__footer');
      const visibleBottom = Math.min(
        scroller.getBoundingClientRect().bottom,
        footer?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY,
      );
      const requiredScroll = action.getBoundingClientRect().bottom - visibleBottom + 16;
      if (requiredScroll > 0) {
        if (smooth) scroller.scrollBy({ top: requiredScroll, behavior: 'smooth' });
        else scroller.scrollTop += requiredScroll;
      }
    });
  });
}

export function buildTravelPaymentReceipt(params: {
  paymentNonce: string;
  passengers: TravelPassenger[];
  phone: string;
  mode: TravelMode;
  selectedPort: string;
  destination: string;
  travelDate: string;
  unitRate: number;
  totalAmount: number;
  paymentMethod: ChallanReceipt['paymentMethod'] | null;
  pendingBank: boolean;
}): ChallanReceipt {
  const {
    paymentNonce,
    passengers,
    phone,
    mode,
    selectedPort,
    destination,
    travelDate,
    unitRate,
    totalAmount,
    paymentMethod,
    pendingBank,
  } = params;
  const now = new Date().toISOString();
  const reference = 'SIM-TOKEN-' + paymentNonce;
  return {
    id: 'rcpt-trv-' + paymentNonce,
    taxEventId: 'SIM-EVENT-' + paymentNonce,
    paymentTransactionId: reference,
    challanNo: 'SIM-' + paymentNonce,
    tokenNumber: reference,
    paymentCategory: 'TRAVEL_TAX',
    assessmentYear: TRAVEL_TAX_YEAR,
    payerName: passengers[0].name,
    payerTin: 'NON-TIN-PASSENGER',
    receiptMobile: phone,
    isRepresentativePayment: false,
    taxZone: '',
    taxCircle: '',
    isWithholding: false,
    travelDetails: {
      mode,
      departurePort: selectedPort,
      destination: destination.trim(),
      travelDate,
      economicCode: TRAVEL_TAX_ECONOMIC_CODE,
      passengers: passengers.map(item => {
        const assessment = assessTravelPassenger(item, unitRate, travelDate);
        return {
          name: item.name.trim(),
          passportMasked: maskPassport(item.passport),
          nationality: item.nationality,
          country: item.country,
          ageBand: assessment?.ageBand ?? 'ADULT',
          age: assessment?.age,
          amount: assessment?.amount ?? 0,
        };
      }),
    },
    items: passengers.map((item, idx) => {
      const assessment = assessTravelPassenger(item, unitRate, travelDate);
      const amount = assessment?.amount ?? 0;
      return {
        headId: 155 + idx,
        economicCode: TRAVEL_TAX_ECONOMIC_CODE,
        headNameEn: 'Travel tax — ' + item.name.trim(),
        taxAmount: amount,
        penaltyAmount: 0,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: amount,
        note: mode + ' | ' + selectedPort + ' | ' + destination + ' | ' + travelDate +
          ' | age ' + (assessment?.age ?? 'unavailable') + ' | Passport ' + maskPassport(item.passport),
      };
    }),
    totalAmount,
    paymentMethod: paymentMethod ?? 'SIMULATED',
    gatewayTransactionId: 'SIM-TXN-' + paymentNonce,
    treasuryStatus: pendingBank ? 'INITIATED' : 'GATEWAY_SUCCESS',
    taxCreditStatus: 'NOT_APPLICABLE',
    createdAt: now,
    completedAt: pendingBank ? undefined : now,
    isSimulatedDemo: true,
  };
}
