import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import Spinner from '../components/Spinner';
import { supabase } from '../lib/supabase';

/**
 * Enlace de invitación (/l/:codigo) con el backend real: el código se traduce a la
 * reunión y se entra por /llamadas/:id. Entrar sin cuenta aún no está disponible.
 */
export default function CallLinkPage() {
  const { codigo = '' } = useParams();
  const [meetingId, setMeetingId] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    supabase
      .from('calls')
      .select('doc_id')
      .eq('code', codigo)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (data && !error) setMeetingId((data as { doc_id: number }).doc_id);
        else setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [codigo]);

  if (meetingId !== null) return <Navigate to={`/llamadas/${meetingId}`} replace />;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      {failed ? (
        <div className="w-full max-w-md rounded-xl border border-accent bg-surface p-8 text-center">
          <p className="font-semibold text-dark">No se encontró la llamada.</p>
          <p className="mt-1 text-sm text-muted">
            Puede haber terminado, o no tienes acceso: de momento solo entran quien la organiza y
            los miembros de su espacio de trabajo.
          </p>
          <Link to="/" className="mt-5 block text-sm font-semibold text-primary underline">
            Ir al inicio
          </Link>
        </div>
      ) : (
        <Spinner className="text-primary" />
      )}
    </div>
  );
}
