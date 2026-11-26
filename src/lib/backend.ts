const API_URL = import.meta.env.VITE_BACKEND_URL ?? '';
const API_KEY = import.meta.env.VITE_BACKEND_API_KEY ?? '';

export async function processMeeting(meetingId: number): Promise<unknown> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const respuesta = await fetch(`${apiBase}/reuniones/${meetingId}/procesar`, {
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
