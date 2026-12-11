const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const validateEmail = (value?: string | null): string | null => {
  const v = (value ?? '').trim();
  if (!v) return 'Escribe tu correo';
  return EMAIL_RE.test(v) ? null : 'Ese correo no es válido';
};

export const validatePassword = (
  value?: string | null,
  emptyMsg = 'Escribe tu contraseña',
): string | null => {
  if (!value) return emptyMsg;
  if (value.length < 6) return 'Mínimo 6 caracteres';
  return null;
};
