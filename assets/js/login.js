/**
 * Страница входа абонента (login.html).
 *
 * 1. Маска телефона: +7 (912) 345-67-89.
 * 2. Отправка POST /api/cabinet/login { phone, password }.
 *    Сервер проверяет пароль (password_verify) и роль: войти могут только абоненты,
 *    сотрудники УК получают 403 и ссылку на админ-панель.
 * 3. Полученный JWT сохраняется (Api.saveSession) и открывается страница,
 *    с которой пользователя перенаправили на вход (?redirect=...), или главная.
 */
(function () {
  'use strict';

  const { formatPhone, isPhoneComplete } = window.Helpers;
  const params = new URLSearchParams(location.search);

  /**
   * Куда вернуться после входа. Разрешаем только адреса этого же сайта («/archive.html»),
   * иначе ссылка вида login.html?redirect=https://чужой-сайт увела бы абонента на фишинговую страницу.
   */
  function redirectTarget() {
    const target = params.get('redirect') || '/';
    return target.startsWith('/') && !target.startsWith('//') ? target : '/';
  }

  // Уже вошли (токен действителен) — форма не нужна
  if (window.Api.session()) {
    location.replace(redirectTarget());
    return;
  }

  const form = document.getElementById('loginForm');
  const phone = document.getElementById('phone');
  const password = document.getElementById('password');
  const remember = document.getElementById('remember');
  const button = document.getElementById('loginBtn');
  const alertBox = document.getElementById('loginAlert');

  function showAlert(text, tone) {
    alertBox.textContent = text;
    alertBox.className = 'alert alert--' + tone;
    alertBox.hidden = false;
  }

  // Сообщение, с которым пришли на страницу
  if (params.has('expired')) showAlert('Сессия истекла. Войдите снова.', 'warning');
  else if (params.has('logout')) showAlert('Вы вышли из личного кабинета.', 'info');
  else if (params.has('redirect')) showAlert('Войдите, чтобы открыть эту страницу.', 'info');

  phone.addEventListener('input', () => {
    phone.value = formatPhone(phone.value);
    setFieldError(phone, 'phoneError', false);
  });
  password.addEventListener('input', () => setFieldError(password, 'passwordError', false));

  function setFieldError(input, errorId, show, text) {
    const el = document.getElementById(errorId);
    if (text) el.textContent = text;
    el.classList.toggle('is-visible', show);
    input.classList.toggle('is-invalid', show);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.hidden = true;

    // Проверка на стороне браузера — до запроса к серверу
    const phoneOk = isPhoneComplete(phone.value);
    const passwordOk = password.value.length > 0;
    setFieldError(phone, 'phoneError', !phoneOk);
    setFieldError(password, 'passwordError', !passwordOk);
    if (!phoneOk || !passwordOk) return;

    button.disabled = true;
    button.textContent = 'Входим…';
    try {
      const data = await window.Api.post('/cabinet/login', { phone: phone.value, password: password.value });
      window.Api.saveSession(data.accessToken, data.user, remember.checked);
      location.replace(redirectTarget());
    } catch (err) {
      // 401 — неверный телефон/пароль, 403 — заблокирован или это сотрудник, 429 — слишком много попыток
      showAlert(err.message, 'error');
      password.value = '';
      password.focus();
      button.disabled = false;
      button.textContent = 'Войти';
    }
  });
})();
