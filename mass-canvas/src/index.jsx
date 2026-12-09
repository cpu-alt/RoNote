/**
 * Point d'entrée de la toile : mountCanvas(élément, rappels, libellés) → une petite API que
 * mass.js appelle (update, fit, focus, toWorld, heights). Construit par Vite en
 * src/mass/flow/canvas.js (voir mass-canvas/vite.config.js).
 */
import './canvas.css';
import { createRoot } from 'react-dom/client';
import { ReactFlowProvider } from '@xyflow/react';
import MassCanvas, { FIT } from './MassCanvas';
import { bridge } from './bridge';

export function mountCanvas(el, handlers, labels, canConnect) {
  bridge.h = handlers;
  bridge.labels = labels;
  bridge.canConnect = canConnect;
  const root = createRoot(el);
  let rf = null, model = { nodes: [], edges: [] };
  const onReady = (inst) => { rf = inst; };
  const render = () => root.render(<ReactFlowProvider><MassCanvas model={model} onReady={onReady} /></ReactFlowProvider>);
  render();
  return {
    update(m) { model = m; render(); },
    /** Tout voir. Juste après un rendu, React Flow n'a pas encore mesuré les blocs : on attend qu'il l'ait fait. */
    fit(duration = 0, tries = 20) {
      const ns = rf?.getNodes() || [];
      if (!rf || (ns.some(n => !n.measured?.height) && tries > 0)) { setTimeout(() => this.fit(duration, tries - 1), 50); return; }
      rf.fitView({ ...FIT, duration });
    },
    /** Centre la vue sur un bloc, au zoom du moment. */
    focus(x, y, duration = 250) { if (rf) rf.setCenter(x, y, { zoom: rf.getZoom(), duration }); },
    toWorld(clientX, clientY) { return rf ? rf.screenToFlowPosition({ x: clientX, y: clientY }, { snapToGrid: false }) : { x: 0, y: 0 }; },
    /** La hauteur affichée de chaque bloc (branche comprise), pour Ranger sans chevauchement. */
    heights() { return new Map((rf?.getNodes() || []).map(n => [n.id, n.measured?.height || 0])); },
    zoom() { return rf?.getZoom() ?? 1; },
    /** Les raccourcis + − 0 : zoomer, dézoomer, revenir à 100 %. */
    zoomBy(dir) { if (!rf) return; dir ? (dir > 0 ? rf.zoomIn({ duration: 200 }) : rf.zoomOut({ duration: 200 })) : rf.zoomTo(1, { duration: 200 }); }
  };
}
