/**
 * Типы, повторяющие сетевые контракты GrandGame Server (версия протокола 1.0).
 * Имена полей соответствуют camelCase-сериализации ASP.NET Core.
 */

/** Способ управления цивилизацией. */
export type CivControl = 'human' | 'script' | 'llm';

/** Описание цивилизации при создании игры. */
export interface CivSeedBody {
  /** Отображаемое имя цивилизации. */
  name: string;
  /** Способ управления. */
  control: CivControl;
}

/** Тело запроса на создание игры. */
export interface CreateGameBody {
  /** Сид генерации карты; если не задан — выбирается сервером. */
  seed?: number;
  /** Ширина карты в гексах (для генерации). */
  width?: number;
  /** Высота карты в гексах (для генерации). */
  height?: number;
  /** Использовать фиксированную отладочную карту 6×6. */
  fixedMap: boolean;
  /** Цивилизации-участники; минимум две. */
  civilizations: CivSeedBody[];
}

/** Краткое описание цивилизации для панелей клиента. */
export interface GameCivDto {
  id: string;
  name: string;
  control: 'human' | 'script' | 'llm';
}

/** Ответ на успешное создание игровой сессии. */
export interface CreatedGameResponse {
  protocolVersion: string;
  requestId: string;
  /** Идентификатор созданной игры. */
  gameId: string;
  /** Сид, фактически использованный при генерации карты. */
  seedUsed: number;
  /** Цивилизации в порядке хода. */
  civilizations: GameCivDto[];
}

/** Юнит в проекции мира. */
export interface CivViewUnitDto {
  unitId: string;
  ownerCivId: string;
  unitClass: string;
  /** Остаток очков движения в текущем ходу. */
  currentMovePoints: number;
  /** Максимальные очки движения за ход. */
  maxMovePoints: number;
}

/** Тайл в проекции мира; unknown-тайлы с сервера не приходят вообще. */
export interface CivViewTileDto {
  tileId: string;
  q: number;
  r: number;
  terrain: string;
  status: 'explored' | 'visible';
  unit: CivViewUnitDto | null;
}

/** Границы карты в осевых координатах: для белой обводки внешних рёбер и стабильного viewBox. */
export interface AxialBounds {
  minQ: number;
  maxQ: number;
  minR: number;
  maxR: number;
}

/** Видимая проекция мира для цивилизации (CivView). */
export interface CivViewResponse {
  protocolVersion: string;
  requestId: string;
  gameId: string;
  turnNumber: number;
  activeCivId: string;
  /** Границы карты; не раскрывают содержимое тайлов. */
  bounds: AxialBounds;
  tiles: CivViewTileDto[];
}

/** Достижимый тайл со стоимостью пути. */
export interface ReachableTileDto {
  tileId: string;
  q: number;
  r: number;
  cost: number;
}

/** Ответ со списком достижимых юнитом тайлов. */
export interface ReachableResponse {
  protocolVersion: string;
  requestId: string;
  unitId: string;
  tiles: ReachableTileDto[];
}

/** Детали выполненного перемещения юнита. */
export interface MoveOutcomeDto {
  unitId: string;
  fromTileId: string;
  toTileId: string;
  spentMovePoints: number;
}

/** Структурированный ответ на приказ; accepted=false означает отклонение с кодом ошибки. */
export interface OrderResponse {
  protocolVersion: string;
  requestId: string;
  accepted: boolean;
  errorCode: string | null;
  message: string;
  outcome: MoveOutcomeDto | null;
}

/** Тело запроса с приказом. */
export interface SubmitOrderBody {
  civId: string;
  /** Тип приказа: "move_unit" или "end_turn". */
  type: 'move_unit' | 'end_turn';
  unitId?: string;
  targetTileId?: string;
}
