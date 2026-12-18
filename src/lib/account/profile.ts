import { supabase } from '../shared/supabase';

export const AVATAR_BUCKET = 'avatars';
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_FILE = 'avatar';

async function removeOldAvatars(userId: string) {
  const bucket = supabase.storage.from(AVATAR_BUCKET);
  const { data, error } = await bucket.list(userId, { limit: 100 });
  if (error || !data) return;
  const old = data.filter((f) => f.name !== AVATAR_FILE).map((f) => `${userId}/${f.name}`);
  if (old.length > 0) await bucket.remove(old);
}

export interface Profile {
  id: string;
  email: string;
  username: string;
  avatar_url: string | null;
}

const COLUMNS = 'id, email, username, avatar_url';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Profile | null;
}

const USERNAME_RE = /^[A-Za-z0-9._]{3,30}$/;

export function validateUsername(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Escribe un nombre de usuario';
  if (!USERNAME_RE.test(v)) return 'De 3 a 30 caracteres: letras, números, "." o "_"';
  return null;
}

export function validateAvatar(file: File): string | null {
  if (!file.type.startsWith('image/')) return 'Elige un archivo de imagen.';
  if (file.size > MAX_AVATAR_BYTES) return 'La imagen debe pesar 2 MB o menos.';
  return null;
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<Profile, 'username' | 'avatar_url'>>,
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select(COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('Ese nombre de usuario ya existe.');
    throw new Error(error.message);
  }
  return data as Profile;
}

export async function uploadAvatar(userId: string, file: File): Promise<Profile> {
  const problem = validateAvatar(file);
  if (problem) throw new Error(problem);

  const path = `${userId}/${AVATAR_FILE}`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);

  await removeOldAvatars(userId);

  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return updateProfile(userId, { avatar_url: `${data.publicUrl}?v=${Date.now()}` });
}

const PENDING_KEY = 'pending-avatar';

interface PendingAvatar {
  email: string;
  name: string;
  type: string;
  dataUrl: string;
}

export async function savePendingAvatar(email: string, file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  try {
    const pending: PendingAvatar = { email: email.toLowerCase(), name: file.name, type: file.type, dataUrl };
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    return;
  }
}

export async function uploadPendingAvatar(userId: string, email: string): Promise<Profile | null> {
  let pending: PendingAvatar | null;
  try {
    pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
  } catch {
    return null;
  }
  if (!pending || pending.email !== email.toLowerCase()) return null;

  const blob = await (await fetch(pending.dataUrl)).blob();
  const profile = await uploadAvatar(userId, new File([blob], pending.name, { type: pending.type }));
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    return profile;
  }
  return profile;
}
