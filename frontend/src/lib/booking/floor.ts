/**
 * Places each table in its own square of the floor plan. Two tables given the
 * same square are kept apart: the second takes the next free one.
 */
export function placeTables<T extends { x: number; y: number }>(tables: T[], columns = 4): (T & { x: number; y: number })[] {
  const taken = new Set<string>();
  return tables.map((table) => {
    let { x, y } = table;
    while (taken.has(`${x}:${y}`)) {
      x += 1;
      if (x > columns) {
        x = 1;
        y += 1;
      }
    }
    taken.add(`${x}:${y}`);
    return { ...table, x, y };
  });
}
