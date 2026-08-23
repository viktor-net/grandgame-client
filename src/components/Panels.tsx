import type { CivViewUnitDto, GameCivDto, ReachableTileDto } from '../types';

/** Русские названия типов ландшафта; ключи совпадают с enum TerrainType на сервере. */
export const TERRAIN_LABELS: Record<string, string> = {
  Plains: 'Равнина',
  Desert: 'Пустыня',
  Forest: 'Лес',
  Hills: 'Холмы',
  Mountains: 'Горы',
  Water: 'Вода',
};

/**
 * Свойства панели цивилизаций.
 */
interface CivListProps {
  /** Все цивилизации игры. */
  civs: GameCivDto[];
  /** Цивилизация, от лица которой сейчас работает клиент. */
  activeCivId: string;
  /** Цивилизация, чей сейчас ход; null, если игра не создана. */
  turnCivId: string | null;
  /** Обработчик выбора цивилизации. */
  onSelect: (civId: string) => void;
}

/** Подписи способов управления для показа в бейдже. */
const CONTROL_LABELS: Record<GameCivDto['control'], string> = {
  human: 'человек',
  script: 'скрипт',
  llm: 'LLM',
};

/**
 * Панель слева со списком цивилизаций. Клик переключает клиента
 * на выбранную цивилизацию: обзор и управление меняются на её данные.
 * @param props Свойства компонента.
 */
export function CivList({ civs, activeCivId, turnCivId, onSelect }: CivListProps) {
  return (
    <div className="civ-list">
      {civs.map((civ) => (
        <button
          key={civ.id}
          className={`civ-row ${civ.id === activeCivId ? 'active' : ''}`}
          onClick={() => onSelect(civ.id)}
        >
          <span className="civ-name">{civ.name}</span>
          <span className={`badge badge-${civ.control}`}>{CONTROL_LABELS[civ.control]}</span>
          {turnCivId === civ.id && <span className="turn-mark">ход</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Свойства панели юнита.
 */
interface UnitPanelProps {
  /** Инспектируемый юнит; null, если ничего не выбрано. */
  unit: CivViewUnitDto | null;
  /** Принадлежит ли юнит активной цивилизации (иначе — только просмотр). */
  isOwn: boolean;
}

/**
 * Панель статистики юнита: класс, владелец и очки движения за ход.
 * Показывается и для своих, и для чужих видимых юнитов.
 * @param props Свойства компонента.
 */
export function UnitPanel({ unit, isOwn }: UnitPanelProps) {
  if (!unit) {
    return <p className="muted">Юнит не выбран. Кликните по гексу с юнитом.</p>;
  }

  return (
    <table className="unit-table">
      <tbody>
        <tr>
          <th>Класс</th>
          <td>{unit.unitClass}</td>
        </tr>
        <tr>
          <th>Владелец</th>
          <td>{unit.ownerCivId}</td>
        </tr>
        <tr>
          <th>Очки хода</th>
          <td>
            {unit.currentMovePoints} / {unit.maxMovePoints}
          </td>
        </tr>
        <tr>
          <th>Режим</th>
          <td>{isOwn ? 'управление' : 'только просмотр'}</td>
        </tr>
      </tbody>
    </table>
  );
}

/**
 * Свойства панели достижимых тайлов.
 */
interface ReachablePanelProps {
  /** Достижимые тайлы со стоимостью пути. */
  tiles: ReachableTileDto[];
  /** Обработчик выбора тайла из списка (отправляет приказ на перемещение). */
  onPick: (tileId: string) => void;
}

/**
 * Панель стоимости переходов для выбранного юнита:
 * каждый достижимый тайл и цена пути в очках движения.
 * @param props Свойства компонента.
 */
export function ReachablePanel({ tiles, onPick }: ReachablePanelProps) {
  if (tiles.length === 0) {
    return <p className="muted">Нет доступных переходов: очки движения исчерпаны.</p>;
  }

  return (
    <ul className="reach-list">
      {tiles.map((tile) => (
        <li key={tile.tileId}>
          <button className="reach-row" onClick={() => onPick(tile.tileId)}>
            <span>{tile.tileId}</span>
            <span className="cost">{tile.cost} очк.</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
