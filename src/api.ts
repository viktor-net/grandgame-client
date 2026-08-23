import type {
  CreateGameBody,
  CreatedGameResponse,
  CivViewResponse,
  ReachableResponse,
  OrderResponse,
  SubmitOrderBody,
} from './types';

/** Базовый путь API; на dev-сервере проксируется на бэкенд через vite.config.ts. */
const BASE = '/api';

/**
 * Извлекает человекочитаемое сообщение об ошибке из ответа сервера.
 * @param res HTTP-ответ с ненулевым кодом статуса.
 * @returns Текст ошибки для показа пользователю.
 */
async function extractError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string; title?: string };
    return body.error ?? body.title ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status} ${res.statusText}`;
  }
}

/**
 * Универсальный исполнитель запроса к игровому серверу.
 * @param path Путь относительно /api.
 * @param init Дополнительные параметры fetch (метод, тело).
 * @returns Разобранный JSON-ответ.
 * @throws Error с сообщением сервера при ненулевом статусе.
 */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

  if (!res.ok) {
    throw new Error(await extractError(res));
  }

  return (await res.json()) as T;
}

/**
 * Создаёт новую игровую сессию.
 * @param body Параметры игры: карта и цивилизации.
 * @returns Идентификатор игры и список цивилизаций.
 */
export function createGame(body: CreateGameBody): Promise<CreatedGameResponse> {
  return request<CreatedGameResponse>('/games', { method: 'POST', body: JSON.stringify(body) });
}

/**
 * Получает видимую проекцию мира для цивилизации.
 * Неизвестные тайлы сервер не передаёт — туман войны обеспечивается бэкендом.
 * @param gameId Идентификатор игры.
 * @param civId Идентификатор цивилизации.
 */
export function fetchView(gameId: string, civId: string): Promise<CivViewResponse> {
  return request<CivViewResponse>(`/games/${gameId}/view/${civId}`);
}

/**
 * Получает тайлы, достижимые юнитом в текущий ход, со стоимостью пути.
 * @param gameId Идентификатор игры.
 * @param civId Идентификатор цивилизации-владельца юнита.
 * @param unitId Идентификатор юнита.
 */
export function fetchReachable(gameId: string, civId: string, unitId: string): Promise<ReachableResponse> {
  return request<ReachableResponse>(`/games/${gameId}/units/${unitId}/reachable?civId=${civId}`);
}

/**
 * Отправляет приказ на сервер. Отклонённый приказ возвращается с accepted=false
 * и машинно-читаемым errorCode — это не ошибка сети.
 * @param gameId Идентификатор игры.
 * @param body Приказ: перемещение юнита или завершение хода.
 */
export function sendOrder(gameId: string, body: SubmitOrderBody): Promise<OrderResponse> {
  return request<OrderResponse>(`/games/${gameId}/orders`, { method: 'POST', body: JSON.stringify(body) });
}
