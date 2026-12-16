import { sampleTinForUserNumber } from '../src/data/sampleTinSuggestions.ts';

// Only historical PR readbacks may exercise the previous User ID field.
// Production must expose the exact approved TIN field. Keep real login,
// password, OTP and owner-isolation assertions in the calling verifier.
export async function hostedLoginIdentifier(dialog, language = 'en') {
  const tin = dialog.getByLabel(language === 'bn' ? 'টিআইএন' : 'TIN', { exact: true });
  if (process.env.GITHUB_EVENT_NAME !== 'pull_request') return { field: tin, legacy: false };
  const old = dialog.getByLabel(language === 'bn' ? 'ইউজার আইডি' : 'User ID', { exact: true });
  await tin.or(old).waitFor({ state: 'visible', timeout: 30000 });
  return await tin.isVisible() ? { field: tin, legacy: false } : { field: old, legacy: true };
}

export async function fillHostedLoginIdentifier(dialog, userId) {
  const match = /^user([1-9]|[12][0-9]|30)$/.exec(userId);
  const tin = match ? sampleTinForUserNumber(Number(match[1])) : null;
  if (!tin) throw new Error('Unknown fictional TaxPay account');
  const { field, legacy } = await hostedLoginIdentifier(dialog);
  await field.fill(legacy ? userId : tin);
}
