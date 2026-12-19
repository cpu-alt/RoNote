/**
 * La toile du Mass send, sur React Flow. Elle est « contrôlée » par mass.js : le scénario (blocs,
 * liaisons, sélection) arrive en `model` à chaque rendu, et chaque geste repart en rappel
 * (bridge.h). Ne vivent ici que la position d'un bloc qu'on fait glisser et la sélection en cours
 * de rectangle, le temps du geste.
 *
 * Deux modes (comme Figma) : Sélection (glisser le fond trace un rectangle ; Espace, clic du milieu
 * ou clic droit pour se déplacer) et Main (glisser le fond déplace la vue ; Maj+glisser sélectionne).
 * Un bloc qu'on déplace s'aimante sur les autres (bords, milieux, haut des cartes) et un guide le montre ;
 * Alt enfoncé : déplacement libre.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, MiniMap, NodeChangeset, NodeToolbar, Position, SelectionMode, ViewportPortal, useReactFlow } from '@xyflow/react';
import { AlignCenterHorizontal, CopyPlus, Hand, Keyboard, Map as MapIcon, MousePointer2, Redo2, SlidersHorizontal, Trash2, Undo2, LayoutList } from 'lucide-react';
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
/**
 * L'aimant : la plus proche ligne des autres blocs (bord gauche sur bord gauche, milieu sur milieu, bord droit sur
 * bord droit ; haut de la carte, là où sont les ronds : des liaisons bien droites) à moins de 8 px à l'écran.
 * Rend le décalage à appliquer et les guides.
 */
const SNAP_PX = 8;
function snapOf(lead, pos, others, zoom) {
  const tol = SNAP_PX / zoom, w = lead.measured?.width ?? lead.width ?? 0;
  let bx = null, by = null;
  for (const o of others) {
    const ow = o.measured?.width ?? o.width ?? 0;
    for (const k of [0, 0.5, 1]) {
      const ox = o.position.x + ow * k, d = ox - (pos.x + w * k);
      if (Math.abs(d) <= tol && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, at: ox };
    }
    const d = o.position.y - pos.y;
    if (Math.abs(d) <= tol && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, at: o.position.y };
  }
  return { dx: bx?.d || 0, dy: by?.d || 0, x: bx?.at ?? null, y: by?.at ?? null };
}

function mergeEdges(prev, model) {
  const old = new Map(prev.map(e => [e.id, e]));
  return model.edges.map(d => {
    const o = old.get(d.id), sig = sigOf(d);
    if (o && o.sig === sig) return o;
    return { id: d.id, source: d.from, target: d.to, type: 'mass', selected: !!d.sel, data: d, sig, deletable: false,
      // Un « Sinon » part du haut d'un bloc et arrive sous son remplaçant.
      // Un « Avec » part du bas d'Items donnés et arrive sur le haut de l'Habillage.
      sourceHandle: d.alt ? 'alt' : d.plus ? 'plus' : null, targetHandle: d.alt ? 'altin' : d.plus ? 'plusin' : null,
      // Seul le bout d'arrivée se déplace : tirer d'une sortie crée toujours une liaison (et propose d'intercaler un bloc).
      reconnectable: 'target' };
  });
}

