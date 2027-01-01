'use client';

import { useState } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ANY = '__any__';

type Props = {
  /** Query parameter the choice is submitted as. */
  name: string;
  /** Text of the "no filter" option, also the accessible name. */
  anyLabel: string;
  value: string;
  options: { value: string; label: string }[];
};

/** A filter list for the GET form: the design-system select plus a hidden field carrying the value. */
export function LabTabFilterSelect({ name, anyLabel, value, options }: Props) {
  const [current, setCurrent] = useState(value || ANY);
  return (
    <>
      <input type="hidden" name={name} value={current === ANY ? '' : current} />
      <Select value={current} onValueChange={setCurrent}>
        <SelectTrigger aria-label={anyLabel} className="w-full sm:w-auto sm:min-w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{anyLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
