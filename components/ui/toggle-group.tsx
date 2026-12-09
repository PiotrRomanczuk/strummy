'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';

import { cn } from '@/lib/utils';

/**
 * shadcn toggle group on the Strummy tokens. Two looks:
 * - `segment`: one choice out of a few, inside a muted track (submission type);
 * - `chip`: pick any number of short codes, as rounded pills (chord drill).
 */
const toggleGroupVariants = cva('', {
  variants: {
    variant: {
      segment: 'grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1',
      chip: 'flex flex-wrap gap-1.5',
    },
  },
  defaultVariants: { variant: 'segment' },
});

const toggleItemVariants = cva(
  'inline-flex min-h-11 items-center justify-center whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 md:min-h-8',
  {
    variants: {
      variant: {
        segment:
          'rounded-md px-3 text-sm text-muted-foreground hover:text-foreground data-[state=on]:bg-card data-[state=on]:font-medium data-[state=on]:text-foreground data-[state=on]:shadow-sm',
        chip: 'rounded-full border border-border bg-card px-3 font-mono text-xs text-muted-foreground hover:text-foreground data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background dark:data-[state=on]:border-primary dark:data-[state=on]:bg-primary dark:data-[state=on]:text-primary-foreground',
      },
    },
    defaultVariants: { variant: 'segment' },
  }
);

type Variant = VariantProps<typeof toggleGroupVariants>['variant'];

const ToggleGroupContext = React.createContext<Variant>('segment');

function ToggleGroup({
  className,
  variant,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> &
  VariantProps<typeof toggleGroupVariants>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn(toggleGroupVariants({ variant }), className)}
      {...props}
    >
      <ToggleGroupContext.Provider value={variant ?? 'segment'}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  const variant = React.useContext(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(toggleItemVariants({ variant }), className)}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
