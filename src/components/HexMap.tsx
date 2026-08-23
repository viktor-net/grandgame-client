import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { axialToPixel, hexPoints, HEX_SIZE } from '../hex';
import type { AxialBounds, CivViewResponse, CivViewTileDto } from '../types';

/** Цвет заливки по типу ландшафта; ключи совпадают с enum TerrainType на сервере. */
const TERRAIN_COLORS: Record<string, string> = {
  Plains: '#8fce6a',
  Desert: '#e7d492',
  Forest: '#4e9a51',
  Hills: '#c2a95d',
  Mountains: '#9b9b9b',
  Water: '#5b9bd5',
};

/** Осевые смещения шести соседей по часовой стрелке, начиная с востока. */
const NEIGHBOR_DELTAS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

/** Пары индексов вершин гекса, образующие ребро к соседу с тем же индексом. */
const EDGE_CORNERS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 0],
];

/** Порог смещения курсора в пикселях экрана, после которого клик считается перетаскиванием. */
const DRAG_THRESHOLD_PX = 5;

/**
 * Возвращает экранные координаты вершины гекса по её индексу (pointy-top).
 * @param cx X центра гекса.
 * @param cy Y центра гекса.
 * @param index Индекс вершины от 0 до 5.
 */
function cornerPixel(cx: number, cy: number, index: number): { x: number; y: number } {
  const angle = (Math.PI / 180) * (60 * index - 30);
  return { x: cx + HEX_SIZE * Math.cos(angle), y: cy + HEX_SIZE * Math.sin(angle) };
}

/**
 * Вычисляет стабильный viewBox по границам карты: он не зависит от того,
 * сколько тайлов открыто туманом войны, поэтому карта не «дёргается»
 * при перемещении юнита и открытии новых тайлов.
 * @param bounds Границы карты от сервера.
 */
function useStableViewBox(bounds: AxialBounds): { x: number; y: number; w: number; h: number } {
  return useMemo(() => {
    const corners = [
      axialToPixel(bounds.minQ, bounds.minR),
      axialToPixel(bounds.maxQ, bounds.minR),
      axialToPixel(bounds.maxQ, bounds.maxR),
      axialToPixel(bounds.minQ, bounds.maxR),
    ];
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    const pad = HEX_SIZE * 2;

    return {
      x: Math.min(...xs) - pad,
      y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + pad * 2,
      h: Math.max(...ys) - Math.min(...ys) + pad * 2,
    };
  }, [bounds.minQ, bounds.maxQ, bounds.minR, bounds.maxR]);
}

/**
 * Свойства компонента гексагональной карты.
 */
interface HexMapProps {
  /** Видимая проекция мира, полученная от сервера. */
  view: CivViewResponse;
  /** Идентификатор цивилизации игрока за данным клиентом. */
  myCivId: string;
  /** Словарь достижимых тайлов: tileId -> стоимость пути. */
  reachable: Map<string, number>;
  /** Идентификатор выбранного юнита или null. */
  selectedUnitId: string | null;
  /** Обработчик клика по тайлу (выбор юнита, инспекция, приказ на перемещение). */
  onTileClick: (tile: CivViewTileDto) => void;
}

/**
 * Отрисовывает гексагональную карту на весь контейнер. Карту можно тащить
 * мышью: перетаскивание отличается от клика порогом смещения, поэтому
 * выбор юнитов и приказы на перемещение работают как раньше. Белым выделены
 * внешние рёбра крайних тайлов — сторона, где заканчивается карта.
 * @param props Свойства компонента.
 */
