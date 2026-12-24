import { useUserPreferences } from "@/context/user-preferences/context";
import { rawColors } from "@/lib/themes";
import Svg, { Polygon } from "react-native-svg";

// Four window panes, slanted like light falling on the wall.
const PANES = [
  "72,0 158,0 128,88 42,88",
  "168,0 254,0 224,88 138,88",
  "39,98 125,98 95,186 9,186",
  "135,98 221,98 191,186 105,186",
];

/** The light of the window on the wall behind the cat. */
export function WindowLight() {
  const { theme, colorScheme } = useUserPreferences();
  const scheme = colorScheme === "dark" ? "dark" : "light";
  const beam = `hsl(${rawColors[theme][scheme]["--color-beam"].replaceAll(" ", ", ")})`;

  return (
    <Svg width={254} height={186}>
      {PANES.map((points) => (
        <Polygon key={points} points={points} fill={beam} />
      ))}
    </Svg>
  );
}
