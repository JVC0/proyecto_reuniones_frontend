import Elapsed from './Elapsed';
import { callSummary, type OpenCall } from '../../lib/calls/openCalls';

export default function CallStatusText({ call }: { call: OpenCall }) {
  return (
    <>
      {callSummary(call)}
      {call.status === 'en_vivo' && call.started_at && (
        <>
          {' · '}
          <Elapsed since={Date.parse(call.started_at)} />
        </>
      )}
    </>
  );
}
