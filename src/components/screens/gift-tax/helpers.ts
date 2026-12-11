export type Party = 'donor' | 'donee';

export type Person = {
  tin: string;
  name: string;
};

export type PartyMap = Record<Party, Person | null>;

export const emptyParties = (): PartyMap => ({ donor: null, donee: null });

export const GIFT_INPUT_CLASS = 'gift-tax-field-control';
export const GIFT_SECONDARY_CLASS = 'gift-tax-action gift-tax-action--secondary';

// Presentation only: keep the complete selected identity for edits and the final preview.
export const selectedNameMask = (name: string): string =>
  name.replace(/\S+/gu, (word) => {
    const characters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word), (part) => part.segment);
    return characters.length > 1 && /^\p{L}/u.test(characters[0]) ? characters[0] + '*'.repeat(characters.length - 1) : '*'.repeat(characters.length);
  });

export const localToday = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
