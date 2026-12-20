/** The list of pictures, and how each set is photographed. */
import { DISHES, dish, dishName } from "./food.mjs";
import { OFFICE_ICONS } from "./icons-office.mjs";
import { SHOP_ICONS } from "./icons-shop.mjs";
import { table, turntable, wok, wokToss } from "./scenes.mjs";
import { shoot } from "./studio.mjs";

const ICONS = { ...SHOP_ICONS, ...OFFICE_ICONS };

/** Some things are clearer seen from a little higher, or from the other side. */
const VIEWS = {
  plate: { elevation: 52, azimuth: 12 },
  party: { elevation: 46, azimuth: 18 },
  card: { elevation: 46, azimuth: 24 },
  cooking: { elevation: 34, azimuth: 8 },
  scooter: { elevation: 12, azimuth: -18 },
  abacus: { elevation: 22 },
  check: { elevation: 10, azimuth: 20 },
  cross: { elevation: 10, azimuth: 20 },
  clock: { elevation: 10 },
  gear: { elevation: 12 },
  pot: { elevation: 24 },
};

/** One fixed camera, so every plate has the same size and the two wok layers line up. */
const PLATE = { frame: 1.07, lookAt: [0, 0.14, 0], elevation: 68, azimuth: 0, width: 384, shadow: 0.14, light: 0.84 };
const GLASS = { ...PLATE, lookAt: [0, 0.85, 0], elevation: 50, frame: 1.15 };
const WOK = { frame: 1.45, lookAt: [0.42, 1.18, 0], elevation: 14, azimuth: 0, width: 800, height: 680 };

const SETS = {
  icons: Object.fromEntries(Object.entries(ICONS).map(([name, make]) => [name, () => shoot(make(), { ...VIEWS[name], ground: false, pad: 0.015 })])),
  dishes: Object.fromEntries(
    DISHES.map(([kind, a, b]) => [dishName(kind, a, b), () => shoot(dish(kind, a, b), kind === "glass" ? GLASS : PLATE)]),
  ),
  scenes: {
    table: () => shoot(table(), { width: 960, azimuth: 30, elevation: 40, shadow: 0.16 }),
    wok: () => shoot(wok(), { ...WOK, shadow: 0.35 }),
    "wok-toss": () => shoot(wokToss(), { ...WOK, ground: false }),
    turntable: () => shoot(turntable(), { width: 1000, frame: 3.02, lookAt: [0, 0.3, 0], elevation: 90, azimuth: 0, ground: false, light: 0.9 }),
  },
};

export const list = () => Object.fromEntries(Object.entries(SETS).map(([set, entries]) => [set, Object.keys(entries)]));
export const draw = (set, name) => SETS[set][name]();
