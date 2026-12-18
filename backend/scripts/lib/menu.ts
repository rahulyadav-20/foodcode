/**
 * The restaurant's menu, typed from the owner's printed menu card. Names are
 * spelled as printed. Prices are whole rupees and include taxes.
 */

type Row = [name: string, half: number, full: number, drawing: string];

const SECTIONS: { category: string; diet: "veg" | "non_veg"; dishes: Row[] }[] = [
  {
    category: "Veg Soup",
    diet: "veg",
    dishes: [
      ["Veg Manchow Soup", 50, 90, "soup-brown"],
      ["Veg Hot & Sour Soup", 50, 90, "soup-red"],
    ],
  },
  {
    category: "Non-Veg Soup",
    diet: "non_veg",
    dishes: [
      ["Chicken Manchow Soup", 60, 100, "soup-brown"],
      ["Chicken Hot & Sour Soup", 60, 100, "soup-red"],
      ["Chicken Noodles Soup", 60, 100, "soup-gold"],
      ["Chicken Clear Soup", 60, 100, "soup-gold"],
    ],
  },
  {
    category: "Veg Starters",
    diet: "veg",
    dishes: [
      ["Veg Manchurian Dry", 90, 150, "dry-brown"],
      ["Veg Crispy", 100, 160, "dry-gold"],
      ["Soyabin Chilly", 100, 160, "dry-red"],
      ["Paneer Chilly", 110, 170, "dry-paneer"],
      ["Paneer Chilly Gravy", 120, 180, "soup-red"],
    ],
  },
  {
    category: "Non-Veg Starters",
    diet: "non_veg",
    dishes: [
      ["Chicken Chilly Dry", 100, 170, "dry-red"],
      ["Chicken Manchurian Dry", 100, 170, "dry-brown"],
      ["Chicken 65 Dry", 100, 170, "dry-red"],
      ["Chicken Crispy", 110, 180, "dry-gold"],
      ["Chicken Schezwan Dry", 110, 180, "dry-red"],
      ["Chicken Lemon Dry", 110, 180, "dry-gold"],
      ["Chicken Lollipop", 120, 190, "dry-red"],
    ],
  },
  {
    category: "Veg Rice",
    diet: "veg",
    dishes: [
      ["Veg Fried Rice", 70, 120, "rice-veg"],
      ["Veg Schezwan Rice", 80, 130, "rice-schezwan"],
      ["Paneer Fried Rice", 100, 150, "rice-paneer"],
      ["Paneer Schezwan Rice", 110, 170, "rice-schezwan"],
      ["Veg Tripple Rice", 110, 170, "rice-veg"],
      ["Veg Manchurian Rice", 120, 170, "rice-brown"],
      ["Veg Schezwan Tripple Rice", 120, 180, "rice-schezwan"],
      ["Paneer Tripple Rice", 120, 180, "rice-paneer"],
    ],
  },
  {
    category: "Non-Veg Rice",
    diet: "non_veg",
    dishes: [
      ["Chicken Fried Rice", 80, 130, "rice-brown"],
      ["Chicken Schezwan Rice", 90, 140, "rice-schezwan"],
      ["Egg Fried Rice", 90, 150, "rice-egg"],
      ["Chicken Garlic Rice", 100, 160, "rice-brown"],
      ["Egg Schezwan Rice", 100, 170, "rice-schezwan"],
      ["Chicken Tripple Rice", 120, 180, "rice-brown"],
      ["Chicken Schezwan Tripple Rice", 130, 200, "rice-schezwan"],
      ["Egg Trippel Rice", 130, 200, "rice-egg"],
      ["Chicken Manchurian Rice", 140, 220, "rice-brown"],
    ],
  },
  {
    category: "Veg Noodles",
    diet: "veg",
    dishes: [
      ["Veg Hakka Noodles", 80, 130, "noodles-veg"],
      ["Veg Schezwan Hakka Noodles", 90, 140, "noodles-schezwan"],
      ["Veg Manchurian Hakka Noodles", 100, 150, "noodles-brown"],
      ["Paneer Noodles", 120, 170, "noodles-paneer"],
      ["Veg Tripple Noodles", 120, 170, "noodles-veg"],
    ],
  },
  {
    category: "Non-Veg Noodles",
    diet: "non_veg",
    dishes: [
      ["Chicken Hakka Noodles", 90, 150, "noodles-brown"],
      ["Egg Hakka Noodles", 90, 150, "noodles-egg"],
      ["Chicken Schezwan Hakka Noodles", 100, 160, "noodles-schezwan"],
      ["Chicken Garlic Noodles", 100, 160, "noodles-brown"],
      ["Egg Schezwan Hakka Noodles", 100, 160, "noodles-schezwan"],
      ["Egg Tripple Noodles", 130, 200, "noodles-egg"],
      ["Chicken Tripple Noodles", 140, 220, "noodles-brown"],
    ],
  },
];

/** Plate drawings: the shape, the main colour and the garnish colour. */
const DRAWINGS: Record<string, { kind: string; a: string; b: string }> = {
  "soup-brown": { kind: "bowl", a: "#8a5524", b: "#3f8f3a" },
  "soup-red": { kind: "bowl", a: "#b84a1c", b: "#3f8f3a" },
  "soup-gold": { kind: "bowl", a: "#d9a84a", b: "#3f8f3a" },
  "dry-brown": { kind: "dry", a: "#8a3f1b", b: "#3f8f3a" },
  "dry-red": { kind: "dry", a: "#b53a1e", b: "#3f8f3a" },
  "dry-gold": { kind: "dry", a: "#d9912b", b: "#3f8f3a" },
  "dry-paneer": { kind: "dry", a: "#efc98a", b: "#c0391b" },
  "rice-veg": { kind: "rice", a: "#5e9e3c", b: "#c8471f" },
  "rice-schezwan": { kind: "rice", a: "#c0391b", b: "#3f8f3a" },
  "rice-paneer": { kind: "rice", a: "#f6e3bd", b: "#c8471f" },
  "rice-brown": { kind: "rice", a: "#a8561f", b: "#8a3f1b" },
  "rice-egg": { kind: "rice", a: "#ffd03b", b: "#fff3d0" },
  "noodles-veg": { kind: "noodles", a: "#e8b54a", b: "#5e9e3c" },
  "noodles-schezwan": { kind: "noodles", a: "#d9702b", b: "#c0391b" },
  "noodles-brown": { kind: "noodles", a: "#d99a3b", b: "#8a3f1b" },
  "noodles-paneer": { kind: "noodles", a: "#e8b54a", b: "#f6e3bd" },
  "noodles-egg": { kind: "noodles", a: "#eab044", b: "#ffd03b" },
};

const slugify = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const paise = (rupees: number) => rupees * 100;

export const MENU = {
  categories: SECTIONS.map((section, i) => ({
    slug: slugify(section.category),
    name: section.category,
    sort_order: (i + 1) * 10,
  })),
  dishes: SECTIONS.flatMap((section, i) =>
    section.dishes.map(([name, half, full, drawing], j) => ({
      category: slugify(section.category),
      slug: slugify(name),
      name,
      diet: section.diet,
      // The dish price is the full plate. "Half" is stored as a size.
      price_paise: paise(full),
      half_paise: paise(half),
      art: DRAWINGS[drawing],
      sort_order: (i + 1) * 100 + j,
    })),
  ),
};
