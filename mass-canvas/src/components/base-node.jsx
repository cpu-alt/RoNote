// React Flow UI : Base Node (https://reactflow.dev/ui/components/base-node), en JSX.
// Recopié d'après la doc (le registre ui.reactflow.dev n'était pas joignable au moment de l'écrire).
import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

export const BaseNode = forwardRef(({ className, ...props }, ref) => (
  <div ref={ref}
    className={cn('bg-card text-card-foreground relative rounded-md border', 'hover:ring-1',
      '[.react-flow\\_\\_node.selected_&]:border-muted-foreground', '[.react-flow\\_\\_node.selected_&]:shadow-lg', className)}
    tabIndex={0} {...props} />
));
BaseNode.displayName = 'BaseNode';

export const BaseNodeHeader = forwardRef(({ className, ...props }, ref) => (
  <header ref={ref} {...props} className={cn('mx-0 my-0 -mb-1 flex flex-row items-center justify-between gap-2 px-3 py-2', className)} />
));
BaseNodeHeader.displayName = 'BaseNodeHeader';

export const BaseNodeHeaderTitle = forwardRef(({ className, ...props }, ref) => (
  <h3 ref={ref} data-slot="base-node-title" className={cn('user-select-none flex-1 font-semibold', className)} {...props} />
));
BaseNodeHeaderTitle.displayName = 'BaseNodeHeaderTitle';

export const BaseNodeContent = forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} data-slot="base-node-content" className={cn('flex flex-col gap-y-2 p-3', className)} {...props} />
));
BaseNodeContent.displayName = 'BaseNodeContent';

export const BaseNodeFooter = forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} data-slot="base-node-footer" className={cn('flex flex-col items-center gap-y-2 border-t px-3 pt-2 pb-3', className)} {...props} />
));
BaseNodeFooter.displayName = 'BaseNodeFooter';