export function HexMap({ view, myCivId, reachable, selectedUnitId, onTileClick }: HexMapProps) {
  const viewBox = useStableViewBox(view.bounds);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const panStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);
  const draggedRef = useRef(false);

  /**
   * Запоминает точку старта перетаскивания. Сам сдвиг начнётся только после
   * преодоления порога — обычный клик по тайлу остаётся кликом.
   * @param e Событие нажатия кнопки мыши на карте.
   */
  function handlePointerDown(e: ReactPointerEvent<SVGSVGElement>): void {
    if (e.button !== 0) {
      return;
    }

    panStartRef.current = { px: e.clientX, py: e.clientY, ox: pan.x, oy: pan.y };
    draggedRef.current = false;
  }

  useEffect(() => {
    /**
     * Сдвигает карту вслед за курсором после преодоления порога перетаскивания.
     * @param e Событие перемещения мыши в координатах окна.
     */
    function handleMove(e: globalThis.PointerEvent): void {
      const start = panStartRef.current;

      if (!start) {
        return;
      }

      const dx = e.clientX - start.px;
      const dy = e.clientY - start.py;

      if (!draggedRef.current && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
        return;
      }

      draggedRef.current = true;
      setIsDragging(true);

      const rect = svgRef.current?.getBoundingClientRect();

      if (!rect) {
        return;
      }

      setPan({
        x: start.ox + dx * (viewBox.w / rect.width),
        y: start.oy + dy * (viewBox.h / rect.height),
      });
    }

    /** Завершает перетаскивание; флаг draggedRef глушит следующий клик по тайлу. */
    function handleUp(): void {
      panStartRef.current = null;
      setIsDragging(false);
    }

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [viewBox]);

  /**
   * Передаёт клик по тайлу в игру, кроме случая, когда этот «клик» —
   * завершение перетаскивания карты.
   * @param tile Тайл, по которому кликнули.
   */
  function handleTileClick(tile: CivViewTileDto): void {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }

    onTileClick(tile);
  }

  return (
    <svg
      ref={svgRef}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
      className="map-svg"
      style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
      onPointerDown={handlePointerDown}
    >
      <g transform={`translate(${pan.x}, ${pan.y})`}>
        {view.tiles.map((tile) => {
          const { x, y } = axialToPixel(tile.q, tile.r);
          const cost = reachable.get(tile.tileId);
          const isReachable = cost !== undefined && tile.status === 'visible';

          return (
            <g key={tile.tileId} onClick={() => handleTileClick(tile)}>
              <polygon
                points={hexPoints(x, y)}
                fill={TERRAIN_COLORS[tile.terrain] ?? '#cccccc'}
                fillOpacity={tile.status === 'explored' ? 0.35 : 1}
                stroke="#12161d"
                strokeWidth={2}
              />
              {isReachable && (
                <>
                  <polygon points={hexPoints(x, y)} fill="none" stroke="#ffe066" strokeWidth={3} pointerEvents="none" />
                  <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fill="#222" fontWeight="bold" pointerEvents="none">
                    {cost}
                  </text>
                </>
              )}
              {tile.unit && (
                <>
                  <circle
                    cx={x}
                    cy={y}
                    r={HEX_SIZE / 2.4}
                    fill={tile.unit.ownerCivId === myCivId ? '#2456c4' : '#c4342a'}
                    stroke={selectedUnitId === tile.unit.unitId ? '#ffffff' : 'none'}
                    strokeWidth={3}
                    pointerEvents="none"
                  />
                  <text x={x} y={y + 5} textAnchor="middle" fontSize={13} fill="#fff" fontWeight="bold" pointerEvents="none">
                    {tile.unit.unitClass[0].toUpperCase()}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {view.tiles.flatMap((tile) =>
          NEIGHBOR_DELTAS.map(([dq, dr], i) => {
            const nq = tile.q + dq;
            const nr = tile.r + dr;
            const isMapEdge =
              nq < view.bounds.minQ || nq > view.bounds.maxQ || nr < view.bounds.minR || nr > view.bounds.maxR;

            if (!isMapEdge) {
              return null;
            }

            const { x, y } = axialToPixel(tile.q, tile.r);
            const a = cornerPixel(x, y, EDGE_CORNERS[i][0]);
            const b = cornerPixel(x, y, EDGE_CORNERS[i][1]);

            return (
              <line
                key={`edge-${tile.tileId}-${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#ffffff"
                strokeWidth={3}
                strokeLinecap="round"
                pointerEvents="none"
              />
            );
          }),
        )}
      </g>
    </svg>
  );
}
