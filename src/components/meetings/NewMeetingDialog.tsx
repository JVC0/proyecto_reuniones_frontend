import { useState, type ComponentProps } from 'react';
import NewCallForm from '../calls/NewCallForm';
import NewMeetingForm from './NewMeetingForm';
import SegmentedControl from '../ui/SegmentedControl';

const FILE_UPLOAD_ENABLED = false;

type Props = ComponentProps<typeof NewMeetingForm> & { onCancel: () => void };

export default function NewMeetingDialog({ onCancel, ...props }: Props) {
  const [tab, setTab] = useState<'file' | 'call'>(FILE_UPLOAD_ENABLED ? 'file' : 'call');

  return (
    <div className="flex flex-col gap-5">
      {FILE_UPLOAD_ENABLED && (
        <>
          <SegmentedControl
            label="Tipo de reunión"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'file', label: 'Subir archivo' },
              { value: 'call', label: 'Llamada en vivo' },
            ]}
          />
          <div hidden={tab !== 'file'}>
            <NewMeetingForm {...props} />
          </div>
        </>
      )}
      {tab === 'call' && (
        <NewCallForm
          userId={props.userId}
          notify={props.notify}
          defaultWorkspaceId={props.defaultWorkspaceId}
          onScheduled={props.onSubmitted}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}
