import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Loader2 } from 'lucide-react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-transparent text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/40 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive max-md:min-h-11 max-md:min-w-11",
  {
    variants: {
      variant: {
        // Design v2 1b: primary = ink (gold in dark), secondary = outline, ghost, danger = outline + filled.
        default:
          'bg-foreground text-background hover:bg-foreground/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90',
        destructive:
          'bg-destructive text-white hover:bg-destructive/90 dark:text-[#3b201c] focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
        'destructive-outline':
          'border-destructive bg-card text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
        outline:
          'border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground',
        secondary:
          'border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground',
        ghost: 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        link: 'text-gold-ink underline-offset-4 hover:underline',
        // One option of a segmented group (tempo, sound source, part loop): sits in a
        // bordered `divide-x` wrapper; pressed/active = gold tint with a gold underline.
        segment:
          'rounded-none border-0 font-normal text-[var(--ink-3)] transition-colors first:rounded-l-md last:rounded-r-md hover:bg-[var(--rule-2)] disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-[var(--gold-tint)] aria-pressed:text-[var(--ink)] aria-pressed:shadow-[inset_0_-2px_0_var(--gold)] data-[active=true]:bg-[var(--gold-tint)] data-[active=true]:text-[var(--ink)] data-[active=true]:shadow-[inset_0_-2px_0_var(--gold)]',
      },
      size: {
        default: 'h-10 px-4 has-[>svg]:px-3',
        sm: 'h-8 gap-1.5 rounded-[7px] px-3 text-[12.5px] has-[>svg]:px-2.5',
        lg: 'h-12 px-5 text-[14.5px] has-[>svg]:px-4',
        icon: 'size-10',
        'icon-sm': 'size-8',
        'icon-lg': 'size-12',
        'icon-round': 'size-11 rounded-full',
        segment: 'h-auto px-2.5 py-1.5 text-[12.5px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Shows a spinner, disables the button and sets aria-busy. Ignored with asChild. */
    loading?: boolean;
  };

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  const isLoading = loading && !asChild;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {isLoading && (
            <Loader2 className="animate-spin" aria-hidden="true" data-slot="button-spinner" />
          )}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
