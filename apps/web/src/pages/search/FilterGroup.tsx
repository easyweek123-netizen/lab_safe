import { Checkbox } from '../../components/safety-page-form/Checkbox';
import { ChoiceGroup } from '../../components/safety-page-form/ChoiceGroup';

type FilterOption = {
  value: string;
  label: string;
};

type FilterGroupProps = {
  /** Names the fieldset and each checkbox id (`<id>-<value>`). */
  id: string;
  /** The group's legend (the filter's name). */
  legend: string;
  /** The choices in list order; no "Any". */
  options: readonly FilterOption[];
  /** The values currently ticked (from the address). */
  selected: readonly string[];
  /** Called when a box is ticked or unticked. */
  onToggle: (value: string, checked: boolean) => void;
};

// One named checkbox group of a search filter (S06.2 AC1): the shared ChoiceGroup of Checkboxes
// in list order, two columns from `sm`. Ticked state comes from the address during render.
export function FilterGroup({ id, legend, options, selected, onToggle }: FilterGroupProps) {
  return (
    <ChoiceGroup id={id} legend={legend} columns>
      {options.map((option) => (
        <Checkbox
          key={option.value}
          id={`${id}-${option.value}`}
          label={option.label}
          checked={selected.includes(option.value)}
          onChange={(event) => onToggle(option.value, event.target.checked)}
        />
      ))}
    </ChoiceGroup>
  );
}
