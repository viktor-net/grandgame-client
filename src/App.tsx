import { useState } from 'react';
import './App.css';
import { createGame, fetchReachable, fetchView, sendOrder } from './api';
import { HexMap } from './components/HexMap';
import { CivList, ReachablePanel, TERRAIN_LABELS, UnitPanel } from './components/Panels';
import type { CivViewResponse, CivViewTileDto, CivViewUnitDto, GameCivDto, ReachableTileDto } from './types';

/** Цивилизация, выбираемая по умолчанию после создания игры. */
const DEFAULT_CIV_ID = 'civ_1';

/**
 * Главный экран отладочного клиента: полноэкранная карта с перетаскиванием
 * мышью, плавающие панели поверх неё (цивилизации, юнит, переходы).
 * Клиент видит мир и управляет юнитами только активной цивилизации;
 * чужие видимые юниты доступны в режиме просмотра статистики.
 */
export default function App() {
  const [gameId, setGameId] = useState<string | null>(null);
  const [civs, setCivs] = useState<GameCivDto[]>([]);
  const [activeCivId, setActiveCivId] = useState<string>(DEFAULT_CIV_ID);
  const [view, setView] = useState<CivViewResponse | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [reachable, setReachable] = useState<Map<string, number>>(new Map());
  const [inspectedUnit, setInspectedUnit] = useState<CivViewUnitDto | null>(null);
  const [inspectedTile, setInspectedTile] = useState<CivViewTileDto | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  /**
   * Полностью снимает фокус: выбранный юнит, инспект чужого юнита,
   * подсветку переходов и данные последнего кликнутого тайла.
   */
  function clearFocus(): void {
    setSelectedUnitId(null);
    setInspectedUnit(null);
    setInspectedTile(null);
    setReachable(new Map());
  }

  /**
   * Загружает проекцию мира для указанной цивилизации.
   * @param civId Цивилизация, от лица которой запрашивается обзор.
   */
  async function loadView(civId: string): Promise<void> {
    if (!gameId) {
      return;
    }

    setView(await fetchView(gameId, civId));
    clearFocus();
  }

  /**
   * Обновляет проекцию мира, сохраняя фокус на выбранном юните:
   * подсветка и стоимость переходов пересчитываются для его новой позиции.
   * Если юнит больше не виден, фокус снимается.
   */
  async function reloadKeepingFocus(): Promise<void> {
    if (!gameId) {
      return;
    }

    const fresh = await fetchView(gameId, activeCivId);
    setView(fresh);

    const stillVisible = selectedUnitId !== null
      && fresh.tiles.some((t) => t.unit?.unitId === selectedUnitId && t.unit.ownerCivId === activeCivId);

    if (stillVisible && selectedUnitId) {
      setSelectedUnitId(selectedUnitId);
      setInspectedUnit(null);

      const data = await fetchReachable(gameId, activeCivId, selectedUnitId);
      setReachable(new Map(data.tiles.map((t) => [t.tileId, t.cost])));
      return;
    }

    clearFocus();
  }

  /**
   * Создаёт игру на фиксированной карте: человек + LLM-цивилизация.
   */
  async function handleCreateGame(): Promise<void> {
    setError('');
    setNotice('');

    try {
      const created = await createGame({
        fixedMap: true,
        civilizations: [
          { name: 'Игрок', control: 'human' },
          { name: 'ИИ-Рим', control: 'llm' },
        ],
      });

      setGameId(created.gameId);
      setCivs(created.civilizations);
      setActiveCivId(created.civilizations[0]?.id ?? DEFAULT_CIV_ID);

      const firstView = await fetchView(created.gameId, created.civilizations[0]?.id ?? DEFAULT_CIV_ID);
      setView(firstView);
      clearFocus();
      setNotice(`Игра создана, сид карты: ${created.seedUsed}.`);
    } catch (e) {
      setError(`Не удалось создать игру: ${(e as Error).message}`);
    }
  }

  /**
   * Переключает клиента на другую цивилизацию: новый обзор с её туманом
   * войны; управление переходит к её юнитам. Повторный клик не сбрасывает выбор.
   * @param civId Идентификатор выбранной цивилизации.
   */
  async function handleSelectCiv(civId: string): Promise<void> {
    if (civId === activeCivId) {
      return;
    }

    setActiveCivId(civId);
    setNotice(`Обзор переключён на ${civId}.`);

    try {
      await loadView(civId);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /**
   * Выбирает своего юнита и загружает достижимые тайлы со стоимостью пути.
   * @param unit Юнит для выбора.
   */
  async function selectOwnUnit(unit: CivViewUnitDto): Promise<void> {
    if (!gameId) {
      return;
    }

    setSelectedUnitId(unit.unitId);
    setInspectedUnit(null);

    const data = await fetchReachable(gameId, activeCivId, unit.unitId);
    setReachable(new Map(data.tiles.map((t) => [t.tileId, t.cost])));
  }

  /**
   * Отправляет приказ на перемещение выбранного юнита в целевой тайл.
   * @param tileId Идентификатор тайла назначения.
   */
  async function performMove(tileId: string): Promise<void> {
    if (!gameId || !selectedUnitId) {
      return;
    }

    const result = await sendOrder(gameId, {
      civId: activeCivId,
      type: 'move_unit',
      unitId: selectedUnitId,
      targetTileId: tileId,
    });

    if (result.accepted) {
      setNotice(result.message);
    } else {
      setError(`Приказ отклонён [${result.errorCode}]: ${result.message}`);
    }

    await reloadKeepingFocus();
  }

  /**
   * Обработка клика по тайлу карты:
   * свой юнит — выбрать/снять фокус повторным кликом; чужой юнит — показать
   * его статистику без управления; достижимый тайл — приказ на перемещение;
   * пустой или недостижимый тайл — снять фокус.
   * @param tile Тайл, по которому кликнули.
   */
  async function handleTileClick(tile: CivViewTileDto): Promise<void> {
    if (!gameId || !view) {
      return;
    }

    setError('');
    setInspectedTile(tile);
    const unit = tile.unit;

    if (unit && unit.ownerCivId === activeCivId && view.activeCivId === activeCivId) {
      if (selectedUnitId === unit.unitId) {
        clearFocus();
        return;
      }

      await selectOwnUnit(unit);
      return;
    }

    if (unit) {
      setSelectedUnitId(null);
      setReachable(new Map());
      setInspectedUnit(unit);
      return;
    }

    if (selectedUnitId && reachable.has(tile.tileId)) {
      await performMove(tile.tileId);
      return;
    }

    clearFocus();
  }

  /**
   * Завершает ход активной цивилизации; сервер передаёт ход следующей.
   * Фокус на выбранном юните сохраняется.
   */
  async function handleEndTurn(): Promise<void> {
    if (!gameId) {
      return;
    }

    setError('');

    try {
      const result = await sendOrder(gameId, { civId: activeCivId, type: 'end_turn' });

      if (result.accepted) {
        setNotice(result.message);
      } else {
        setError(`Приказ отклонён [${result.errorCode}]: ${result.message}`);
      }

      await reloadKeepingFocus();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Юнит, чья статистика показана в панели: свой выбранный или чужой инспектируемый. */
  const shownUnit =
    inspectedUnit ??
    view?.tiles.find((t) => t.unit?.unitId === selectedUnitId)?.unit ??
    null;

  /** Список достижимых тайлов, отсортированный по стоимости пути. */
  const reachableTiles: ReachableTileDto[] = view
    ? [...reachable.entries()]
        .map(([tileId, cost]) => {
          const tile = view.tiles.find((t) => t.tileId === tileId);
          return tile ? { tileId, q: tile.q, r: tile.r, cost } : null;
        })
        .filter((t): t is ReachableTileDto => t !== null)
        .sort((a, b) => a.cost - b.cost || a.tileId.localeCompare(b.tileId))
    : [];

  const isMyTurn = view?.activeCivId === activeCivId;

  return (
    <div className="layout">
      <div className="map-layer">
        {view ? (
          <HexMap
            view={view}
            myCivId={activeCivId}
            reachable={reachable}
            selectedUnitId={selectedUnitId}
            onTileClick={handleTileClick}
          />
        ) : (
          <div className="map-empty">
            <p className="hint">Создайте игру, чтобы получить карту от сервера.</p>
          </div>
        )}
      </div>

      <header className="toolbar">
        <strong>GrandGame</strong>
        <button onClick={handleCreateGame}>Новая игра</button>
        {gameId && (
          <>
            <button onClick={() => loadView(activeCivId)}>Обновить</button>
            <button onClick={handleEndTurn} disabled={!isMyTurn}>
              Завершить ход за {activeCivId}
            </button>
          </>
        )}
        {view && (
          <span className="status">
            Ход: {view.turnNumber} · обзор: {activeCivId} · ходит: {view.activeCivId}
          </span>
        )}
      </header>

      {error && <div className="banner error">{error}</div>}
      {notice && !error && <div className="banner info">{notice}</div>}

      <div className="side-stack">
        <section className="panel">
          <h2>Цивилизации</h2>
          <CivList
            civs={civs}
            activeCivId={activeCivId}
            turnCivId={view?.activeCivId ?? null}
            onSelect={handleSelectCiv}
          />
        </section>

        {(inspectedTile || shownUnit) && (
          <section className="panel">
            <h2>{inspectedUnit ? 'Чужой юнит' : 'Выбрано'}</h2>
            {inspectedTile && (
              <p className="tile-info">
                Тайл {inspectedTile.tileId} · {TERRAIN_LABELS[inspectedTile.terrain] ?? inspectedTile.terrain}
                {inspectedTile.status === 'explored' ? ' · не виден сейчас' : ''}
              </p>
            )}
            <UnitPanel unit={shownUnit} isOwn={shownUnit?.ownerCivId === activeCivId} />
          </section>
        )}

        {selectedUnitId && !inspectedUnit && (
          <section className="panel">
            <h2>Переходы</h2>
            <ReachablePanel tiles={reachableTiles} onPick={performMove} />
          </section>
        )}
      </div>
    </div>
  );
}
