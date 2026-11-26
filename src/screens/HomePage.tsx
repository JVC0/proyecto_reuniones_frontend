import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogoutIcon, PlusIcon, RefreshIcon } from '../components/Icons';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';
import MeetingCard from '../components/MeetingCard';
import MeetingDetail from '../components/MeetingDetail';
import NewMeetingForm from '../components/NewMeetingForm';
import { supabase } from '../lib/supabase';
import EditableText from '../components/EditableText';
import Avatar from '../components/Avatar';
import EditProfileForm from '../components/EditProfileForm';
import { fetchProfile, uploadPendingAvatar, type Profile } from '../lib/profile';
import {
  canEdit,
  fetchMeetings,
  meetingTitle,
  updateMeeting,
  type Meeting,
  type MeetingPatch,
} from '../lib/meetings';

interface HomePageProps {
  session: Session;
  notify: (text: string) => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; meetings: Meeting[] };

export default function HomePage({ session, notify }: HomePageProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<Meeting | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const { id: userId, email: userEmail } = session.user;
  useEffect(() => {
    let active = true;
    fetchProfile(userId)
      .then((p) => {
        if (active) setProfile(p);
        return userEmail ? uploadPendingAvatar(userId, userEmail) : null;
      })
      .then((p) => {
        if (active && p) setProfile(p);
      })
      .catch((err: Error) => console.error('Could not load the profile', err));
    return () => {
      active = false;
    };
  }, [userId, userEmail]);

  useEffect(() => {
    let active = true;
    fetchMeetings(userId).then(
      (meetings) => {
        if (!active) return;
        setState({ status: 'ready', meetings });
        setRefreshing(false);
      },
      (err: Error) => {
        if (!active) return;
        setState({ status: 'error', message: err.message });
        setRefreshing(false);
      },
    );
    return () => {
      active = false;
    };
  }, [reloadKey, userId]);

  const reload = () => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  };

  const closeForm = useCallback(() => setFormOpen(false), []);
  const closeDetail = useCallback(() => setSelected(null), []);
  const closeProfile = useCallback(() => setProfileOpen(false), []);

  const saveMeeting = async (meeting: Meeting, patch: MeetingPatch) => {
    const id = meeting.id;
    const updated = await updateMeeting(meeting, patch);
    setState((s) =>
      s.status === 'ready'
        ? { ...s, meetings: s.meetings.map((m) => (m.id === id ? updated : m)) }
        : s,
    );
    setSelected((cur) => (cur?.id === id ? updated : cur));
    notify('Changes saved');
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header
        className="flex h-14 items-center bg-primary px-4 text-white shadow-sm"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          height: 'calc(3.5rem + env(safe-area-inset-top))',
        }}
      >
        <h1 className="flex-1 text-[20px] font-medium">Meetings</h1>
        <button
          type="button"
          aria-label="Log out"
          onClick={() => supabase.auth.signOut()}
          className="flex h-12 w-12 items-center justify-center rounded-full active:bg-white/20"
        >
          <LogoutIcon size={24} />
        </button>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            disabled={!profile}
            aria-label="Edit profile"
            className="-ml-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-left active:bg-accent/40 hover:bg-accent/20"
          >
            <Avatar url={profile?.avatar_url} name={profile?.username} size={36} />
            <span className="min-w-0 truncate text-sm font-semibold text-dark">
              {profile?.username ?? '…'}
            </span>
          </button>
          <button
            type="button"
            aria-label="Refresh meetings"
            onClick={reload}
            disabled={refreshing}
            className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-accent/40 disabled:opacity-60"
          >
            <RefreshIcon size={22} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary pl-3 pr-4 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
          >
            <PlusIcon size={20} />
            New meeting
          </button>
        </div>

        <section className="mt-6" aria-label="Meetings">
          {state.status === 'loading' && (
            <div className="flex justify-center py-16">
              <Spinner className="text-primary" />
            </div>
          )}

          {state.status === 'error' && (
            <div className="rounded-3xl bg-light p-6 text-center">
              <p className="text-dark">Could not load the meetings.</p>
              <p className="mt-1 text-sm text-red-700">{state.message}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-4 h-11 rounded-[14px] bg-primary px-5 text-sm font-semibold text-white"
              >
                Try again
              </button>
            </div>
          )}

          {state.status === 'ready' && state.meetings.length === 0 && (
            <div className="rounded-3xl bg-light p-8 text-center">
              <p className="font-semibold text-dark">No transcriptions</p>
              <p className="mt-1 text-sm text-primary">
                Tap “New meeting” to upload or record your first one.
              </p>
            </div>
          )}

          {state.status === 'ready' && state.meetings.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {state.meetings.map((m) => (
                <MeetingCard key={m.id} meeting={m} onOpen={setSelected} />
              ))}
            </div>
          )}
        </section>
      </main>

      {formOpen && (
        <Modal title="New meeting" onClose={closeForm}>
          <NewMeetingForm
            userId={userId}
            notify={notify}
            onSubmitted={() => {
              setFormOpen(false);
              reload();
            }}
          />
        </Modal>
      )}

      {profileOpen && profile && (
        <Modal title="Edit profile" onClose={closeProfile}>
          <EditProfileForm
            profile={profile}
            notify={notify}
            onSaved={(p) => {
              setProfile(p);
              setProfileOpen(false);
            }}
          />
        </Modal>
      )}

      {selected && (
        <Modal
          size="lg"
          title={
            canEdit(selected) ? (
              <EditableText
                value={selected.titulo?.trim() ?? ''}
                label="title"
                validate={(v) => (v ? null : 'The title cannot be empty.')}
                onSave={(titulo) => saveMeeting(selected, { titulo })}
              >
                {meetingTitle(selected)}
              </EditableText>
            ) : (
              meetingTitle(selected)
            )
          }
          onClose={closeDetail}
        >
          <MeetingDetail meeting={selected} onSave={(patch) => saveMeeting(selected, patch)} />
        </Modal>
      )}
    </div>
  );
}
