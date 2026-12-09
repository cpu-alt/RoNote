/**
 * Une liaison : la Button Edge de React Flow UI, avec son × quand elle est choisie. Une liaison qui compte
 * (sur la chaîne du Compte) est parcourue par un point : plus vite pendant un envoi.
 */
import { memo } from 'react';
import { X } from 'lucide-react';
import { ButtonEdge } from '@/components/button-edge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { bridge } from './bridge';

function MassEdge(props) {
  const { data, selected } = props;
  return (
    <ButtonEdge {...props} interactionWidth={18} pulse={data.live ? (data.fast ? 1.2 : 2.8) : null} className={cn('wire', data.cls, selected && 'on')}>
      {selected ? (
        <Button size="icon" variant="outline" title={bridge.labels.cut} aria-label={bridge.labels.cut}
          className="size-6 rounded-full border-[var(--accent)] bg-[var(--panel)] hover:bg-[var(--surface-3)]"
          onClick={(ev) => { ev.stopPropagation(); bridge.h.removeLink(data.i); }}>
          <X className="size-3" />
        </Button>
      ) : null}
    </ButtonEdge>
  );
}

export default memo(MassEdge);
