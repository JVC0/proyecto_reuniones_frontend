import CallRows from '../components/CallRows';
import { isNotification, useOpenCalls } from '../lib/openCalls';

export default function NotificationsPage({ notify }: { notify: (text: string) => void }) {
  const calls = useOpenCalls().calls.filter(isNotification);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-[28px] font-bold tracking-tight text-dark sm:text-[34px]">Notificaciones</h1>
      <p className="mt-0.5 text-sm text-muted">Llamadas a las que puedes unirte</p>
      <div className="mt-6">
        {calls.length > 0 ? (
          <CallRows calls={calls} notify={notify} removable />
        ) : (
          <div className="rounded-xl bg-light p-8 text-center">
            <p className="font-semibold text-dark">No tienes notificaciones</p>
            <p className="mt-1 text-sm text-muted">
              Aquí aparecen las llamadas a las que te inviten.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
