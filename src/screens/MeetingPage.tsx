import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import {
  BackIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  LockIcon,
  ShareIcon,
  SparkleIcon,
} from '../components/Icons';
import Modal from '../components/Modal';
import ShareMeetingDialog from '../components/ShareMeetingDialog';
import Spinner from '../components/Spinner';
import EditableText from '../components/EditableText';
import TagEditor from '../components/TagEditor';
import MeetingDetail from '../components/MeetingDetail';
import MeetingChat from '../components/MeetingChat';
import SegmentedControl from '../components/SegmentedControl';
import PanelHeader from '../components/PanelHeader';
import { formatDate } from '../lib/format';
import { processMeeting } from '../lib/backend';
import {
  canEdit,
  fetchMeeting,
  meetingTitle,
  updateMeeting,
  type Meeting,
  type MeetingPatch,
} from '../lib/meetings';
import { ROLE_LABEL } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface MeetingPageProps {
  session: Session;
  notify: (text: string) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'missing' }
  | { status: 'ready'; meeting: Meeting };

type Tab = 'detalle' | 'chat';

export default function MeetingPage({ session, notify }: MeetingPageProps) {
  const { id } = useParams();
  const meetingId = Number(id);
  const userId = session.user.id;
  const preview = (useLocation().state as { meeting?: Meeting } | null)?.meeting;

  const validId = Number.isInteger(meetingId);
  const [loaded, setState] = useState<LoadState>(
    preview?.id === meetingId ? { status: 'ready', meeting: preview } : { status: 'loading' },
  );
  const state: LoadState = validId ? loaded : { status: 'missing' };
  const [tab, setTab] = useState<Tab>('detalle');
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const { byId } = useWorkspaces();

  useEffect(() => {
    if (!validId) return;
    let active = true;
    fetchMeeting(meetingId, userId).then(
      (meeting) =>
        active && setState(meeting ? { status: 'ready', meeting } : { status: 'missing' }),
      (err: Error) => active && setState({ status: 'error', message: err.message }),
    );
    return () => {
      active = false;
    };
  }, [validId, meetingId, userId]);

  const save = async (meeting: Meeting, patch: MeetingPatch) => {
    const updated = await updateMeeting(meeting, patch);
    setState({ status: 'ready', meeting: updated });
    notify('Cambios guardados');
  };

  const transcribe = async () => {
    await processMeeting(meetingId);
    const updated = await fetchMeeting(meetingId, userId);
    if (updated) setState({ status: 'ready', meeting: updated });
  };

  const meeting = state.status === 'ready' ? state.meeting : null;
  const hasTranscript = !!meeting?.texto_bruto?.trim();
  const activeTab: Tab = hasTranscript ? tab : 'detalle';
  const workspace = byId(meeting?.workspace_id);
  const chatOnPhone = activeTab === 'chat';

  return (
    <div className="flex flex-1 flex-col lg:min-h-0">
      {state.status === 'loading' && (
        <div className="flex flex-1 items-center justify-center">
          <Spinner className="text-primary" />
        </div>
      )}

      {(state.status === 'error' || state.status === 'missing') && (
        <div className="mx-auto mt-12 w-full max-w-md px-4">
          <div className="rounded-xl border border-accent/60 bg-surface p-8 text-center shadow-sm">
            <p className="font-semibold text-dark">
              {state.status === 'missing'
                ? 'Esta reunión no existe o no tienes acceso.'
                : 'No se pudo cargar la reunión.'}
            </p>
            {state.status === 'error' && (
              <p className="mt-1 text-sm text-red-700">{state.message}</p>
            )}
            <Link
              to="/"
              className="mt-5 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary transition hover:opacity-90"
            >
              Volver a reuniones
            </Link>
          </div>
        </div>
      )}

      {meeting && (
        <>
          <div className="mx-auto w-full max-w-7xl shrink-0 px-4 pb-2 pt-4 sm:px-6 lg:pt-6">
            <Link
              to="/"
              className="-ml-2 mb-1 inline-flex h-8 items-center gap-1 rounded-lg pl-1 pr-2.5 text-sm font-medium text-primary transition hover:bg-light hover:text-dark"
            >
              <BackIcon size={16} />
              Mis reuniones
            </Link>
            <div className="flex items-start gap-2">
              <h1 className="min-w-0 flex-1 text-2xl font-bold text-dark sm:text-3xl">
                {canEdit(meeting) ? (
                  <EditableText
                    value={meeting.titulo?.trim() ?? ''}
                    label="title"
                    validate={(v) => (v ? null : 'El título no puede estar vacío.')}
                    onSave={(titulo) => save(meeting, { titulo })}
                  >
                    {meetingTitle(meeting)}
                  </EditableText>
                ) : (
                  <span className="block truncate">{meetingTitle(meeting)}</span>
                )}
              </h1>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-sm font-semibold text-on-primary shadow-sm transition hover:opacity-90 active:scale-[0.98]"
              >
                <ShareIcon size={17} />
                <span className="hidden sm:inline">Compartir</span>
              </button>
            </div>
            <div
              className={`mt-2 flex-wrap items-center gap-2 text-sm text-primary ${
                chatOnPhone ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <ClockIcon size={16} />
                <time dateTime={meeting.created_at}>{formatDate(meeting.created_at)}</time>
              </span>
              <Badge>{ROLE_LABEL[meeting.role]}</Badge>
              {meeting.workspace_id ? (
                <button type="button" onClick={() => setShareOpen(true)} className="max-w-full">
                  <Badge>
                    <FolderIcon size={13} />
                    <span className="ml-1 truncate">{workspace?.name ?? 'Compartida'}</span>
                  </Badge>
                </button>
              ) : (
                <Badge>
                  <LockIcon size={13} />
                  <span className="ml-1">Privada</span>
                </Badge>
              )}
              {meeting.texto_bruto ? (
                <Badge tone="ok">Transcrita</Badge>
              ) : (
                <Badge tone="pending">Transcripción pendiente</Badge>
              )}
            </div>
            <div className={`mt-3 ${chatOnPhone ? 'hidden lg:block' : ''}`}>
              <TagEditor
                tags={meeting.tags}
                editable={canEdit(meeting)}
                onChange={async (tags) => {
                  const updated = await updateMeeting(meeting, { tags });
                  setState({ status: 'ready', meeting: updated });
                }}
              />
            </div>
          </div>

          <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 px-3 pb-3 pt-2 sm:px-6 sm:pb-6 lg:grid lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-5">
            <div className="shrink-0 lg:hidden">
              <SegmentedControl
                label="Sección"
                value={activeTab}
                onChange={setTab}
                options={[
                  { value: 'detalle', label: 'Detalle' },
                  {
                    value: 'chat',
                    label: 'Asistente',
                    disabled: !hasTranscript,
                    title: hasTranscript
                      ? undefined
                      : 'Disponible cuando la reunión esté transcrita',
                  },
                ]}
              />
            </div>

            <Panel
              hidden={activeTab !== 'detalle'}
              label="Detalle de la reunión"
              icon={<FileTextIcon size={18} />}
              title="Detalle"
              hideHeader={!!meeting.video_path}
              subtitle={meeting.video_path ? 'Vídeo, hablantes y transcripción' : 'Audio, hablantes y transcripción'}
            >
              <div className="flex-1 lg:min-h-0">
                <MeetingDetail
                  meeting={meeting}
                  onSave={(patch) => save(meeting, patch)}
                  onTranscribe={transcribe}
                />
              </div>
            </Panel>

            <section
              aria-label="Asistente"
              className={`${activeTab === 'chat' ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-accent/60 bg-surface lg:flex`}
            >
              {hasTranscript ? (
                <MeetingChat meetingId={meeting.id} />
              ) : (
                <>
                  <PanelHeader
                    icon={<SparkleIcon size={18} />}
                    title="Asistente de la reunión"
                    subtitle="Respuestas basadas en la transcripción"
                  />
                  <div className="m-auto flex max-w-xs flex-col items-center px-6 py-10 text-center">
                    <span className="flex size-12 items-center justify-center rounded-xl bg-light text-primary">
                      <LockIcon size={22} />
                    </span>
                    <p className="mt-4 font-semibold text-dark">Asistente no disponible</p>
                    <p className="mt-1 text-sm text-primary">
                      Podrás hacer preguntas cuando la reunión tenga una transcripción.
                    </p>
                  </div>
                </>
              )}
            </section>
          </main>
        </>
      )}

      {shareOpen && meeting && (
        <Modal title="Compartir reunión" onClose={closeShare}>
          <ShareMeetingDialog
            meeting={meeting}
            userId={userId}
            notify={notify}
            onWorkspaceChange={(workspace_id) =>
              setState({ status: 'ready', meeting: { ...meeting, workspace_id } })
            }
          />
        </Modal>
      )}
    </div>
  );
}

function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'ok' | 'pending';
}) {
  const styles = {
    neutral: 'border-accent bg-light text-dark',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    pending: 'border-accent bg-background text-primary italic',
  };
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-semibold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

interface PanelProps {
  hidden: boolean;
  label: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  /** A video needs the height the header would take. */
  hideHeader?: boolean;
  children: ReactNode;
}

function Panel({ hidden, label, icon, title, subtitle, hideHeader, children }: PanelProps) {
  return (
    <section
      aria-label={label}
      className={`${hidden ? 'hidden' : 'flex'} flex-1 flex-col rounded-xl lg:min-h-0 lg:overflow-hidden border border-accent/60 bg-surface lg:flex`}
    >
      <div className={hideHeader ? 'hidden' : 'hidden lg:block'}>
        <PanelHeader icon={icon} title={title} subtitle={subtitle} />
      </div>
      {children}
    </section>
  );
}
