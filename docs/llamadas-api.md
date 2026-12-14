# Llamadas en vivo: lo que el frontend espera del backend

El frontend ya está hecho. Este es el contrato que tiene que cumplir el backend. El código que lo consume está en `src/lib/calls.ts`.

## Antes de empezar

1. La base de datos ya está: `20261211120000_video_calls.sql` y `20261211130000_call_accounts_and_start.sql`, en `supabase/migrations/`, ya se ejecutaron.
2. CORS: permite `Authorization`, `X-API-Key`, `Content-Type` y `ngrok-skip-browser-warning`, con `GET` y `POST`.
3. Variables de entorno, **solo en el backend**, también en su `.env.example` sin valores:

```dotenv
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
# Almacenamiento donde escribe Egress (compatible con S3)
EGRESS_S3_ENDPOINT=
EGRESS_S3_REGION=
EGRESS_S3_BUCKET=
EGRESS_S3_ACCESS_KEY=
EGRESS_S3_SECRET_KEY=
```

Paquete de Python: `livekit-api`.

## Seguridad

- La `X-API-Key` va dentro del JavaScript publicado, así que **no protege nada**. En las rutas `/llamadas/...` valida el token de Supabase (`Authorization: Bearer`) y saca de él el usuario.
- La clave de servicio salta la seguridad por filas. Comprueba tú los permisos: que el usuario pueda escribir en `workspace_id` al crear, y que sea dueño o editor de la reunión en las demás rutas.
- Las rutas `/invitados/...` son públicas. Limita las peticiones por IP y guarda solo el hash del `secreto`.

Errores: código HTTP adecuado y `{"detail": "texto en español"}`. El frontend muestra ese texto tal cual.

## Rutas del anfitrión (con sesión)

### `POST /llamadas`

```json
{
  "codigo": "k7fm-29qa-mx4h",
  "titulo": "Revisión con ACME",
  "workspace_id": null,
  "programada_para": null,
  "invitados": ["maria@acme.com"],
  "grabar": true,
  "grabar_video": false,
  "transcribir": true,
  "sala_espera": true
}
```

`grabar` es empezar a grabar solo; `grabar_video` es qué se guarda (`calls.record_video`). Con `false`, solo pistas de audio, también si se pulsa "Grabar" a mano. Con `true`, además el MP4 de la sala.

Crea la fila en `Docs` (`titulo`, `owner_id`, `workspace_id`), la sala en LiveKit y la fila en `calls`. El `codigo` lo genera el navegador para poder copiar el enlace antes de crear: valida el formato (`xxxx-xxxx-xxxx`, minúsculas y dígitos) y responde `409` si ya existe.

Respuesta: `{"meeting_id": 12, "codigo": "k7fm-29qa-mx4h"}`.

### `POST /llamadas/{meeting_id}/token`

`{}` → 

```json
{"url": "wss://….livekit.cloud", "token": "…", "titulo": "…", "codigo": "…", "anfitrion": true}
```

`anfitrion` activa en pantalla la sala de espera, el botón de grabar y "Terminar llamada". Si es `false`, solo aparece "Salir". Pasa la llamada a `en_vivo` cuando alguien entra.

### `GET /llamadas/{meeting_id}`

Se consulta cada 3 s mientras el anfitrión está dentro.

```json
{"en_espera": [{"id": "uuid", "nombre": "Pedro Ruiz", "externo": true}]}
```

### Resto

| Ruta | Cuerpo | Qué hace |
|---|---|---|
| `POST /llamadas/{id}/solicitudes/{solicitud_id}/admitir` | `{}` | Marca la solicitud como admitida |
| `POST /llamadas/{id}/grabacion` | `{"grabar": bool}` | Inicia o detiene el Egress |
| `POST /llamadas/{id}/terminar` | `{}` | Detiene el Egress y **borra la sala** (así salen todos) |

## Rutas del invitado (sin sesión)

El frontend añade `Authorization` si quien abre el enlace tiene sesión. En ese caso puedes tratarlo como del equipo (sin sala de espera y sin "Externo").

### `GET /invitados/{codigo}`

```json
{
  "titulo": "…",
  "anfitrion": "JV5MD",
  "dentro": ["JV5MD", "Ana"],
  "grabar": true,
  "grabar_video": false,
  "transcribir": true,
  "sala_espera": true,
  "estado": "en_vivo"
}
```

`404` si el código no existe.

### `POST /invitados/{codigo}/solicitudes`

`{"nombre": "María García", "acepta_grabacion": true}`. Rechaza la petición si `acepta_grabacion` no es `true`, y guarda `consent_at` con la hora del servidor.

