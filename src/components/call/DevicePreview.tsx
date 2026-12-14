import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon } from '../Icons';
import type { DeviceChoices } from './CallRoom';

interface DevicePreviewProps {
  value: DeviceChoices;
  onChange: (value: DeviceChoices) => void;
  initials: string;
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

export default function DevicePreview({ value, onChange, initials }: DevicePreviewProps) {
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
    <div className="flex flex-col gap-3">
      <div className="call-room relative flex aspect-16/10 items-center justify-center overflow-hidden rounded-2xl bg-(--call-tile) text-white">
        {video.stream ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="size-full -scale-x-100 object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="mb-8 flex size-28 items-center justify-center rounded-full bg-primary text-4xl font-semibold text-on-primary"
          >
            {initials}
          </span>
        )}
        <span className="absolute left-3 top-3 rounded-md bg-black/55 px-2.5 py-1 text-sm">
          Vista previa de tu cámara
        </span>
        <div className="absolute bottom-3 flex gap-2.5">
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

      <div className="flex flex-wrap gap-2.5">
        <DeviceSelect
          label="Micrófono"
          devices={devices.filter((d) => d.kind === 'audioinput')}
          value={value.micId}
          onChange={(micId) => onChange({ ...value, micId })}
        />
        <DeviceSelect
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
      className={`flex size-12 items-center justify-center rounded-full ${on ? 'bg-white/20' : 'bg-red-700'}`}
    >
      {children}
    </button>
  );
}

interface DeviceSelectProps {
  label: string;
  devices: MediaDeviceInfo[];
  value: string | undefined;
  onChange: (deviceId: string | undefined) => void;
}

function DeviceSelect({ label, devices, value, onChange }: DeviceSelectProps) {
  return (
    <label className="flex min-w-0 flex-1 basis-44 flex-col gap-1 text-sm text-primary">
      {label}
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="h-11 w-full rounded-lg border border-accent bg-surface px-2 text-sm text-dark"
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
    </label>
  );
}
