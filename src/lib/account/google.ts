import type { UserIdentity } from '@supabase/supabase-js';
import { redirectUrl, supabase } from '../shared/supabase';

export interface GoogleAccount {
  identity: UserIdentity;
  email: string | null;
  canDisconnect: boolean;
}

export async function getGoogleAccount(): Promise<GoogleAccount | null> {
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) throw new Error(error.message);
  const identities = data?.identities ?? [];
  const identity = identities.find((i) => i.provider === 'google');
  if (!identity) return null;

  const email = identity.identity_data?.email;
  return {
    identity,
    email: typeof email === 'string' && email ? email : null,
    canDisconnect: identities.length > 1,
  };
}

export async function connectGoogle() {
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo: redirectUrl },
  });
  if (error) {
    if (/manual linking/i.test(error.message)) {
      throw new Error('La conexión de cuentas de Google aún no está activada.');
    }
    throw new Error(error.message);
  }
}

export async function disconnectGoogle(account: GoogleAccount) {
  const { error } = await supabase.auth.unlinkIdentity(account.identity);
  if (error) throw new Error(error.message);
}

export function takeAuthErrorFromUrl(): string | null {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const message = search.get('error_description') ?? hash.get('error_description');
  if (!message) return null;
  window.history.replaceState(null, '', window.location.pathname);
  return message.replace(/\+/g, ' ');
}
