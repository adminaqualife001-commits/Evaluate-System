import { QuerySelect } from "./QuerySelect";

/** Department picker for roles that cover several departments. Hidden when there is only one. */
export function DeptPicker({ value, options }: { value: string; options: { id: string; name: string }[] }) {
  if (options.length < 2) return null;
  return <QuerySelect name="dept" label="Department" value={value} options={options.map((d) => ({ value: d.id, label: d.name }))} />;
}
