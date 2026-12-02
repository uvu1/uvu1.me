// A tile uses grid-cell units, measured from its bottom-left corner in both renderers.
export const tileColumns = 12;
export const tileRows = 4;
export const palette = ['#94c9e0', '#aed9e8', '#82bad8'];
export const solidColor = '#aecee1';

export function createTile(seed: number) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return Array.from({ length: tileColumns * tileRows }, (_, i) => {
    const variant = random();
    const solid = variant < .2;
    const polygon = variant < .65;
    const sides = polygon ? 3 + Math.floor(random() * 6) : 32;
    const sweep = polygon ? 2 * Math.PI : (.6 + random() * 1.4) * Math.PI;
    const radius = .17 + random() * .07;
    const points: [number, number][] = [];
    for (let n = 0; n < (polygon ? sides : sides + 1); n++) {
      const angle = sweep * (n + (polygon ? (random() - .5) * .4 : 0)) / sides;
      const r = polygon ? .14 + random() * .11 : radius;
      points.push([r * Math.cos(angle), r * Math.sin(angle)]);
    }
    if (!polygon) {
      if (variant < .85) {
        const inner = .64 + random() * .26;
        points.push(...points.slice().reverse().map(([x, y]): [number, number] => [x * inner, y * inner]));
      } else points.push([0, 0]);
    }
    return {
      points, solid, depth: .1 + random() * .12,
      color: solid ? solidColor : palette[Math.floor(random() * palette.length)],
      scale: .8 + random() * .4, phase: random() * 2 * Math.PI,
      x: .45 + (Math.floor(i / tileColumns) % 2) * .4 + (random() - .5) * .2,
      amplitude: .09 + random() * .04,
    };
  });
}
