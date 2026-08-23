import { axialToPixel, hexPoints, HEX_SIZE, MAP_MARGIN } from '../hex';
import type { CivViewResponse, CivViewTileDto } from '../types';

/** Цвет заливки по типу ландшафта; ключи совпадают с enum TerrainType на сервере. */
const TERRAIN_COLORS: Record<string, string> = {
  Plains: '#8fce6a',
  Desert: '#e7d492',
  Forest: '#4e9a51',
  Hills: '#c2a95d',
  Mountains: '#9b9b9b',
  Water: '#5b9bd5',
};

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
  /** Обработчик клика по тайлу (выбор юнита или приказ на перемещение). */
  onTileClick: (tile: CivViewTileDto) => void;
}

/**
 * Отрисовывает гексагональную карту в SVG с учётом тумана войны:
 * исследованные тайлы приглушены и не показывают чужие юниты —
 * сервер их уже скрыл в проекции CivView.
 * @param props Свойства компонента.
 */
export function HexMap({ view, myCivId, reachable, selectedUnitId, onTileClick }: HexMapProps) {
  const pixels = view.tiles.map((tile) => ({ tile, ...axialToPixel(tile.q, tile.r) }));
  const minX = Math.min(...pixels.map((p) => p.x)) - MAP_MARGIN;
  const minY = Math.min(...pixels.map((p) => p.y)) - MAP_MARGIN;
  const maxX = Math.max(...pixels.map((p) => p.x)) + MAP_MARGIN;
  const maxY = Math.max(...pixels.map((p) => p.y)) + MAP_MARGIN;

  return (
    <svg
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      style={{ width: '100%', maxHeight: '70vh', background: '#1c2430', borderRadius: 12 }}
    >
      {pixels.map(({ tile, x, y }) => {
        const cost = reachable.get(tile.tileId);
        const isReachable = cost !== undefined && tile.status === 'visible';

        return (
          <g key={tile.tileId} onClick={() => onTileClick(tile)} style={{ cursor: 'pointer' }}>
            <polygon
              points={hexPoints(x, y)}
              fill={TERRAIN_COLORS[tile.terrain] ?? '#cccccc'}
              fillOpacity={tile.status === 'explored' ? 0.35 : 1}
              stroke={cost !== undefined ? '#ffe066' : '#1c2430'}
              strokeWidth={isReachable ? 3 : 2}
            />
            {isReachable && (
              <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fill="#222" fontWeight="bold">
                {cost}
              </text>
            )}
            {tile.unit && (
              <circle
                cx={x}
                cy={y}
                r={HEX_SIZE / 2.4}
                fill={tile.unit.ownerCivId === myCivId ? '#2456c4' : '#c4342a'}
                stroke={selectedUnitId === tile.unit.unitId ? '#ffffff' : 'none'}
                strokeWidth={3}
              />
            )}
            {tile.unit && (
              <text x={x} y={y + 5} textAnchor="middle" fontSize={13} fill="#fff">
                {tile.unit.unitClass[0].toUpperCase()}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