```json
{"solicitud_id": "uuid", "secreto": "aleatorio", "estado": "esperando"}
```

Sin sala de espera, responde directamente `"estado": "admitido"` con `url` y `token`.

### `POST /invitados/{codigo}/solicitudes/{solicitud_id}/estado`

`{"secreto": "…"}` → `{"estado": "esperando" | "admitido" | "rechazado" | "terminada"}`. Con `admitido`, añade `url` y `token`. Se consulta cada 3 s.

El token del invitado solo da acceso a esa sala (`room_join`, `room`), sin permisos de administración, y solo se emite tras la admisión y el consentimiento.

## Notificaciones y llamadas en curso

No necesitan rutas nuevas: el frontend llama a la función `my_open_calls()` de la migración, cada 5 s. Para que salgan bien, mantén `calls.status` al día (`en_vivo` mientras la sala exista; salir no la termina) y guarda en `invitees` los correos en minúsculas.

## Código temporal y notificaciones

- El código vale mientras la llamada está `programada` o `en_vivo` y como mucho 12 horas (`calls.expires_at`). Al cambiar a otro estado, la base de datos lo borra sola.
- En las rutas `/invitados/...`, responde `404` si no existe y también si `expires_at` ya pasó.
- Cuando la sala de LiveKit se quede vacía y termine (webhook `room_finished`), cambia el estado: así el código se borra aunque nadie pulse "Terminar".
- Eliminar una notificación lo hace el frontend en `call_dismissals`; no necesita rutas.
- Solo se puede invitar por correo a quien tiene cuenta: el frontend lo comprueba con `find_accounts_by_email`. Valida lo mismo en `POST /llamadas` y responde `422` si algún correo no la tiene.
- `calls.started_at` se rellena solo al pasar a `en_vivo`. Pon ese valor en `iniciada_en` de la metadata de la sala.

## Lo que la sala lee de LiveKit

**Nombre del participante:** `with_name(...)`. La identidad debe ser única.

**Metadata del participante** (en el token, JSON):

```json
{"externo": true, "anfitrion": false, "empresa": "ACME"}
```

**Metadata de la sala** (JSON; actualízala al iniciar y detener la grabación):

```json
{"titulo": "…", "iniciada_en": "2026-12-11T14:58:00Z", "transcribir": true, "grabado_segundos": 90, "grabando_desde": "2026-12-11T15:00:00Z"}
```

**`grabando_desde` manda en la pantalla:** con valor, se muestra REC y el botón es "Pausar grabación"; en `null`, el botón es "Grabar". Ponlo en `null` siempre que no haya nada grabando (al pausar, al fallar un Egress o al terminar) y mantén `calls.recording` igual.

## Lo que la lista lee de `calls`

| Columna | En pantalla |
|---|---|
| `status = 'programada'` | "Programada" |
| `status = 'en_vivo'` | "En vivo", o "En vivo · Grabando" si `recording` |
| `status = 'procesando'` | "Transcribiendo…" |
| `Docs.texto_bruto` con texto | "Transcrita" |
| `participants`, `externals`, `duration_seconds` | "Llamada · 5 personas · 2 externos · 42 min" |

Al terminar bien (con o sin transcripción), pon `status = 'terminada'`: mientras haya una en `procesando`, la lista se actualiza cada 10 s. Si falla la transcripción, pon `status = 'error'`: la reunión vuelve a "Pendiente".

## Grabación, webhook y transcripción

- Verifica la firma del webhook con `WebhookReceiver` antes de hacer nada, y configúralo en el panel de LiveKit con una URL pública.
- **Plan gratuito:** 2 Egress simultáneos y 60 minutos al mes de cada tipo, como límite duro. En desarrollo, una pista de audio por persona con 2 personas. El vídeo de la sala completa necesita plan de pago.
- LiveKit no pausa una grabación: "Pausar" la detiene y "Grabar" inicia otra. Hay que unir los tramos.
- Supabase gratuito admite 50 MB por archivo y OpenAI 25 MB. No des a LiveKit las claves S3 de Supabase (abren todos los buckets): usa un bucket aparte y copia a `meeting-audios` solo el audio.
- Para que la reunión se pueda reproducir, deja en `Docs.audio_path` un único audio mezclado (y el MP4 en `video_path` si lo grabas).
- Para etiquetar hablantes, transcribe cada pista, ordena los segmentos sumando la hora de inicio de su Egress y escribe `texto_bruto` como `Nombre: texto`, una intervención por línea.
- Con `transcribir = false`, guarda los archivos y deja `status = 'terminada'`.
- `gpt-4o-transcribe-diarize` se apaga el 26 de febrero de 2027. Con una pista por persona ya no necesitas separar hablantes.
