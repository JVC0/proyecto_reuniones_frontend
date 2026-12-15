import { type Room } from 'livekit-client';

/** Canal de datos por el que quien graba avisa al resto. */
export const RECORDING_TOPIC = 'grabacion-local';

/**
 * Avisa de que se empieza o se deja de grabar. Lanza si el aviso no puede salir,
 * para que en ese caso no se grabe.
 */
export async function sendRecordingNotice(room: Room, recording: boolean, to?: string[]) {
  if (room.localParticipant.permissions?.canPublishData === false) {
    throw new Error('No tienes permiso para avisar al resto de la sala.');
  }
  await room.localParticipant.publishData(
    new TextEncoder().encode(JSON.stringify({ grabando: recording })),
    { reliable: true, topic: RECORDING_TOPIC, destinationIdentities: to },
  );
}

export function readRecordingNotice(payload: Uint8Array): boolean | null {
  try {
    const value = JSON.parse(new TextDecoder().decode(payload)) as { grabando?: unknown };
    return typeof value.grabando === 'boolean' ? value.grabando : null;
  } catch {
    return null;
  }
}
