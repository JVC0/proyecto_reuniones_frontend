import { apiRequest, errorDetail } from '../shared/backend';

export type RecordingStatus = 'idle' | 'starting' | 'active' | 'ending' | 'complete' | 'failed';

export interface Recording {
  status: RecordingStatus;
  error?: string | null;
  audio_path?: string | null;
}

const POLL_MS = 2000;
const MAX_FAILED_POLLS = 5;

async function request(meetingId: number, action: 'iniciar' | 'detener' | 'estado') {
  const response = await apiRequest<Recording>(`/reuniones/${meetingId}/grabacion/${action}`, {
    method: action === 'estado' ? 'GET' : 'POST',
  });
  if (!response.ok || !response.data) {
    throw new Error(errorDetail(response.data, `Error en la grabación (${response.status}).`));
  }
  return response.data;
}

export const startRecording = (meetingId: number) => request(meetingId, 'iniciar');
export const stopRecording = (meetingId: number) => request(meetingId, 'detener');
export const fetchRecording = (meetingId: number) => request(meetingId, 'estado');

export async function waitForRecording(
  meetingId: number,
  expected: 'active' | 'complete',
): Promise<Recording> {
  const deadline = Date.now() + (expected === 'active' ? 60_000 : 10 * 60_000);
  let failures = 0;
  while (Date.now() < deadline) {
    let recording: Recording | null = null;
    try {
      recording = await fetchRecording(meetingId);
      failures = 0;
    } catch (err) {
      if (++failures >= MAX_FAILED_POLLS) throw err;
    }
    if (recording?.status === 'failed') {
      throw new Error(recording.error || 'La grabación ha fallado.');
    }
    if (recording?.status === expected) return recording;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error('El servidor está tardando demasiado con la grabación.');
}
