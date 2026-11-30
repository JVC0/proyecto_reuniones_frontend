const API_URL = import.meta.env.VITE_BACKEND_URL ?? '';
const API_KEY = import.meta.env.VITE_BACKEND_API_KEY ?? '';

export interface ProcessOptions {
  /** Exact number of speakers (1 or more). Omit to let the transcription detect it. */
  numHablantes?: number | null;
}

export async function processMeeting(
  meetingId: number,
  { numHablantes }: ProcessOptions = {},
): Promise<unknown> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (numHablantes && numHablantes >= 1) params.set('num_hablantes', String(numHablantes));
  const query = params.size ? `?${params}` : '';
  const respuesta = await fetch(`${apiBase}/reuniones/${meetingId}/procesar${query}`, {
    method: 'POST',
    headers: {
      'X-API-Key': API_KEY,
      'ngrok-skip-browser-warning': '1',
    },
  });

  if (!respuesta.ok) {
    throw new Error(`Error al procesar: ${await respuesta.text()}`);
  }

  const data = await respuesta.json().catch(() => null);
  console.log('Procesamiento terminado:', data);
  return data;
}

export interface MeetingAnswer {
  id: number;
  pregunta: string;
  respuesta: string;
}

export async function askMeeting(meetingId: number, pregunta: string): Promise<MeetingAnswer> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const respuesta = await fetch(`${apiBase}/reuniones/${meetingId}/preguntar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
      'ngrok-skip-browser-warning': '1',
    },
    body: JSON.stringify({ pregunta }),
  });

  const data = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detail = data?.detail;
    throw new Error(
      typeof detail === 'string' ? detail : 'No se pudo consultar la reunión',
    );
  }
  return data as MeetingAnswer;
}
