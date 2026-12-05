import { useState } from "react";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { applyTheme, readTheme, type ThemeChoice } from "../../../lib/theme";

const OPTIONS = [
  { value: "system", label: "Same as phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

/** Light / dark screen colours; "Same as phone" follows the device setting. */
export function ThemePicker() {
  const [theme, setTheme] = useState<ThemeChoice>(readTheme);
  return (
    <SegmentedControl<ThemeChoice>
      label="Screen colours"
      value={theme}
      options={OPTIONS}
      onChange={(choice) => {
        setTheme(choice);
        applyTheme(choice);
      }}
    />
  );
}
