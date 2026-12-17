import { signOut as signOutDemo } from './demoAuth';
import { signOutLive } from './googleAuth';
import { liveUserId } from './liveUser';

/** Ends the current session, real or demo. The caller then resets to Welcome. */
export async function signOutCurrent(): Promise<void> {
  if (liveUserId()) await signOutLive();
  else signOutDemo();
}
