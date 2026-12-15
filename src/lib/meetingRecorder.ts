/**
 * Graba la reunión en este equipo: dibuja los vídeos en un canvas, mezcla las
 * voces con Web Audio y guarda el resultado en un archivo WebM.
 */
import {
  ConnectionState,
  RoomEvent,
  Track,
  type Participant,
  type RemoteParticipant,
  type Room,
  type VideoTrack,
} from 'livekit-client';
import { sendRecordingNotice } from './recordingNotice';

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 30;
const GAP = 8;
const COLUMN = 304;
const NOTICE_EVERY_MS = 5000;
const COLORS = ['#1f5fa8', '#b02a2a', '#276b2b', '#6a3fa0', '#b34700', '#00727a', '#a8326e', '#6d4c1f'];
const MIME_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

const mimeType = () =>
  typeof MediaRecorder === 'undefined'
    ? undefined
    : MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));

export const canRecordMeeting = () =>
  !!mimeType() &&
  typeof AudioContext !== 'undefined' &&
  typeof HTMLCanvasElement.prototype.captureStream === 'function';

export interface RecordingResult {
  fileName: string;
  /** 'saved' donde el usuario eligió; 'downloaded' en la carpeta de descargas. */
  how: 'saved' | 'downloaded';
  /** Problema que cortó la grabación o impidió guardarla entera. */
  error?: string;
}

