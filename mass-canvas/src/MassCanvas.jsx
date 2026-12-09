/**
 * La toile du Mass send, sur React Flow. Elle est « contrôlée » par mass.js : le scénario (blocs,
 * liaisons, sélection) arrive en `model` à chaque rendu, et chaque geste repart en rappel
 * (bridge.h). Ne vivent ici que la position d'un bloc qu'on fait glisser et la sélection en cours
 * de rectangle, le temps du geste.
 *
 * Deux modes (comme Figma) : Sélection (glisser le fond trace un rectangle ; Espace, clic du milieu
 * ou clic droit pour se déplacer) et Main (glisser le fond déplace la vue ; Maj+glisser sélectionne).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, MiniMap, NodeChangeset, NodeToolbar, Position, SelectionMode, useReactFlow } from '@xyflow/react';
import { AlignCenterHorizontal, CopyPlus, Hand, Keyboard, Map as MapIcon, MousePointer2, Redo2, Trash2, Undo2, LayoutList } from 'lucide-react';
import { ZoomSlider } from '@/components/zoom-slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import MassNode from './MassNode';
import MassEdge from './MassEdge';
import { bridge } from './bridge';

const nodeTypes = { mass: MassNode };
const edgeTypes = { mass: MassEdge };
// Tout voir : pas au-delà de 100 %, ni en dessous de 55 % (les blocs restent lisibles).
export const FIT = { padding: { top: '60px', right: '40px', bottom: '80px', left: '40px' }, minZoom: 0.55, maxZoom: 1 };

/**
 * Fluidité : un bloc qui n'a pas changé garde le MÊME objet d'un rendu à l'autre. React (memo) ne le
 * redessine pas, et React Flow garde sa mesure (`measured`) au lieu de tout remesurer à chaque frappe
 * dans l'inspecteur. Seul ce qui a bougé (contenu, position, sélection) est recréé.
 */
const sigOf = (d) => JSON.stringify(d);
function mergeNodes(prev, model) {
  const old = new Map(prev.map(n => [n.id, n]));
  return model.nodes.map(d => {
    const o = old.get(d.id), sig = sigOf(d);
    // La sélection locale (rectangle, Maj+clic) peut différer du modèle : c'est le modèle qui tranche.
    if (o && o.sig === sig && o.selected === !!d.sel) return o;
    const dataSig = sigOf({ ...d, x: 0, y: 0, sel: false });
    const data = o && o.dataSig === dataSig ? o.data : d;
    return { ...o, id: d.id, type: 'mass', position: { x: d.x, y: d.y }, selected: !!d.sel, data, sig, dataSig, width: d.w, deletable: false };
  });
}
function mergeEdges(prev, model) {
  const old = new Map(prev.map(e => [e.id, e]));
  return model.edges.map(d => {
    const o = old.get(d.id), sig = sigOf(d);
    if (o && o.sig === sig) return o;
    return { id: d.id, source: d.from, target: d.to, type: 'mass', selected: !!d.sel, data: d, sig, deletable: false,
      // Seul le bout d'arrivée se déplace : tirer d'une sortie crée toujours une liaison (et propose d'intercaler un bloc).
      reconnectable: 'target' };
  });
}

