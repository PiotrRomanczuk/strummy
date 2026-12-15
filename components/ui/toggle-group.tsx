'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';

import { cn } from '@/lib/utils';
import { toggleVariants } from '@/components/ui/toggle';

/**
 * Two looks of their own, on top of the `Toggle` variants:
 * - `segment`: one choice out of a few, inside a muted track (submission type);
 * - `chip`: pick any number of short codes, as rounded pills (chord drill).
 * The `Toggle` variants (`segmented` with `size="segment"`, ...) lay the items out as a
 * gapped grid; pass the columns in `className`.
 */
const trackVariants = cva('', {
  variants: {
    look: {
      segment: 'grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1',
      chip: 'flex flex-wrap gap-1.5',
    },
  },
});

const lookItemVariants = cva(
  'inline-flex min-h-11 items-center justify-center whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 md:min-h-8',
  {
    variants: {
      look: {
        segment:
          'rounded-md px-3 text-sm text-muted-foreground hover:text-foreground data-[state=on]:bg-card data-[state=on]:font-medium data-[state=on]:text-foreground data-[state=on]:shadow-sm',
        chip: 'rounded-full border border-border bg-card px-3 font-mono text-xs text-muted-foreground hover:text-foreground data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background dark:data-[state=on]:border-primary dark:data-[state=on]:bg-primary dark:data-[state=on]:text-primary-foreground',
      },
    },
  }
);

type Look = 'segment' | 'chip';
type ToggleStyle = VariantProps<typeof toggleVariants>;
type GroupVariant = NonNullable<ToggleStyle['variant']> | Look;

const isLook = (variant: unknown): variant is Look => variant === 'segment' || variant === 'chip';

const ToggleGroupContext = React.createContext<{
  variant?: GroupVariant;
  size?: ToggleStyle['size'];
}>({
  size: 'default',
  variant: 'default',
});

function ToggleGroup({
  className,
  variant,
  size,
  children,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root> & {
  variant?: GroupVariant;
  size?: ToggleStyle['size'];
}) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      className={cn(
        isLook(variant)
          ? trackVariants({ look: variant })
          : cn(
              'group/toggle-group flex w-fit items-center rounded-lg',
              variant === 'segmented' && 'grid w-full gap-1.5'
            ),
        className
      )}
      {...props}
    >
      <ToggleGroupContext.Provider value={{ variant, size }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item> & ToggleStyle) {
  const context = React.useContext(ToggleGroupContext);
  const groupVariant = context.variant || variant;

  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      data-variant={groupVariant}
      data-size={context.size || size}
      className={cn(
        isLook(groupVariant)
          ? lookItemVariants({ look: groupVariant })
          : toggleVariants({ variant: groupVariant, size: context.size || size }),
        'min-w-0 shrink-0 focus:z-10 focus-visible:z-10',
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  );
}

export { ToggleGroup, ToggleGroupItem };
