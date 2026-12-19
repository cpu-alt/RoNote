/**
 * Un bloc du scénario sur la toile : une carte React Flow UI (BaseNode) à la couleur de son étape,
 * ses deux ronds (entrée à gauche, sortie à droite) et, dessous, le tiroir de ses items puis les branches de ses réglages.
 * Un bloc de l'offre a aussi sa sortie « Sinon » en haut (`alt`), et une entrée en bas (`altin`) où arrive le « Sinon » qu'il remplace.
 * Items donnés a en plus une sortie « Avec » en bas (`plus`), vers l'entrée du haut de l'Habillage (`plusin`).
 * Ces ronds existent toujours (React Flow les mesure à la pose) : celui qui ne sert pas est seulement caché.
 * Les textes et les icônes arrivent déjà traduits et échappés de mass.js (`data`).
 */
import { memo } from 'react';
import { Position, useConnection } from '@xyflow/react';
import { X } from 'lucide-react';
import { BaseNode, BaseNodeHeader, BaseNodeHeaderTitle } from '@/components/base-node';
import { BaseHandle } from '@/components/base-handle';
import { cn } from '@/lib/utils';
import { bridge } from './bridge';

const handleCls = 'mass-port !size-3.5 !border-2 !border-[var(--sc)] !bg-[var(--panel)] hover:!bg-[var(--sc)] hover:scale-125';

function MassNode({ id, data, selected }) {
  // Une liaison en cours : ce bloc la prendrait-il ? (vert / rouge, comme avant)
  const drop = useConnection((c) => {
    if (!c.inProgress || !c.fromNode || c.fromNode.id === id) return null;
    const out = c.fromHandle?.type === 'source';
    return bridge.canConnect(out ? c.fromNode.id : id, out ? id : c.fromNode.id, bridge.kindOf(c.fromHandle?.id)) ? 'ok' : 'bad';
  });
  const L = bridge.labels;
  return (
    <div className={cn('mass-node', data.tone, data.off && !selected && 'opacity-60', drop && `drop-${drop}`)} style={{ width: data.w }}>
      {/* Ombre légère et seule la bordure animée : déplacer et zoomer restent fluides avec beaucoup de blocs. */}
      <BaseNode className={cn('mass-card bg-[var(--surface)] border-[var(--line-2)] rounded-[10px] shadow-[0_2px_6px_rgba(0,0,0,.3)]',
        'hover:ring-0 hover:border-[color-mix(in_srgb,var(--sc)_45%,var(--line-2))] transition-[border-color]',
        data.err && 'border-[color-mix(in_srgb,var(--loss)_70%,transparent)]',
        !data.err && data.warn && 'border-[color-mix(in_srgb,var(--warn)_55%,transparent)]',
        selected && '!border-[var(--accent)] shadow-[0_0_0_3px_var(--accent-soft)]')}>
        <BaseNodeHeader className="px-3 py-2.5 mb-0 gap-2.5">
          <span className="mass-ico" dangerouslySetInnerHTML={{ __html: data.icon }} />
          <BaseNodeHeaderTitle className="grid min-w-0 leading-tight m-0">
            <span className="text-[10px] font-semibold uppercase tracking-[.06em] text-[var(--sc)] opacity-90">{data.stage}</span>
            <b className="mass-title text-[14.5px] font-semibold">{data.title}</b>
          </BaseNodeHeaderTitle>
          {data.removable && (
            <button type="button" className="mass-x nodrag" title={L.remove} aria-label={L.remove}
              onClick={(ev) => { ev.stopPropagation(); bridge.h.remove(id); }}>
              <X className="size-3.5" />
            </button>
          )}
        </BaseNodeHeader>
        {data.problem && <div className={cn('px-3.5 pb-2.5 text-[11.5px] leading-snug', data.problem.level === 'error' ? 'text-[var(--loss)]' : 'text-[var(--warn)]')}>{data.problem.text}
          {data.problem.fix && <button type="button" className="mass-fix nodrag" onClick={(ev) => { ev.stopPropagation(); bridge.h.fix(id); }}>{data.problem.fix}</button>}</div>}
      </BaseNode>
      {/* 19 déc. (maquette N2) : la carte ne garde que son nom. Les items sortent dans un tiroir, les réglages en branches. */}
      {data.tray && <div className="mass-tray" dangerouslySetInnerHTML={{ __html: data.tray }} />}
      {data.rows?.length > 0 && <div className="mass-tree">{data.rows.map(([k, v], i) => (
        <div key={i} className="mass-tw"><span className="k">{k}</span>
          {v?.html ? <span className="v" dangerouslySetInnerHTML={{ __html: v.html }} />
            : Array.isArray(v) ? <span className="v">{v.map((c, j) => <i key={j} className="c">{c}</i>)}</span>
            : <span className="v">{v}</span>}
        </div>))}</div>}
      {data.hasIn && <BaseHandle type="target" position={Position.Left} title={L.input} className={cn(handleCls, data.inOff && 'mass-hide')} style={{ top: data.portY }} />}
      {data.hasOut && <BaseHandle type="source" position={Position.Right} title={L.output} className={cn(handleCls, data.isAlt && 'mass-hide')} style={{ top: data.portY }} />}
      {data.hasAlt && <BaseHandle id="alt" type="source" position={Position.Top} title={L.alt} className={cn(handleCls, 'mass-alt')} />}
      {data.hasAlt && <span className="mass-alt-l" aria-hidden="true">{L.altShort}</span>}
      {data.hasAlt && <BaseHandle id="altin" type="target" position={Position.Bottom} className={cn(handleCls, 'mass-altin', !data.altIn && 'mass-hide')} />}
      {data.hasPlus && <BaseHandle id="plus" type="source" position={Position.Bottom} title={L.plus} className={cn(handleCls, 'mass-plus', data.isAlt && 'side', !data.plusOn && 'mass-hide')} />}
      {data.hasPlus && data.plusOn && <span className={cn('mass-plus-l', data.isAlt && 'side')} aria-hidden="true">{L.plusShort}</span>}
      {data.isPlus && <BaseHandle id="plusin" type="target" position={Position.Top} className={cn(handleCls, 'mass-plusin')} />}
    </div>
  );
}

export default memo(MassNode);
