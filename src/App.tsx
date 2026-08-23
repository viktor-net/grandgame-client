import { useState } from 'react';
import './App.css';
import { createGame, fetchReachable, fetchView, sendOrder } from './api';
import { HexMap } from './components/HexMap';
import type { CivViewResponse, CivViewTileDto } from './types';

/** Цивилизация, за которую играет этот клиент. */
const MY_CIV_ID = 'civ_1';

/**
 * Главный экран тестового клиента: создание игры, отображение карты,
 * перемещение юнитов и завершение хода. Служит ручной проверкой сервера
 * по пользовательскому сценарию из требований (раздел 12).
 */
export default function App() {
  const [gameId, setGameId] = useState<string | null>(null);
  const [view, setView] = useState<CivViewResponse | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [reachable, setReachable] = useState<Map<string, number>>(new Map());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  /**
   * Обновляет проекцию мира с сервера и сбрасывает выбор юнита.
   */
  async function refresh(): Promise<void> {
    if (!gameId) {
      return;
    }

    setView(await fetchView(gameId, MY_CIV_ID));
    setSelectedUnitId(null);
    setReachable(new Map());
  }

  /**
   * Создаёт игровую сессию на фиксированной отладочной карте:
   * civ_1 — человек, civ_2 — заглушка под будущего LLM-агента.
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

      const firstView = await fetchView(created.gameId, MY_CIV_ID);
      setView(firstView);
      setSelectedUnitId(null);
      setReachable(new Map());
      setNotice(`Игра ${created.gameId} создана, сид карты: ${created.seedUsed}.`);
    } catch (e) {
      setError(`Не удалось создать игру: ${(e as Error).message}`);
    }
  }

  /**
   * Обрабатывает клик по тайлу: клик по своему юниту выбирает его и
   * подсвечивает достижимые тайлы; клик по достижимому тайлу отправляет
   * приказ на перемещение. Отказ сервера показывается пользователю.
   * @param tile Тайл, по которому кликнули.
   */
  async function handleTileClick(tile: CivViewTileDto): Promise<void> {
    if (!gameId || !view) {
      return;
    }

    setError('');

    if (tile.unit && tile.unit.ownerCivId === MY_CIV_ID) {
      setSelectedUnitId(tile.unit.unitId);

      const data = await fetchReachable(gameId, MY_CIV_ID, tile.unit.unitId);
      setReachable(new Map(data.tiles.map((t) => [t.tileId, t.cost])));
      return;
    }

    if (selectedUnitId && reachable.has(tile.tileId)) {
      const result = await sendOrder(gameId, {
        civId: MY_CIV_ID,
        type: 'move_unit',
        unitId: selectedUnitId,
        targetTileId: tile.tileId,
      });

      if (result.accepted) {
        setNotice(result.message);
      } else {
        setError(`Приказ отклонён [${result.errorCode}]: ${result.message}`);
      }

      await refresh();
    }
  }

  /**
   * Завершает ход текущей цивилизации; сервер передаёт ход следующей
   * и восстанавливает очки движения после полного круга.
   */
  async function handleEndTurn(): Promise<void> {
    if (!gameId) {
      return;
    }

    setError('');

    try {
      const result = await sendOrder(gameId, { civId: MY_CIV_ID, type: 'end_turn' });

      if (result.accepted) {
        setNotice(result.message);
      } else {
        setError(`Приказ отклонён [${result.errorCode}]: ${result.message}`);
      }

      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const isMyTurn = view?.activeCivId === MY_CIV_ID;

  return (
    <div className="app">
      <header className="toolbar">
        <strong>GrandGame Client</strong>
        <button onClick={handleCreateGame}>Новая игра</button>
        {gameId && (
          <>
            <button onClick={refresh}>Обновить</button>
            <button onClick={handleEndTurn} disabled={!isMyTurn}>
              Завершить ход
            </button>
          </>
        )}
        {view && (
          <span className="status">
            Ход: {view.turnNumber} · активна: {view.activeCivId}
            {!isMyTurn && ' (не ваш ход)'}
          </span>
        )}
      </header>

      {error && <div className="banner error">{error}</div>}
      {notice && !error && <div className="banner info">{notice}</div>}

      {view ? (
        <HexMap
          view={view}
          myCivId={MY_CIV_ID}
          reachable={reachable}
          selectedUnitId={selectedUnitId}
          onTileClick={handleTileClick}
        />
      ) : (
        <p className="hint">Создайте игру, чтобы получить карту от сервера.</p>
      )}
    </div>
  );
}
