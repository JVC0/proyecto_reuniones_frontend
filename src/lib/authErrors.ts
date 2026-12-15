import type { AuthError } from '@supabase/supabase-js';

// Supabase escribe sus mensajes en inglés; se traducen por código, que es estable.
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Confirma tu cuenta desde el correo que te enviamos.',
  user_already_exists: 'Ya hay una cuenta con ese correo.',
  email_exists: 'Ya hay una cuenta con ese correo.',
  email_address_invalid: 'Ese correo no es válido.',
  weak_password: 'La contraseña es demasiado débil.',
  signup_disabled: 'Ahora mismo no se pueden crear cuentas.',
  user_banned: 'Esta cuenta está bloqueada.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.',
  over_email_send_rate_limit: 'Se han enviado demasiados correos. Espera unos minutos.',
};

export const authErrorMessage = (error: AuthError) =>
  MESSAGES[error.code ?? ''] ?? 'Algo ha fallado. Inténtalo de nuevo.';
