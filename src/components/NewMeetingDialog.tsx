import { useState, type ComponentProps } from 'react';
import NewCallForm from './call/NewCallForm';
import NewMeetingForm from './NewMeetingForm';
import SegmentedControl from './SegmentedControl';

// "Subir archivo" está hecho pero oculto por ahora: con true vuelve la pestaña.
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
          {/* Se oculta sin desmontarse para no perder lo ya grabado o elegido. */}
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
