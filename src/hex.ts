/** Размер гекса (радиус описанной окружности) в пикселях SVG. */
export const HEX_SIZE = 30;

/** Отступ карты от краёв SVG в пикселях. */
export const MAP_MARGIN = 40;

/**
 * Переводит осевые координаты гекса в пиксельные (ориентация pointy-top).
 * @param q Координата по оси q.
 * @param r Координата по оси r.
 * @returns Центр гекса на SVG-полотне.
 */
export function axialToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_SIZE * Math.sqrt(3) * (q + r / 2),
    y: HEX_SIZE * 1.5 * r,
  };
}

/**
 * Строит строку вершин правильного шестиугольника для SVG polygon.
 * @param cx X центра гекса.
 * @param cy Y центра гекса.
 * @returns Значение атрибута points, например "x1,y1 x2,y2 ...".
 */
export function hexPoints(cx: number, cy: number): string {
  const corners: string[] = [];

  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    corners.push(`${(cx + HEX_SIZE * Math.cos(angle)).toFixed(2)},${(cy + HEX_SIZE * Math.sin(angle)).toFixed(2)}`);
  }

  return corners.join(' ');
}
