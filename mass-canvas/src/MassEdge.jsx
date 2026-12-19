/** Une liaison : la Button Edge de React Flow UI, avec son × quand elle est choisie. Un « Sinon » porte son nom. */
import { memo } from 'react';
import { X } from 'lucide-react';
import { ButtonEdge } from '@/components/button-edge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { bridge } from './bridge';

function MassEdge(props) {
  const { data, selected } = props;
  return (
    <ButtonEdge {...props} interactionWidth={18} className={cn('wire', data.cls, selected && 'on')}>
      {selected ? (
        <Button size="icon" variant="outline" title={bridge.labels.cut} aria-label={bridge.labels.cut}
          className="size-6 rounded-full border-[var(--accent)] bg-[var(--panel)] hover:bg-[var(--surface-3)]"
          onClick={(ev) => { ev.stopPropagation(); bridge.h.removeLink(data.i); }}>
          <X className="size-3" />
        </Button>
      ) : data.alt || data.plus ? (
        <button type="button" className="mass-else" onClick={(ev) => { ev.stopPropagation(); bridge.h.selectLink(data.i); }}>{data.plus ? bridge.labels.plusShort : bridge.labels.altShort}</button>
      ) : null}
    </ButtonEdge>
  );
}

export default memo(MassEdge);
