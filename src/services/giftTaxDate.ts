/** Gift dates are calendar days in Dhaka, not UTC timestamps or loose Date.parse values. */
export function validGiftDate(date: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return false;
  const parsed = new Date(date + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/** The existing Gift Tax simulation receipt's assessment-year projection.
 * Based on the selected gift calendar day, never today's date or payer identity.
 * This is a sample projection, not a verified NBR assessment.
 */
export function giftTaxAssessmentYear(date:string):string|null {
  if(!validGiftDate(date,'9999-12-31'))return null;
  const startYear=Number(date.slice(0,4))+(Number(date.slice(5,7))>=7?1:0);
  return startYear+'-'+String(startYear+1).slice(-2);
}
