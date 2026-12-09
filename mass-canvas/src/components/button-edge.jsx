// React Flow UI : Button Edge (https://reactflow.dev/ui/components/button-edge), en JSX.
// `pulse` (secondes) : un point qui parcourt la liaison, pour montrer le sens du flux.
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';

export function ButtonEdge({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, style = {}, markerEnd, children, className, interactionWidth, pulse }) {
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} className={className} interactionWidth={interactionWidth} />
      {pulse ? <circle r="3.2" className="wire-dot"><animateMotion dur={`${pulse}s`} repeatCount="indefinite" path={edgePath} /></circle> : null}
      {children && (
        <EdgeLabelRenderer>
          <div className="nodrag nopan pointer-events-auto absolute"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}>
            {children}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
