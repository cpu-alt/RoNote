/**
 * Un bloc du scénario sur la toile : une carte React Flow UI (BaseNode) à la couleur de son étape,
 * ses deux ronds (entrée à gauche, sortie à droite) et, dessous, la branche de ses réglages.
 * Les textes et les icônes arrivent déjà traduits et échappés de mass.js (`data`).
 */
import { memo } from 'react';
import { Position, useConnection } from '@xyflow/react';
import { X } from 'lucide-react';
import { BaseNode, BaseNodeHeader, BaseNodeHeaderTitle, BaseNodeContent } from '@/components/base-node';
import { BaseHandle } from '@/components/base-handle';
import { cn } from '@/lib/utils';
import { bridge } from './bridge';

const handleCls = 'mass-port !size-3.5 !border-2 !border-[var(--sc)] !bg-[var(--panel)] hover:!bg-[var(--sc)] hover:scale-125';

function MassNode({ id, data, selected }) {
  // Une liaison en cours : ce bloc la prendrait-il ? (vert / rouge, comme avant)
  const drop = useConnection((c) => {
    if (!c.inProgress || !c.fromNode || c.fromNode.id === id) return null;
    const out = c.fromHandle?.type === 'source';
    return bridge.canConnect(out ? c.fromNode.id : id, out ? id : c.fromNode.id) ? 'ok' : 'bad';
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
        <BaseNodeHeader className="px-3 pt-2.5 pb-0 mb-0 gap-2.5">
          <span className="mass-ico" dangerouslySetInnerHTML={{ __html: data.icon }} />
          <BaseNodeHeaderTitle className="grid min-w-0 leading-tight m-0">
            <span className="text-[10px] font-semibold uppercase tracking-[.06em] text-[var(--sc)] opacity-90">{data.stage}</span>
            <b className="mass-title text-[14.5px] font-semibold">{data.title}</b>
          </BaseNodeHeaderTitle>
          {data.ok && <span className="mass-ok" title={L.ready} aria-label={L.ready} />}
          {data.removable && (
            <button type="button" className="mass-x nodrag" title={L.remove} aria-label={L.remove}
              onClick={(ev) => { ev.stopPropagation(); bridge.h.remove(id); }}>
              <X className="size-3.5" />
            </button>
          )}
        </BaseNodeHeader>
        <BaseNodeContent className="px-0 pt-2 pb-0 gap-y-0">
          {/* 18 déc. (maquette V5) : l'aperçu du trade (Offre), puis les réglages en lignes « clé · valeur » dans la carte. */}
          {data.mini && <div className="mass-mini" dangerouslySetInnerHTML={{ __html: data.mini }} />}
          {data.rows?.length > 0 && <div className="mass-rows">{data.rows.map(([k, v], i) => (
            <div key={i} className="mass-row"><span>{k}</span><b title={v}>{v}</b></div>))}</div>}
          {data.problem && <div className={cn('px-3.5 py-2 text-[11.5px] leading-snug', data.problem.level === 'error' ? 'text-[var(--loss)]' : 'text-[var(--warn)]')}>{data.problem.text}</div>}
          {!data.rows?.length && !data.problem && <div className="pb-1" />}
        </BaseNodeContent>
      </BaseNode>
      {data.branch && <div className="mass-branch" dangerouslySetInnerHTML={{ __html: data.branch }} />}
      {data.hasIn && <BaseHandle type="target" position={Position.Left} title={L.input} className={handleCls} style={{ top: data.portY }} />}
      {data.hasOut && <BaseHandle type="source" position={Position.Right} title={L.output} className={handleCls} style={{ top: data.portY }} />}
    </div>
  );
}

export default memo(MassNode);
