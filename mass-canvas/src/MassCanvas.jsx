/**
 * La toile du Mass send, sur React Flow. Elle est « contrôlée » par mass.js : le scénario (blocs,
 * liaisons, sélection) arrive en `model` à chaque rendu, et chaque geste repart en rappel
 * (bridge.h). Seule la position d'un bloc qu'on fait glisser vit ici, le temps du geste.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, NodeChangeset, useReactFlow } from '@xyflow/react';
import { Redo2, Undo2, LayoutList } from 'lucide-react';
import { ZoomSlider } from '@/components/zoom-slider';
import { Button } from '@/components/ui/button';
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
    if (o && o.sig === sig) return o;
    const data = o && o.dataSig === sigOf({ ...d, x: 0, y: 0, sel: false }) ? o.data : d;
    return { ...o, id: d.id, type: 'mass', position: { x: d.x, y: d.y }, selected: !!d.sel, data, sig,
      dataSig: sigOf({ ...d, x: 0, y: 0, sel: false }), width: d.w, deletable: false };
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

  // Seuls le déplacement et la mesure passent ici : la sélection et la suppression sont à mass.js.
  const onNodesChange = useCallback((changes) => {
    // React Flow 13 : un Changeset, plus un tableau.
    const keep = new NodeChangeset([...changes.getByType('position'), ...changes.getByType('dimensions')]);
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

  const L = bridge.labels;
  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      // Le panneau de réglages s'ouvre sur un vrai clic, jamais à la fin d'un déplacement.
      onNodeClick={(_, n) => { if (Date.now() - dragEnd.current > 120) bridge.h.select(n.id); }}
      onNodeDrag={() => { dragging.current = true; }}
      onNodeDragStop={(_, n) => {
        if (dragging.current) dragEnd.current = Date.now();
        dragging.current = false;
        bridge.h.move(n.id, n.position.x, n.position.y);
      }}
      onEdgeClick={(_, e) => bridge.h.selectLink(e.data.i)}
      onPaneClick={() => bridge.h.clear()}
      onConnect={onConnect} onConnectEnd={onConnectEnd}
      isValidConnection={(c) => bridge.canConnect(c.source, c.target)}
      edgesReconnectable onReconnect={onReconnect} onReconnectEnd={onReconnectEnd}
      connectionRadius={28} reconnectRadius={8}
      connectionLineStyle={{ stroke: 'var(--accent)', strokeWidth: 2.4, strokeDasharray: '6 6' }}
      nodeDragThreshold={4}
      minZoom={0.3} maxZoom={1.6}
      deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
      elementsSelectable nodesConnectable nodesDraggable
      proOptions={{ hideAttribution: true }}
      colorMode="dark"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="var(--line-2)" />
      <ZoomSlider position="bottom-left" className="mass-tools" fitOptions={FIT} minZoom={0.3} maxZoom={1.6}
        labels={{ zoomIn: L.zoomIn, zoomOut: L.zoomOut, zoom: L.zoom, reset: L.reset, fit: L.fit }}>
        <span className="mx-0.5 my-auto h-[18px] w-px bg-[var(--line-2)]" />
        <Button variant="ghost" size="icon" title={L.undo} aria-label={L.undo} disabled={!model.canUndo} onClick={() => bridge.h.undo()}><Undo2 /></Button>
        <Button variant="ghost" size="icon" title={L.redo} aria-label={L.redo} disabled={!model.canRedo} onClick={() => bridge.h.redo()}><Redo2 /></Button>
        <Button variant="ghost" size="icon" title={L.tidy} aria-label={L.tidy} onClick={() => bridge.h.tidy()}><LayoutList /></Button>
      </ZoomSlider>
    </ReactFlow>
  );
}
