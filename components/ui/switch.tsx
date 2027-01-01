'use client';

import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';

import { cn } from '@/lib/utils';

function Switch({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: 'sm' | 'default';
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer data-[state=checked]:bg-success data-[state=unchecked]:bg-border focus-visible:border-ring focus-visible:ring-ring/25 group/switch inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-[22px] data-[size=default]:w-[38px] data-[size=sm]:h-3.5 data-[size=sm]:w-6 relative after:absolute after:-inset-y-[7px] after:inset-x-0 after:content-[''] max-md:data-[size=default]:h-[31px] max-md:data-[size=default]:w-[51px]",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'bg-white shadow-sm pointer-events-none block rounded-full ring-0 transition-transform group-data-[size=default]/switch:size-[18px] group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-[state=checked]:translate-x-[18px] group-data-[size=default]/switch:data-[state=unchecked]:translate-x-[2px] group-data-[size=sm]/switch:data-[state=checked]:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-[state=unchecked]:translate-x-0 max-md:group-data-[size=default]/switch:size-[27px] max-md:group-data-[size=default]/switch:data-[state=checked]:translate-x-[21px] max-md:group-data-[size=default]/switch:data-[state=unchecked]:translate-x-[1px]'
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
