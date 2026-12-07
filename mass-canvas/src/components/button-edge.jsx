// React Flow UI : Button Edge (https://reactflow.dev/ui/components/button-edge), en JSX.
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';

export function ButtonEdge({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, style = {}, markerEnd, children, className, interactionWidth }) {
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} className={className} interactionWidth={interactionWidth} />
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
