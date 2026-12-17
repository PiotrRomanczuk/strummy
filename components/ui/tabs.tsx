'use client';

import * as React from 'react';
import { Tabs as TabsPrimitive } from 'radix-ui';

import { cn } from '@/lib/utils';

/**
 * shadcn Tabs with the Strummy look (Claude Design `Tabs`, formerly `.ui-tabs` /
 * `.ui-tab`): an underlined strip, the active tab in ink with a gold rule.
 */
function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('min-w-0', className)} {...props} />;
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'mb-5 flex gap-0.5 overflow-x-auto border-b border-[var(--rule)] [scrollbar-width:none]',
        className
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'mr-3.5 -mb-px flex cursor-pointer items-center gap-[7px] border-b-2 border-transparent bg-transparent px-1 pb-3 font-[family-name:var(--sans)] text-sm font-medium whitespace-nowrap text-[var(--ink-4)] transition-colors outline-none hover:text-[var(--ink-2)] focus-visible:ring-[3px] focus-visible:ring-ring/40 data-[state=active]:border-[var(--gold)] data-[state=active]:font-semibold data-[state=active]:text-[var(--ink)] max-md:min-h-11',
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('outline-none', className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
