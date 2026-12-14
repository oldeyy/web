/**
 * Общее для страниц личного кабинета (главная, архив, передача показаний, квитанция):
 *  1) защита страницы — без входа открывается login.html с возвратом обратно;
 *  2) шапка — имя абонента и меню профиля (ФИО, лицевой счёт, адрес, «Выйти»).
 * Мобильное меню (кнопка ☰) включает main.js.
 *
 * Страница сообщает, что ей нужен вход, атрибутом <body data-auth="required">.
 * Остальные скрипты страницы получают абонента через Cabinet.user.
 */
(function () {
  'use strict';

  const { esc } = window.Helpers;
  const s = window.Api.session();
  const needsAuth = document.body.dataset.auth === 'required';

  // 1) Без токена на защищённой странице — сразу на вход (до отрисовки данных)
  if (needsAuth && !s) {
    window.Api.goToLogin();
    // Остальные скрипты страницы проверяют Cabinet.user и ничего не загружают
    window.Cabinet = { user: null };
    return;
  }

  const user = s ? s.user : null;
  window.Cabinet = { user };

  /** Выход: сервер отзывает токен, браузер забывает сессию. */
  async function logout() {
    try {
      await window.Api.post('/cabinet/logout');
    } catch (e) {
      // токен мог уже истечь — сессию всё равно очищаем
    }
    window.Api.clearSession();
    location.href = '/login.html?logout=1';
  }

  /** 2) Меню профиля вместо статичной ссылки «Иван» из макета. */
  function renderProfile() {
    const old = document.querySelector('.user-profile');
    if (!old) return;

    if (!user) {
      old.outerHTML = `<a href="/login.html" class="btn btn--primary btn--small profile-login">Войти</a>`;
      return;
    }

    const firstName = user.name.split(' ')[0];
    const wrapper = document.createElement('div');
    wrapper.className = 'user-profile';
    wrapper.innerHTML = `
      <button class="user-profile__btn" type="button" aria-haspopup="true" aria-expanded="false" title="Профиль: ${esc(user.name)}">
        <img src="assets/img/icon-user.png" alt="" width="40" height="40" />
        <span class="user-profile__name">${esc(firstName)}</span>
      </button>
      <div class="profile-menu" role="menu" hidden>
        <div class="profile-menu__name">${esc(user.name)}</div>
        <div class="profile-menu__row">Лицевой счёт: <strong>${esc(user.account)}</strong></div>
        <div class="profile-menu__row">${esc(user.address)}</div>
        <div class="profile-menu__row">${esc(user.phone)}</div>
        <button type="button" class="btn btn--outline btn--small profile-menu__logout" role="menuitem">Выйти</button>
      </div>`;
    old.replaceWith(wrapper);

    const btn = wrapper.querySelector('.user-profile__btn');
    const menu = wrapper.querySelector('.profile-menu');
    const toggle = (open) => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle(menu.hidden);
    });
    // Щелчок вне меню и клавиша Esc закрывают меню
    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) toggle(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') toggle(false);
    });
    wrapper.querySelector('.profile-menu__logout').addEventListener('click', logout);
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderProfile();
  });
})();
