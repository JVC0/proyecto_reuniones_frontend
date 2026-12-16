import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, type IconComponent } from '../Icons';
import type { DeviceChoices } from './CallRoom';

interface DevicePreviewProps {
  value: DeviceChoices;
  onChange: (value: DeviceChoices) => void;
  initials: string;
  /** Se muestra sobre la imagen, como en la sala. */
  name?: string;
}

/** Pide un dispositivo mientras esté encendido y lo suelta al apagarlo o salir. */
function useDevice(kind: 'audio' | 'video', enabled: boolean, deviceId: string | undefined) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let opened: MediaStream | null = null;
    // Sin HTTPS no existe mediaDevices.
    const request = navigator.mediaDevices
      ? navigator.mediaDevices.getUserMedia({
          [kind]: deviceId ? { deviceId: { exact: deviceId } } : true,
        })
      : Promise.reject(new Error('Sin acceso a los dispositivos'));
    request.then(
      (next) => {
        if (!active) return next.getTracks().forEach((t) => t.stop());
        opened = next;
        setStream(next);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
      opened?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [kind, enabled, deviceId]);

  return { stream, failed: enabled && failed };
}

export default function DevicePreview({ value, onChange, initials, name }: DevicePreviewProps) {
  const video = useDevice('video', value.camera, value.cameraId);
  const audio = useDevice('audio', value.mic, value.micId);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Los nombres de los dispositivos solo llegan cuando ya hay permiso.
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void navigator.mediaDevices?.enumerateDevices().then((list) => active && setDevices(list));
    refresh();
    navigator.mediaDevices?.addEventListener('devicechange', refresh);
    return () => {
      active = false;
      navigator.mediaDevices?.removeEventListener('devicechange', refresh);
    };
  }, [video.stream, audio.stream]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = video.stream;
  }, [video.stream]);

  return (
    <div className="flex flex-col gap-4">
      <div className="call-room relative flex aspect-16/10 items-center justify-center overflow-hidden rounded-3xl bg-(--call-tile) text-white shadow-xl shadow-black/15 ring-1 ring-black/10">
        {video.stream ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="size-full -scale-x-100 object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-3 pb-10">
            <span
              aria-hidden
              className="flex size-28 items-center justify-center rounded-full bg-primary text-4xl font-semibold text-on-primary ring-8 ring-white/10"
            >
              {initials}
            </span>
            <span className="text-sm text-white/70">
              {value.camera ? 'Abriendo la cámara…' : 'Cámara apagada'}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-black/60 to-transparent" />
        {name && (
          <span className="absolute left-4 top-4 rounded-full bg-black/45 px-3 py-1 text-sm font-medium backdrop-blur">
            {name}
          </span>
        )}
        <div className="absolute bottom-4 flex gap-3">
          <Toggle
            label={value.mic ? 'Silenciar micrófono' : 'Activar micrófono'}
            on={value.mic}
            onClick={() => onChange({ ...value, mic: !value.mic })}
          >
            {value.mic ? <MicIcon size={20} /> : <MicOffIcon size={20} />}
          </Toggle>
          <Toggle
            label={value.camera ? 'Apagar cámara' : 'Encender cámara'}
            on={value.camera}
            onClick={() => onChange({ ...value, camera: !value.camera })}
          >
            {value.camera ? <VideoIcon size={20} /> : <VideoOffIcon size={20} />}
          </Toggle>
        </div>
      </div>

      {(video.failed || audio.failed) && (
        <p role="alert" className="text-sm text-red-700">
          No se pudo abrir la cámara o el micrófono. Revisa los permisos del navegador.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <DeviceSelect
          icon={MicIcon}
          label="Micrófono"
          devices={devices.filter((d) => d.kind === 'audioinput')}
          value={value.micId}
          onChange={(micId) => onChange({ ...value, micId })}
        />
        <DeviceSelect
          icon={VideoIcon}
          label="Cámara"
          devices={devices.filter((d) => d.kind === 'videoinput')}
          value={value.cameraId}
          onChange={(cameraId) => onChange({ ...value, cameraId })}
        />
      </div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}

function Toggle({ label, on, onClick, children }: ToggleProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex size-12 items-center justify-center rounded-full backdrop-blur transition active:scale-95 ${on ? 'bg-white/20 hover:bg-white/30' : 'bg-red-700 hover:bg-red-600'}`}
    >
      {children}
    </button>
  );
}

interface DeviceSelectProps {
  icon: IconComponent;
  label: string;
  devices: MediaDeviceInfo[];
  value: string | undefined;
  onChange: (deviceId: string | undefined) => void;
}

function DeviceSelect({ icon: Icon, label, devices, value, onChange }: DeviceSelectProps) {
  return (
    <label className="flex min-w-0 flex-1 basis-44 flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
      {label}
      <span className="relative block">
        <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || undefined)}
          className="h-11 w-full truncate rounded-xl border border-accent bg-surface pl-9 pr-2 text-sm font-normal normal-case tracking-normal text-dark outline-hidden focus:border-primary focus:ring-1 focus:ring-primary"
        >
          <option value="">Predeterminado</option>
          {devices
            .filter((d) => d.deviceId)
            .map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `${label} ${i + 1}`}
              </option>
            ))}
        </select>
      </span>
    </label>
  );
}