export default function MassCanvas({ model, onReady }) {
  const rf = useReactFlow();
  const [nodes, setNodes] = useState(() => mergeNodes([], model));
  const nodesRef = useRef(nodes); nodesRef.current = nodes;
  const [guides, setGuides] = useState(null);
  // Alt enfoncé : pas d'aimant (suivi ici, les changements de React Flow n'ont pas l'événement).
  const free = useRef(false);
  // Le décalage de l'aimant du geste en cours : appliqué aussi au relâchement (React Flow rend la position de la souris).
  const off = useRef({ dx: 0, dy: 0 });
  useEffect(() => {
    const on = (ev) => { free.current = ev.altKey; };
    const off = () => { free.current = false; };
    window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off); };
  }, []);
  // Avant d'afficher (pas après) : pas d'image intermédiaire avec l'ancien scénario.
  useLayoutEffect(() => { setNodes(prev => mergeNodes(prev, model)); }, [model]);
  const dragging = useRef(false), dragEnd = useRef(0);
  const edgesRef = useRef([]);
  const edges = edgesRef.current = mergeEdges(edgesRef.current, model);
  useEffect(() => { onReady?.(rf); }, [rf, onReady]);

  // Déplacement, mesure et sélection (rectangle) s'appliquent ici ; ajout et suppression sont à mass.js.
  const onNodesChange = useCallback((changes) => {
    // React Flow 13 : un Changeset, plus un tableau.
    let pos = changes.getByType('position');
    const drag = pos.filter(c => c.dragging && c.position);
    let g = null;
    if (drag.length) {
      // Le groupe entier suit le décalage du premier bloc déplacé : les écarts entre eux ne bougent pas.
      const moving = new Set(drag.map(c => c.id));
      const lead = nodesRef.current.find(n => n.id === drag[0].id);
      const snap = !free.current && lead && snapOf(lead, drag[0].position, nodesRef.current.filter(n => !moving.has(n.id)), rf.getZoom());
      off.current = { dx: snap?.dx || 0, dy: snap?.dy || 0 };
      if (snap && (snap.x != null || snap.y != null)) g = { x: snap.x, y: snap.y, z: rf.getZoom() };   // déjà pile aligné : le guide aussi
    }
    const { dx, dy } = off.current;
    if (dx || dy) pos = pos.map(c => (c.position ? { ...c, position: { x: c.position.x + dx, y: c.position.y + dy } } : c));
    if (pos.length) setGuides(prev => (JSON.stringify(prev) === JSON.stringify(g) ? prev : g));
    const keep = new NodeChangeset([...pos, ...changes.getByType('dimensions'), ...changes.getByType('select')]);
    if (!keep.isEmpty()) setNodes(ns => keep.applyTo(ns));
  }, [rf]);

  const nodeAt = (ev) => {
    const p = 'changedTouches' in ev ? ev.changedTouches[0] : ev;
    return document.elementFromPoint(p.clientX, p.clientY)?.closest('.react-flow__node')?.dataset.id || null;
  };
  const point = (ev) => ('changedTouches' in ev ? ev.changedTouches[0] : ev);

  // Lâchée sur un rond valable : React Flow relie. Lâchée sur le corps d'un bloc : on relie aussi
  // (mass.js dit pourquoi si c'est refusé). Lâchée dans le vide : les blocs qui peuvent suivre.
  const onConnect = useCallback((c) => bridge.h.connect(c.source, c.target, bridge.kindOf(c.sourceHandle)), []);
  const onConnectEnd = useCallback((ev, st) => {
    if (st.isValid || !st.fromNode) return;
    const out = st.fromHandle?.type === 'source', alt = bridge.kindOf(st.fromHandle?.id);
    const over = nodeAt(ev);
    if (over && over !== st.fromNode.id) { out ? bridge.h.connect(st.fromNode.id, over, alt) : bridge.h.connect(over, st.fromNode.id, alt); return; }
    if (!over) { const p = point(ev); bridge.h.quickAdd({ from: out ? st.fromNode.id : null, to: out ? null : st.fromNode.id, alt, clientX: p.clientX, clientY: p.clientY }); }
  }, []);
  // Le bout d'une liaison déplacé : rebranchée ailleurs, ou détachée si lâchée dans le vide (comme n8n).
  const onReconnect = useCallback((old, c) => bridge.h.reconnect(old.data.i, c.source, c.target), []);
  const onReconnectEnd = useCallback((ev, edge, _type, st) => { if (!st.isValid && !nodeAt(ev)) bridge.h.removeLink(edge.data.i); }, []);
  // Fin du rectangle : la sélection qu'il a faite part au modèle (une image plus tard : le dernier changement est appliqué).
  const onSelectionEnd = useCallback(() => {
    requestAnimationFrame(() => bridge.h.pick(rf.getNodes().filter(n => n.selected).map(n => n.id)));
  }, [rf]);

  const L = bridge.labels, hand = !!model.hand, multi = model.multi, single = model.single;
  // Fin d'un déplacement : par un bloc ou par le cadre d'une sélection, les positions repartent à mass.js.
  const dropped = (n, ns) => {
    if (dragging.current) dragEnd.current = Date.now();
    dragging.current = false;
    setGuides(null);
    const moved = ns?.length ? ns : n ? [n] : [];
    const { dx, dy } = off.current;
    if (moved.length) bridge.h.moveMany(moved.map(m => ({ id: m.id, x: m.position.x + dx, y: m.position.y + dy })));
  };
  const tool = (on) => cn(on && '!text-[var(--accent)] !bg-[var(--accent-soft)]');
  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      className={hand ? 'mode-hand' : 'mode-select'}
      onNodesChange={onNodesChange}
      // Le panneau de réglages s'ouvre sur un vrai clic, jamais à la fin d'un déplacement. Maj/Ctrl+clic : ajoute ou retire.
      onNodeClick={(ev, n) => {
        if (Date.now() - dragEnd.current < 120) return;
        ev.shiftKey || ev.ctrlKey || ev.metaKey ? bridge.h.toggle(n.id) : bridge.h.select(n.id);
      }}
      // Attraper un bloc hors de la sélection : il part seul, la sélection est levée (comme Figma).
      onNodeDragStart={(_, n) => { off.current = { dx: 0, dy: 0 }; if (multi && !multi.ids.includes(n.id)) bridge.h.clear(); }}
      onSelectionDragStart={() => { off.current = { dx: 0, dy: 0 }; }}
      onNodeDrag={() => { dragging.current = true; }}
      onNodeDragStop={(_, n, ns) => dropped(n, ns)}
      onSelectionDrag={() => { dragging.current = true; }}
      onSelectionDragStop={(_, ns) => dropped(null, ns)}
      onNodeDoubleClick={(_, n) => bridge.h.open(n.id)}
      onEdgeClick={(_, e) => bridge.h.selectLink(e.data.i)}
      onPaneClick={() => bridge.h.clear()}
      onPaneContextMenu={(ev) => ev.preventDefault()}
      onDoubleClick={(ev) => { if (ev.target.closest?.('.react-flow__pane') && !ev.target.closest('.react-flow__node')) bridge.h.quickAdd({ clientX: ev.clientX, clientY: ev.clientY }); }}
      onSelectionEnd={onSelectionEnd}
      onConnect={onConnect} onConnectEnd={onConnectEnd}
      isValidConnection={(c) => bridge.canConnect(c.source, c.target, bridge.kindOf(c.sourceHandle))}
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

      {guides && (
        <ViewportPortal>
          {guides.x != null && <div className="mass-guide" style={{ width: 1 / guides.z, height: 20000, transform: `translate(${guides.x}px, -10000px)` }} />}
          {guides.y != null && <div className="mass-guide" style={{ height: 1 / guides.z, width: 20000, transform: `translate(-10000px, ${guides.y}px)` }} />}
        </ViewportPortal>
      )}

      {/* Plusieurs blocs choisis : la barre flottante au-dessus d'eux. */}
      <NodeToolbar nodeId={multi?.ids || []} isVisible={!!multi} position={Position.Top} offset={16} className="mass-multi">
        <span className="mass-multi-n">{multi?.label}</span>
        <span className="mass-multi-sep" />
        <button type="button" title={L.dupe} onClick={() => bridge.h.duplicate()}><CopyPlus /><span>{L.dupeShort}</span></button>
        <button type="button" title={L.align} onClick={() => bridge.h.align()}><AlignCenterHorizontal /><span>{L.alignShort}</span></button>
        <button type="button" className="danger" title={L.removeMany} onClick={() => bridge.h.removePicked()}><Trash2 /><span>{L.removeShort}</span></button>
      </NodeToolbar>

      {/* Un bloc choisi : « Régler » ouvre sa fiche (comme le double-clic). */}
      <NodeToolbar nodeId={single?.id || ''} isVisible={!!single} position={Position.Top} offset={10} className="mass-multi mass-one">
        <button type="button" className="go ico" title={L.settingsTip} aria-label={L.settings} onClick={() => bridge.h.open(single.id)}><SlidersHorizontal /></button>
        {single?.dupable && <button type="button" className="ico" title={L.dupe} aria-label={L.dupe} onClick={() => bridge.h.duplicate()}><CopyPlus /></button>}
        {single?.removable && <button type="button" className="danger ico" title={L.removeOne} aria-label={L.removeOne} onClick={() => bridge.h.removePicked()}><Trash2 /></button>}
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
