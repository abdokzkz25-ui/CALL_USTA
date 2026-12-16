// Run: npx tsx src/lib/authLinks.test.ts
import { parseRecoveryLink } from './authLinks';

const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} !== ${JSON.stringify(b)}`); };

eq(parseRecoveryLink('callusta://reset-password#access_token=a&refresh_token=b&type=recovery'), { access_token: 'a', refresh_token: 'b' });
eq(parseRecoveryLink('callusta://reset-password#error=access_denied&error_code=otp_expired'), null);
eq(parseRecoveryLink('callusta://reset-password#access_token=a&refresh_token=b&type=signup'), null);
eq(parseRecoveryLink('callusta://join-fleet?token=x'), null);
eq(parseRecoveryLink('callusta://join-fleet#access_token=a&refresh_token=b&type=recovery'), null);
console.log('authLinks ok');
