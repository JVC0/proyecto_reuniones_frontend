import CallRows from '../components/calls/CallRows';
import InvitationRows from '../components/workspaces/InvitationRows';
import { useInvitations } from '../lib/workspaces/invitations';
import { useOpenCalls } from '../lib/calls/openCalls';

export default function NotificationsPage({ notify }: { notify: (text: string) => void }) {
  const {
    notifications: calls,
    notificationsTotal,
    loadMoreNotifications,
  } = useOpenCalls();
  const { invitations } = useInvitations();

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-[28px] font-bold tracking-tight text-dark sm:text-[34px]">Notificaciones</h1>
      <p className="mt-0.5 text-sm text-muted">Invitaciones a workspaces y llamadas a las que puedes unirte</p>
      {invitations.length > 0 && (
        <section className="mt-6" aria-label="Invitaciones a workspaces">
          <h2 className="mb-2.5 text-[17px] font-bold text-dark">Invitaciones</h2>
          <InvitationRows invitations={invitations} notify={notify} />
        </section>
      )}
      <div className="mt-6">
        {calls.length > 0 ? (
          <>
            <CallRows calls={calls} notify={notify} removable />
            {calls.length < notificationsTotal && (
              <button
                type="button"
                onClick={loadMoreNotifications}
                className="mx-auto mt-4 block h-10 rounded-lg px-4 text-sm font-semibold text-primary"
              >
                Cargar más
              </button>
            )}
          </>
        ) : invitations.length === 0 ? (
          <div className="rounded-xl bg-light p-8 text-center">
            <p className="font-semibold text-dark">No tienes notificaciones</p>
            <p className="mt-1 text-sm text-muted">
              Aquí aparecen las invitaciones a workspaces y las llamadas a las que te inviten.
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
