/**
 * Test-only stand-in for `@/components/ui/select` (Radix): a native <select>
 * with the same props, for jsdom suites where the Radix Select cannot open
 * (inside a Radix Dialog it loops until the heap runs out). Use with
 * `import * as mockNativeSelect from '@/lib/testing/select-native-shim'` (before the
 * component under test) and `jest.mock('@/components/ui/select', () => mockNativeSelect)`,
 * then `user.selectOptions(field, value)`. The trigger's `id` and aria props land
 * on the <select>, so `getByLabelText` keeps working.
 */
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

type Props = { children?: ReactNode; [key: string]: unknown };

const findTrigger = (children: ReactNode): ReactElement<Props> | undefined =>
  Children.toArray(children).find(
    (child): child is ReactElement<Props> => isValidElement(child) && child.type === SelectTrigger
  );

const findPlaceholder = (trigger?: ReactElement<Props>): string | undefined => {
  const value = Children.toArray(trigger?.props.children).find(
    (child): child is ReactElement<Props> => isValidElement(child) && child.type === SelectValue
  );
  return value?.props.placeholder as string | undefined;
};

export function Select({
  value,
  onValueChange,
  disabled,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const trigger = findTrigger(children);
  const { children: _ignored, className: _className, ...triggerProps } = trigger?.props ?? {};
  const placeholder = findPlaceholder(trigger);
  const content = Children.toArray(children).filter((child) => child !== trigger);
  return (
    <select
      {...triggerProps}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="">{placeholder ?? ''}</option>
      {content}
    </select>
  );
}

export const SelectTrigger = (_props: Props) => null;
export const SelectValue = (_props: { placeholder?: string }) => null;
export const SelectContent = ({ children }: { children?: ReactNode }) => <>{children}</>;
export const SelectGroup = ({ children }: { children?: ReactNode }) => <>{children}</>;
export const SelectLabel = () => null;
export const SelectSeparator = () => null;
export const SelectItem = ({ value, children }: { value: string; children?: ReactNode }) => (
  <option value={value}>{children}</option>
);
