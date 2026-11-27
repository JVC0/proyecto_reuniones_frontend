import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { PlusIcon, RefreshIcon } from '../components/Icons';
import Spinner from '../components/Spinner';
import Modal from '../components/Modal';
import MeetingCard from '../components/MeetingCard';
import NewMeetingForm from '../components/NewMeetingForm';
import { fetchMeetings, type Meeting } from '../lib/meetings';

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

  const userId = session.user.id;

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

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-dark sm:text-[28px]">
              Mis reuniones
            </h1>
            <p className="mt-0.5 text-sm text-primary">
              {state.status === 'ready'
                ? `${state.meetings.length} ${state.meetings.length === 1 ? 'reunión' : 'reuniones'}`
                : 'Transcripciones y resúmenes'}
            </p>
          </div>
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
            className="flex h-11 items-center gap-1.5 rounded-[14px] bg-primary pl-3 pr-4 text-sm font-semibold text-on-primary shadow-sm transition active:scale-[0.98]"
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
                className="mt-4 h-11 rounded-[14px] bg-primary px-5 text-sm font-semibold text-on-primary"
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
                <MeetingCard key={m.id} meeting={m} />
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


    </div>
  );
}
