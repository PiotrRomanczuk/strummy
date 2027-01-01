'use client';

import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LABEL, SELECT } from './teacher-lead-form.styles';

type Props<T extends string> = {
  id: string;
  label: string;
  placeholder: string;
  value: T | undefined;
  options: readonly T[];
  optionLabel: (option: T) => string;
  disabled: boolean;
  onChange: (value: T) => void;
};

export const TeacherLeadChoice = <T extends string>(props: Props<T>) => (
  <div className="space-y-1.5">
    <Label htmlFor={props.id} className={LABEL}>
      {props.label}
    </Label>
    <Select
      value={props.value}
      disabled={props.disabled}
      onValueChange={(value) => props.onChange(value as T)}
    >
      <SelectTrigger id={props.id} className={SELECT}>
        <SelectValue placeholder={props.placeholder} />
      </SelectTrigger>
      <SelectContent>
        {props.options.map((option) => (
          <SelectItem key={option} value={option}>
            {props.optionLabel(option)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