// La API de acceso a archivos (Chrome y Edge) no está en los tipos del DOM.
type SavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/** null si hay que juntarlo en memoria y descargarlo; 'cancelled' si se cerró el diálogo. */
async function pickFile(name: string): Promise<FileSystemFileHandle | null | 'cancelled'> {
  const picker = (window as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (!picker) return null;
  try {
    return await picker({
      suggestedName: name,
      types: [{ description: 'Vídeo WebM', accept: { 'video/webm': ['.webm'] } }],
    });
  } catch (err) {
    // Dentro de un iframe, por ejemplo, el diálogo no está permitido.
    return err instanceof DOMException && err.name === 'AbortError' ? 'cancelled' : null;
  }
}

function fileNameFor(title: string) {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}`;
  const safe = title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Reunión';
  return `${safe} ${stamp}.webm`;
}

interface Tile {
  key: string;
  name: string;
  identity: string;
  speaking: boolean;
  screen: boolean;
  /** Sin pista se dibujan las iniciales. */
  track?: VideoTrack;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function videoOf(participant: Participant, source: Track.Source) {
  const publication = participant.getTrackPublication(source);
  return publication && !publication.isMuted ? publication.videoTrack : undefined;
}

/** Las pantallas compartidas van primero; después, una casilla por persona. */
function tilesOf(room: Room): Tile[] {
  const people: Participant[] = [room.localParticipant, ...room.remoteParticipants.values()];
  const screens: Tile[] = [];
  const cameras: Tile[] = [];
  for (const p of people) {
    const name = p.name || p.identity || 'Invitado';
    const screen = videoOf(p, Track.Source.ScreenShare);
    if (screen) {
      screens.push({
        key: `${p.identity}:screen`,
        name: `Pantalla de ${name}`,
        identity: p.identity,
        speaking: false,
        screen: true,
        track: screen,
      });
    }
    cameras.push({
      key: `${p.identity}:camera`,
      name,
      identity: p.identity,
      speaking: p.isSpeaking,
      screen: false,
      track: videoOf(p, Track.Source.Camera),
    });
  }
  return [...screens, ...cameras];
}

/** Cuadrícula de casillas 16:9 lo más grandes posible, centrada. */
function gridLayout(count: number): Box[] {
  let best = { w: 0, cols: 1 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const w = Math.min(
      (WIDTH - GAP * (cols + 1)) / cols,
      ((HEIGHT - GAP * (rows + 1)) / rows) * (16 / 9),
    );
    if (w > best.w) best = { w, cols };
  }
  const { w, cols } = best;
  const h = (w * 9) / 16;
  const rows = Math.ceil(count / cols);
  const top = (HEIGHT - rows * h - (rows - 1) * GAP) / 2;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const left = (WIDTH - inRow * w - (inRow - 1) * GAP) / 2;
    return { x: left + (i % cols) * (w + GAP), y: top + row * (h + GAP), w, h };
  });
}

/** La primera casilla grande a la izquierda y el resto en una columna. */
function screenLayout(count: number): Box[] {
  const main = { x: GAP, y: GAP, w: WIDTH - COLUMN - GAP * 3, h: HEIGHT - GAP * 2 };
  const side = count - 1;
  const h = Math.min((COLUMN * 9) / 16, (HEIGHT - GAP * (side + 1)) / side);
  const w = (h * 16) / 9;
  const x = WIDTH - GAP - COLUMN + (COLUMN - w) / 2;
  const top = (HEIGHT - side * h - (side - 1) * GAP) / 2;
  return [main, ...Array.from({ length: side }, (_, i) => ({ x, y: top + i * (h + GAP), w, h }))];
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || '?';

const colorOf = (identity: string) =>
  COLORS[Array.from(identity).reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length];

function drawTile(ctx: CanvasRenderingContext2D, tile: Tile, box: Box, video?: HTMLVideoElement) {
  const { x, y, w, h } = box;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.clip();
  ctx.fillStyle = '#1d2420';
  ctx.fillRect(x, y, w, h);

  if (tile.track && video && video.videoWidth > 0) {
    // La pantalla se ve entera; la cámara llena la casilla recortando los bordes.
    const fit = tile.screen ? Math.min : Math.max;
    const scale = fit(w / video.videoWidth, h / video.videoHeight);
    const dw = video.videoWidth * scale;
    const dh = video.videoHeight * scale;
    ctx.drawImage(video, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    const radius = Math.min(h * 0.24, 70);
    ctx.fillStyle = colorOf(tile.identity);
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${Math.round(radius * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials(tile.name), x + w / 2, y + h / 2);
  }

  const size = Math.max(11, Math.min(18, Math.round(h * 0.09)));
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let label = tile.name;
  while (label.length > 1 && ctx.measureText(label).width > w - 32) {
    label = `${label.slice(0, -2)}…`;
  }
  const height = size + 10;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(x + 8, y + h - height - 8, ctx.measureText(label).width + 16, height);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x + 16, y + h - height / 2 - 8);
  ctx.restore();

  if (tile.speaking) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 8);
    ctx.stroke();
  }
}

export class MeetingRecorder {
  private readonly room: Room;
  private readonly title: string;
  private readonly onFinish: (result: RecordingResult) => void;

  private recorder: MediaRecorder | null = null;
  private audio: AudioContext | null = null;
  private mix: MediaStreamAudioDestinationNode | null = null;
  private canvasStream: MediaStream | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private clock: Worker | null = null;
  private container: HTMLDivElement | null = null;
  private videos = new Map<string, { element: HTMLVideoElement; track: VideoTrack }>();
  private sources = new Map<
    string,
    { node: MediaStreamAudioSourceNode; element?: HTMLAudioElement }
  >();

  private writable: FileSystemWritableFileStream | null = null;
  private writes: Promise<void> = Promise.resolve();
  private chunks: Blob[] = [];
  private fileName = '';
  private error: string | undefined;
  private lastNotice = 0;
  private stopRequested = false;
  private stopping: Promise<void> | null = null;

  /** `onFinish` llega una vez, cuando el archivo de una grabación ya está cerrado. */
  constructor(room: Room, title: string, onFinish: (result: RecordingResult) => void) {
    this.room = room;
    this.title = title;
    this.onFinish = onFinish;
  }

  /**
   * Hay que llamarlo desde un clic. Devuelve false si se canceló antes de empezar.
   * El aviso al resto sale antes de grabar el primer fotograma.
   */
  async start(): Promise<boolean> {
    const type = mimeType();
    if (!type || !canRecordMeeting()) throw new Error('Este navegador no puede grabar la reunión.');
    this.room.on(RoomEvent.Disconnected, this.handleDisconnected);
    try {
      // Se crea dentro del clic para que el navegador lo deje sonar.
      this.audio = new AudioContext();
      this.fileName = fileNameFor(this.title);
      const file = await pickFile(this.fileName);
      if (file === 'cancelled' || this.stopRequested) {
        this.release();
        return false;
      }
      if (file) this.fileName = file.name;
      if (this.room.state !== ConnectionState.Connected) {
        throw new Error('No hay conexión con la sala.');
      }

      // Antes del primer aviso, para no dejar sin él a quien entre mientras tanto.
      this.room.on(RoomEvent.ParticipantActive, this.handleParticipant);
      try {
        await sendRecordingNotice(this.room, true);
      } catch (err) {
        const reason = err instanceof Error ? ` (${err.message})` : '';
        throw new Error(`No se pudo avisar a los participantes, así que no se graba${reason}.`, {
          cause: err,
        });
      }
      this.lastNotice = performance.now();
      this.writable = file ? await file.createWritable() : null;
      await this.audio.resume();
      // Pudo salir de la sala mientras se esperaba.
      if (this.stopRequested) {
        await this.discard();
        return false;
      }
      this.capture(type);
      return true;
    } catch (err) {
      await this.discard();
      throw err;
    }
  }

  /** Cierra la grabación y guarda el archivo. Se puede llamar más de una vez. */
  stop(): Promise<void> {
    this.stopRequested = true;
    // Todavía arrancando: start() ve la marca y lo deja todo como estaba.
    if (!this.recorder) return Promise.resolve();
    this.stopping ??= this.finish(this.recorder);
    return this.stopping;
  }

  private capture(type: string) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('No se pudo preparar el vídeo de la grabación.');

    // Con display:none o fuera de la pantalla, adaptiveStream pausaría los vídeos.
    this.container = document.createElement('div');
    this.container.setAttribute('aria-hidden', 'true');
    this.container.dataset.meetingRecorder = '';
    this.container.style.cssText =
      'position:fixed;inset:0;overflow:hidden;opacity:0;pointer-events:none;z-index:-1';
    document.body.append(this.container);

    this.mix = this.audio!.createMediaStreamDestination();
    this.draw();
    this.canvasStream = canvas.captureStream(FPS);
    const stream = new MediaStream([
      ...this.canvasStream.getVideoTracks(),
      ...this.mix.stream.getAudioTracks(),
    ]);
    const recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: 3_000_000,
      audioBitsPerSecond: 128_000,
    });
    recorder.ondataavailable = (e) => this.save(e.data);
    recorder.onerror = () => this.fail('El navegador interrumpió la grabación.');
    recorder.start(1000);
    this.recorder = recorder;

    // requestAnimationFrame y los temporizadores de la página se frenan con la
    // ventana minimizada; el de un worker, no.
    const url = URL.createObjectURL(
      new Blob([`setInterval(() => postMessage(0), ${1000 / FPS})`], { type: 'text/javascript' }),
    );
    this.clock = new Worker(url);
    URL.revokeObjectURL(url);
    this.clock.onmessage = () => this.tick();
    window.addEventListener('beforeunload', this.warnUnload);
  }

  private tick() {
    try {
      this.draw();
    } catch (err) {
      this.fail(err instanceof Error ? err.message : 'No se pudo dibujar la reunión.');
      return;
    }
    // Se repite por si a alguien no le llegó el primero.
    if (
      performance.now() - this.lastNotice >= NOTICE_EVERY_MS &&
      this.room.state === ConnectionState.Connected
    ) {
      this.lastNotice = performance.now();
      this.notice();
    }
  }

  private notice(to?: string[]) {
    sendRecordingNotice(this.room, true, to).catch(() => {
      // Un corte pasajero no cuenta: al reconectar se vuelve a avisar.
      if (this.room.state === ConnectionState.Connected) {
        this.fail('No se pudo seguir avisando a los participantes.');
      }
    });
  }

  private draw() {
    const ctx = this.context!;
    this.syncAudio();
    const tiles = tilesOf(this.room);
    const boxes = tiles[0]?.screen ? screenLayout(tiles.length) : gridLayout(tiles.length);
    ctx.fillStyle = '#0c0f0d';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const used = new Set<string>();
    tiles.forEach((tile, i) => {
      let video: HTMLVideoElement | undefined;
      if (tile.track) {
        used.add(tile.key);
        video = this.videoFor(tile.key, tile.track, boxes[i]);
      }
      drawTile(ctx, tile, boxes[i], video);
    });
    for (const key of this.videos.keys()) {
      if (!used.has(key)) this.dropVideo(key);
    }
  }

  private videoFor(key: string, track: VideoTrack, box: Box) {
    let entry = this.videos.get(key);
    if (entry && entry.track !== track) {
      this.dropVideo(key);
      entry = undefined;
    }
    if (!entry) {
      const element = document.createElement('video');
      element.muted = true;
      element.playsInline = true;
      element.style.cssText = 'position:absolute;top:0;left:0';
      this.container!.append(element);
      entry = { element, track };
      this.videos.set(key, entry);
      this.resize(element, box);
      track.attach(element);
    }
    this.resize(entry.element, box);
    return entry.element;
  }

  // adaptiveStream pide la calidad según el tamaño del elemento.
  private resize(element: HTMLVideoElement, box: Box) {
    const width = `${Math.round(box.w)}px`;
    const height = `${Math.round(box.h)}px`;
    if (element.style.width !== width) element.style.width = width;
    if (element.style.height !== height) element.style.height = height;
  }

  private dropVideo(key: string) {
    const entry = this.videos.get(key);
    if (!entry) return;
    // Solo nuestro elemento: los de la pantalla siguen conectados.
    entry.track.detach(entry.element);
    entry.element.remove();
    this.videos.delete(key);
  }

  /** Mantiene en la mezcla las pistas que hay ahora mismo en la sala. */
  private syncAudio() {
    const wanted = new Map<string, { track: MediaStreamTrack; remote: boolean }>();
    const add = (p: Participant, source: Track.Source, remote: boolean) => {
      const track = p.getTrackPublication(source)?.audioTrack?.mediaStreamTrack;
      if (track && track.readyState === 'live') wanted.set(track.id, { track, remote });
    };
    // El audio de mi pantalla compartida no entra: ya suena por los altavoces y
    // las voces saldrían dos veces.
    add(this.room.localParticipant, Track.Source.Microphone, false);
    for (const p of this.room.remoteParticipants.values()) {
      add(p, Track.Source.Microphone, true);
      add(p, Track.Source.ScreenShareAudio, true);
    }

    for (const id of this.sources.keys()) {
      if (!wanted.has(id)) this.dropSource(id);
    }
    for (const [id, { track, remote }] of wanted) {
      if (this.sources.has(id)) continue;
      const stream = new MediaStream([track]);
      let element: HTMLAudioElement | undefined;
      if (remote) {
        // En Chromium, sin un elemento que consuma la pista, Web Audio recibe silencio.
        element = document.createElement('audio');
        element.muted = true;
        element.srcObject = stream;
        element.play().catch(() => {});
        this.container!.append(element);
      }
      const node = this.audio!.createMediaStreamSource(stream);
      node.connect(this.mix!);
      this.sources.set(id, { node, element });
    }
  }

  private dropSource(id: string) {
    const source = this.sources.get(id);
    if (!source) return;
    source.node.disconnect();
    if (source.element) {
      source.element.srcObject = null;
      source.element.remove();
    }
    this.sources.delete(id);
  }

  private save(data: Blob) {
    if (data.size === 0) return;
    const writable = this.writable;
    if (!writable) {
      this.chunks.push(data);
      return;
    }
    this.writes = this.writes
      .then(() => writable.write(data))
      .catch(() => this.fail('No se pudo escribir el archivo. ¿Queda espacio en el disco?'));
  }

  private fail(message: string) {
    this.error ??= message;
    void this.stop();
  }

  private async finish(recorder: MediaRecorder) {
    // El último trozo llega antes que el evento "stop".
    if (recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true });
        recorder.stop();
      });
    }
    this.release();
    if (this.room.state === ConnectionState.Connected) {
      sendRecordingNotice(this.room, false).catch(() => {});
    }

    const how = this.writable ? 'saved' : 'downloaded';
    try {
      await this.writes;
      if (this.writable) await this.writable.close();
      else this.download(new Blob(this.chunks, { type: 'video/webm' }));
    } catch {
      this.error ??= 'No se pudo guardar el archivo.';
    }
    this.chunks = [];
    window.removeEventListener('beforeunload', this.warnUnload);
    this.onFinish({ fileName: this.fileName, how, error: this.error });
  }

  private download(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = this.fileName;
    link.click();
    // Se deja tiempo al navegador para empezar la descarga.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /** No se llegó a grabar: se borra el aviso y no se deja nada abierto. */
  private async discard() {
    this.release();
    await this.writable?.abort().catch(() => {});
    this.writable = null;
    if (this.room.state === ConnectionState.Connected) {
      await sendRecordingNotice(this.room, false).catch(() => {});
    }
  }

  private release() {
    this.room.off(RoomEvent.Disconnected, this.handleDisconnected);
    this.room.off(RoomEvent.ParticipantActive, this.handleParticipant);
    this.clock?.terminate();
    this.clock = null;
    for (const key of this.videos.keys()) this.dropVideo(key);
    for (const id of this.sources.keys()) this.dropSource(id);
    this.container?.remove();
    this.container = null;
    this.canvasStream?.getTracks().forEach((track) => track.stop());
    this.mix?.stream.getTracks().forEach((track) => track.stop());
    void this.audio?.close().catch(() => {});
    this.audio = null;
  }

  private handleDisconnected = () => void this.stop();

  private handleParticipant = (participant: Participant) => {
    this.notice([(participant as RemoteParticipant).identity]);
  };

  private warnUnload = (e: BeforeUnloadEvent) => e.preventDefault();
}
