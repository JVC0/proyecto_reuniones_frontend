import CallRows from '../components/CallRows';
import { useOpenCalls } from '../lib/openCalls';

const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);

export default function SchedulePage({ notify }: { notify: (text: string) => void }) {
  const calls = useOpenCalls()
    .calls.filter((c) => c.status === 'programada')
    .sort((a, b) => time(a.scheduled_at) - time(b.scheduled_at));

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-[28px] font-bold tracking-tight text-dark sm:text-[34px]">Programadas</h1>
      <p className="mt-0.5 text-sm text-muted">Llamadas con fecha y hora, la más próxima primero</p>
      <div className="mt-6">
        {calls.length > 0 ? (
          <CallRows calls={calls} notify={notify} />
        ) : (
          <div className="rounded-xl bg-light p-8 text-center">
            <p className="font-semibold text-dark">No hay llamadas programadas</p>
            <p className="mt-1 text-sm text-muted">
              En “Nueva reunión”, elige “Llamada en vivo” y una fecha en “Cuándo”.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
