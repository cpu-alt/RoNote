// React Flow UI : Zoom Slider (https://reactflow.dev/ui/components/zoom-slider), en JSX.
// `children` : des boutons en plus dans la même barre (annuler, rétablir, ranger).
// React Flow 13 a découpé son store : les bornes du zoom arrivent ici en props (celles de la toile).
import { forwardRef } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { Panel, useViewport, useReactFlow } from '@xyflow/react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const ZoomSlider = forwardRef(({ className, orientation = 'horizontal', labels = {}, fitOptions, minZoom = 0.5, maxZoom = 2, children, ...props }, ref) => {
  const { zoom } = useViewport();
  const { zoomTo, zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel ref={ref}
      className={cn('bg-primary-foreground text-foreground flex gap-1 rounded-md p-1', orientation === 'horizontal' ? 'flex-row' : 'flex-col', className)}
      {...props}>
      <div className={cn('flex gap-1', orientation === 'horizontal' ? 'flex-row' : 'flex-col-reverse')}>
        <Button variant="ghost" size="icon" title={labels.zoomOut} onClick={() => zoomOut({ duration: 300 })}><Minus className="h-4 w-4" /></Button>
        <Slider className={cn(orientation === 'horizontal' ? 'w-[140px]' : 'h-[140px]')} orientation={orientation}
          value={[zoom]} min={minZoom} max={maxZoom} step={0.01} onValueChange={(values) => zoomTo(values[0])} aria-label={labels.zoom} />
        <Button variant="ghost" size="icon" title={labels.zoomIn} onClick={() => zoomIn({ duration: 300 })}><Plus className="h-4 w-4" /></Button>
      </div>
      <Button className={cn('tabular-nums', orientation === 'horizontal' ? 'w-[60px] min-w-20' : 'h-[40px]')}
        variant="ghost" title={labels.reset} onClick={() => zoomTo(1, { duration: 300 })}>
        {(100 * zoom).toFixed(0)}%
      </Button>
      <Button variant="ghost" size="icon" title={labels.fit} onClick={() => fitView({ duration: 300, ...fitOptions })}><Maximize className="h-4 w-4" /></Button>
      {children}
    </Panel>
  );
});
ZoomSlider.displayName = 'ZoomSlider';
