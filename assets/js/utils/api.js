/**
 * Работа с REST API и сессией абонента (личный кабинет).
 *
 * Токен хранится:
 *   - в localStorage, если при входе отмечено «Запомнить меня» (сохраняется после закрытия браузера);
 *   - в sessionStorage — иначе (до закрытия вкладки).
 * Каждый запрос к API отправляется с заголовком Authorization: Bearer <токен>.
 * Если сервер ответил 401 (токен истёк или отозван), сессия очищается и открывается страница входа.
 *
 * Объект window.Api: Api.get('/cabinet/meters'), Api.post('/cabinet/readings', {...}), Api.session() …
 */
(function () {
  'use strict';

  // API находится на том же сайте: https://сайт/api — CORS не нужен
  const BASE = '/api';
  const TOKEN_KEY = 'cabinetToken';
  const USER_KEY = 'cabinetUser';

  /** Ошибка запроса: message — текст от сервера, status — код ответа, fields — ошибки полей (422). */
  class ApiError extends Error {
    constructor(message, status, fields) {
      super(message);
      this.status = status;
      this.fields = fields || {};
    }
  }

  // Доступ к хранилищу может быть запрещён (приватный режим) — тогда просто ничего не сохраняем
  function storageGet(storage, key) {
    try { return storage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(storage, key, value) {
    try { storage.setItem(key, value); } catch (e) { /* хранилище недоступно */ }
  }
  function storageRemove(storage, key) {
    try { storage.removeItem(key); } catch (e) { /* хранилище недоступно */ }
  }

  /** Текущая сессия { token, user } или null. Сначала ищем в sessionStorage, потом в localStorage. */
  function session() {
    for (const storage of [sessionStorage, localStorage]) {
      const token = storageGet(storage, TOKEN_KEY);
      if (token) {
        let user = null;
        try { user = JSON.parse(storageGet(storage, USER_KEY) || 'null'); } catch (e) { user = null; }
        // Просроченный токен не используем: срок действия (exp) записан в самом JWT
        if (isExpired(token)) {
          clearSession();
          return null;
        }
        return { token, user };
      }
    }
    return null;
  }

  function saveSession(token, user, remember) {
    clearSession();
    const storage = remember ? localStorage : sessionStorage;
    storageSet(storage, TOKEN_KEY, token);
    storageSet(storage, USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    for (const storage of [sessionStorage, localStorage]) {
      storageRemove(storage, TOKEN_KEY);
      storageRemove(storage, USER_KEY);
    }
  }

  /** Полезная нагрузка JWT (середина токена, base64url). Подпись проверяет сервер, не браузер. */
  function decodeJwt(token) {
    try {
      const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(atob(part).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
      return JSON.parse(json);
    } catch (e) {
      return null;
    }
  }

  function isExpired(token) {
    const payload = decodeJwt(token);
    return !payload || (payload.exp && payload.exp * 1000 <= Date.now());
  }

  /** Перейти на страницу входа с возвратом на текущую страницу после входа. */
  function goToLogin(reason) {
    const back = location.pathname + location.search;
    const params = new URLSearchParams({ redirect: back });
    if (reason) params.set(reason, '1');
    location.href = '/login.html?' + params.toString();
  }

  /**
   * Запрос к API. body — объект (отправляется как JSON) или FormData (файлы).
   * Возвращает разобранный JSON ответа; при ошибке выбрасывает ApiError.
   */
  async function request(method, path, body) {
    const headers = { Accept: 'application/json' };
    const s = session();
    if (s) headers.Authorization = 'Bearer ' + s.token;

    const options = { method, headers };
    if (body instanceof FormData) {
      options.body = body; // Content-Type с границей частей (boundary) браузер выставит сам
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(BASE + path, options);
    } catch (e) {
      throw new ApiError('Нет связи с сервером. Проверьте подключение к интернету', 0);
    }

    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (response.ok) return data;

    // Токен недействителен — сессию завершаем (кроме запроса входа: там 401 — неверный пароль)
    if (response.status === 401 && !path.endsWith('/login')) {
      clearSession();
      goToLogin('expired');
    }
    throw new ApiError((data && data.error) || 'Ошибка сервера (' + response.status + ')', response.status, data && data.fields);
  }

  window.Api = {
    ApiError,
    session, saveSession, clearSession, decodeJwt, goToLogin,
    // Пустые параметры (фильтр «Все») в адрес запроса не попадают
    get: (path, params) => {
      const query = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== '' && v != null)).toString();
      return request('GET', path + (query ? '?' + query : ''));
    },
    post: (path, body) => request('POST', path, body),
  };
})();