export default function MassCanvas({ model, onReady }) {
  const rf = useReactFlow();
  const [nodes, setNodes] = useState(() => mergeNodes([], model));
  // Avant d'afficher (pas après) : pas d'image intermédiaire avec l'ancien scénario.
  useLayoutEffect(() => { setNodes(prev => mergeNodes(prev, model)); }, [model]);
  const dragging = useRef(false), dragEnd = useRef(0);
  const edgesRef = useRef([]);
  const edges = edgesRef.current = mergeEdges(edgesRef.current, model);
  useEffect(() => { onReady?.(rf); }, [rf, onReady]);

  // Déplacement, mesure et sélection (rectangle) s'appliquent ici ; ajout et suppression sont à mass.js.
  const onNodesChange = useCallback((changes) => {
    // React Flow 13 : un Changeset, plus un tableau.
    const keep = new NodeChangeset([...changes.getByType('position'), ...changes.getByType('dimensions'), ...changes.getByType('select')]);
    if (!keep.isEmpty()) setNodes(ns => keep.applyTo(ns));
  }, []);

  const nodeAt = (ev) => {
    const p = 'changedTouches' in ev ? ev.changedTouches[0] : ev;
    return document.elementFromPoint(p.clientX, p.clientY)?.closest('.react-flow__node')?.dataset.id || null;
  };
  const point = (ev) => ('changedTouches' in ev ? ev.changedTouches[0] : ev);

  // Lâchée sur un rond valable : React Flow relie. Lâchée sur le corps d'un bloc : on relie aussi
  // (mass.js dit pourquoi si c'est refusé). Lâchée dans le vide : les blocs qui peuvent suivre.
  const onConnect = useCallback((c) => bridge.h.connect(c.source, c.target), []);
  const onConnectEnd = useCallback((ev, st) => {
    if (st.isValid || !st.fromNode) return;
    const out = st.fromHandle?.type === 'source';
    const over = nodeAt(ev);
    if (over && over !== st.fromNode.id) { out ? bridge.h.connect(st.fromNode.id, over) : bridge.h.connect(over, st.fromNode.id); return; }
    if (!over) { const p = point(ev); bridge.h.quickAdd({ from: out ? st.fromNode.id : null, to: out ? null : st.fromNode.id, clientX: p.clientX, clientY: p.clientY }); }
  }, []);
  // Le bout d'une liaison déplacé : rebranchée ailleurs, ou détachée si lâchée dans le vide (comme n8n).
  const onReconnect = useCallback((old, c) => bridge.h.reconnect(old.data.i, c.source, c.target), []);
  const onReconnectEnd = useCallback((ev, edge, _type, st) => { if (!st.isValid && !nodeAt(ev)) bridge.h.removeLink(edge.data.i); }, []);
  // Fin du rectangle : la sélection qu'il a faite part au modèle (une image plus tard : le dernier changement est appliqué).
  const onSelectionEnd = useCallback(() => {
    requestAnimationFrame(() => bridge.h.pick(rf.getNodes().filter(n => n.selected).map(n => n.id)));
  }, [rf]);

  const L = bridge.labels, hand = !!model.hand, multi = model.multi;
  const tool = (on) => cn(on && '!text-[var(--accent)] !bg-[var(--accent-soft)]');
  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      className={cn(hand ? 'mode-hand' : 'mode-select', model.running && 'is-running')}
      onNodesChange={onNodesChange}
      // Le panneau de réglages s'ouvre sur un vrai clic, jamais à la fin d'un déplacement. Maj/Ctrl+clic : ajoute ou retire.
      onNodeClick={(ev, n) => {
        if (Date.now() - dragEnd.current < 120) return;
        ev.shiftKey || ev.ctrlKey || ev.metaKey ? bridge.h.toggle(n.id) : bridge.h.select(n.id);
      }}
      onNodeDrag={() => { dragging.current = true; }}
      onNodeDragStop={(_, n, ns) => {
        if (dragging.current) dragEnd.current = Date.now();
        dragging.current = false;
        const moved = ns?.length ? ns : [n];
        bridge.h.moveMany(moved.map(m => ({ id: m.id, x: m.position.x, y: m.position.y })));
      }}
      onEdgeClick={(_, e) => bridge.h.selectLink(e.data.i)}
      onPaneClick={() => bridge.h.clear()}
      onPaneContextMenu={(ev) => ev.preventDefault()}
      onDoubleClick={(ev) => { if (ev.target.closest?.('.react-flow__pane') && !ev.target.closest('.react-flow__node')) bridge.h.quickAdd({ clientX: ev.clientX, clientY: ev.clientY }); }}
      onSelectionEnd={onSelectionEnd}
      onConnect={onConnect} onConnectEnd={onConnectEnd}
      isValidConnection={(c) => bridge.canConnect(c.source, c.target)}
      edgesReconnectable onReconnect={onReconnect} onReconnectEnd={onReconnectEnd}
      connectionRadius={28} reconnectRadius={8}
      connectionLineStyle={{ stroke: 'var(--accent)', strokeWidth: 2.4, strokeDasharray: '6 6' }}
      nodeDragThreshold={4} selectNodesOnDrag={false}
      selectionOnDrag={!hand} panOnDrag={hand ? true : [1, 2]} selectionMode={SelectionMode.Partial}
      selectionKeyCode="Shift" multiSelectionKeyCode={['Shift', 'Control', 'Meta']} panActivationKeyCode="Space"
      zoomOnDoubleClick={false}
      minZoom={0.3} maxZoom={1.6}
      deleteKeyCode={null}
      elementsSelectable nodesConnectable nodesDraggable
      proOptions={{ hideAttribution: true }}
      colorMode="dark"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="var(--line-2)" />

      {/* Plusieurs blocs choisis : la barre flottante au-dessus d'eux. */}
      <NodeToolbar nodeId={multi?.ids || []} isVisible={!!multi} position={Position.Top} offset={16} className="mass-multi">
        <span className="mass-multi-n">{multi?.label}</span>
        <span className="mass-multi-sep" />
        <button type="button" title={L.dupe} onClick={() => bridge.h.duplicate()}><CopyPlus /><span>{L.dupeShort}</span></button>
        <button type="button" title={L.align} onClick={() => bridge.h.align()}><AlignCenterHorizontal /><span>{L.alignShort}</span></button>
        <button type="button" className="danger" title={L.removeMany} onClick={() => bridge.h.removePicked()}><Trash2 /><span>{L.removeShort}</span></button>
      </NodeToolbar>

      {model.minimap && (
        <MiniMap position="bottom-right" className="mass-map" pannable zoomable ariaLabel={L.minimap}
          nodeClassName={(n) => cn(n.data?.tone, n.selected && 'sel')} nodeBorderRadius={6} />
      )}

      <ZoomSlider position="bottom-left" className="mass-tools" fitOptions={FIT} minZoom={0.3} maxZoom={1.6}
        labels={{ zoomIn: L.zoomIn, zoomOut: L.zoomOut, zoom: L.zoom, reset: L.reset, fit: L.fit }}>
        <span className="mass-sep" />
        <Button variant="ghost" size="icon" title={L.modeSelect} aria-pressed={!hand} className={tool(!hand)} onClick={() => bridge.h.setHand(false)}><MousePointer2 /></Button>
        <Button variant="ghost" size="icon" title={L.modeHand} aria-pressed={hand} className={tool(hand)} onClick={() => bridge.h.setHand(true)}><Hand /></Button>
        <span className="mass-sep" />
        <Button variant="ghost" size="icon" title={L.undo} aria-label={L.undo} disabled={!model.canUndo} onClick={() => bridge.h.undo()}><Undo2 /></Button>
        <Button variant="ghost" size="icon" title={L.redo} aria-label={L.redo} disabled={!model.canRedo} onClick={() => bridge.h.redo()}><Redo2 /></Button>
        <Button variant="ghost" size="icon" title={L.tidy} aria-label={L.tidy} onClick={() => bridge.h.tidy()}><LayoutList /></Button>
        <span className="mass-sep" />
        <Button variant="ghost" size="icon" title={L.minimap} aria-pressed={!!model.minimap} className={tool(model.minimap)} onClick={() => bridge.h.toggleMap()}><MapIcon /></Button>
        <Button variant="ghost" size="icon" title={L.keys} aria-label={L.keys} onClick={() => bridge.h.keys()}><Keyboard /></Button>
      </ZoomSlider>
    </ReactFlow>
  );
}
