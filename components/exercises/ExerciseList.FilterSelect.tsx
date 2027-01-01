import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** Radix Select reserves the empty string, so "all" travels as this value. */
const ALL = '__all__';

type Props = {
  id: string;
  /** Field name the GET form sends (the Select keeps a native field for it). */
  name: string;
  label: string;
  /** Text of the "no filter" option. */
  allLabel: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  /** `undefined` means "all". */
  onChange: (value: string | undefined) => void;
};

/** One labelled filter select of the exercise library: kind or song, with "all" first. */
export const ExerciseFilterSelect = ({
  id,
  name,
  label,
  allLabel,
  value,
  options,
  onChange,
}: Props) => (
  <div className="flex min-w-0 flex-col gap-1 text-[12px] text-[var(--ink-3)]">
    <Label htmlFor={id}>{label}</Label>
    <Select
      name={name}
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? undefined : next)}
    >
      <SelectTrigger id={id} className="w-full min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);
