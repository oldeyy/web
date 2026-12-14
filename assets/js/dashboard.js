/**
 * Главная страница личного кабинета (index.html).
 *
 * Три запроса к API выполняются параллельно (Promise.all):
 *   GET /api/cabinet/summary          — потребление по месяцам, долг, напоминания, сообщения УК;
 *   GET /api/cabinet/meters           — счётчики (для предупреждений об истёкшей поверке);
 *   GET /api/cabinet/readings?perPage=5 — пять последних показаний для таблицы.
 * Затем заполняются карточки ресурсов, график (charts.js), таблица и блок «Пора передать показания».
 */
(function () {
  'use strict';

  const H = window.Helpers;
  const user = window.Cabinet.user;
  if (!user) return;

  const $ = (id) => document.getElementById(id);

  function alertHtml(text, tone) {
    return `<div class="alert alert--${tone}">${text}</div>`;
  }

  // ---------------------------------------------------------------- карточки ресурсов

  /**
   * Карточка: расход и сумма за прошлый (последний завершённый) месяц
   * и расход за текущий месяц по уже принятым показаниям.
   */
  function renderCards(summary) {
    const resources = Object.keys(summary.consumption);
    const n = summary.labels.length;
    const lastMonth = summary.labels[n - 2];
    const grid = $('resourceCards');
    const heading = grid.querySelector('h2').outerHTML;

    if (!resources.length) {
      grid.innerHTML = heading + '<p class="archive-summary">За лицевым счётом нет счётчиков.</p>';
      return;
    }

    grid.innerHTML = heading + resources.map((key) => {
      const r = H.RESOURCES[key];
      const unit = summary.units[key];
      const value = summary.consumption[key][n - 2];
      const amount = summary.amount[key][n - 2];
      const current = summary.consumption[key][n - 1];
      return `
        <article class="resource-card resource-card--${key}">
          <div class="resource-card__header">
            <div class="resource-card__icon">
              <img src="${r.icon}" alt="" aria-hidden="true" width="32" height="32" />
            </div>
            <h3 class="resource-card__title">${r.title}</h3>
          </div>
          <div class="resource-card__body">
            <p class="resource-card__label">Расход за ${H.monthName(lastMonth)}</p>
            <p class="resource-card__value">${H.formatNumber(value)} <span class="unit">${H.esc(unit)}</span></p>
            <p class="resource-card__total">Сумма за месяц: <strong>${H.formatMoney(amount)}</strong></p>
            <p class="resource-card__hint">В этом месяце принято: ${H.formatNumber(current)} ${H.esc(unit)}</p>
          </div>
        </article>`;
    }).join('');
  }

  // ---------------------------------------------------------------- график

  function renderChart(summary) {
    // Последний месяц в ответе — текущий, он ещё не закончился: на графике его не показываем,
    // иначе линия «падала» бы в ноль в конце. slice(0, -1) — все элементы, кроме последнего
    const labels = summary.labels.slice(0, -1).map((ym) => {
      // Подписи «Янв 26», «Фев 26» … из меток ГГГГ-ММ
      const [y, m] = ym.split('-');
      return H.MONTHS_SHORT[Number(m) - 1] + ' ' + y.slice(2);
    });
    const series = {};
    Object.keys(summary.consumption).forEach((key) => {
      series[key] = summary.consumption[key].slice(0, -1);
    });
    if (window.ConsumptionChart) window.ConsumptionChart.setData(labels, series);
  }

  // ---------------------------------------------------------------- последние показания

  function renderReadings(page) {
    const tbody = $('lastReadings');
    if (!page.data.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="state-cell">Показаний пока нет. <a href="/input.html">Передать первое показание</a></td></tr>';
      return;
    }
    tbody.innerHTML = page.data.map((r) => {
      const unit = H.RESOURCES[r.resource].unit;
      return `
        <tr>
          <td>${H.resourceBadge(r.resource)}</td>
          <td>${H.formatDate(r.date)}</td>
          <td>${H.formatNumber(r.prev)} ${unit}</td>
          <td>${H.formatNumber(r.current)} ${unit}</td>
          <td>${H.formatNumber(r.consumption)} ${unit}</td>
          <td>${H.formatNumber(r.tariff, 2)} ₽/${unit}</td>
          <td><strong>${H.formatMoney(r.amount)}</strong></td>
          <td>${H.statusBadge(r.status)}${r.status === 'rejected' && r.comment ? `<div class="form-hint">${H.esc(r.comment)}</div>` : ''}</td>
        </tr>`;
    }).join('');
  }

  // ---------------------------------------------------------------- напоминания и CTA

  function renderAlerts(summary, meters) {
    const alerts = [];

    if (summary.debt > 0) {
      alerts.push(alertHtml(`Задолженность по квитанциям: <strong>${H.formatMoney(summary.debt)}</strong>. `
        + '<a href="/archive.html">Открыть архив и квитанции</a>', 'error'));
    }
    meters.filter((m) => !m.canSubmit).forEach((m) => {
      alerts.push(alertHtml(`Счётчик № ${H.esc(m.number)} (${H.RESOURCES[m.resource].label}): ${H.esc(m.blockReason)}`, 'warning'));
    });
    if (summary.pending > 0) {
      alerts.push(alertHtml(`На проверке у оператора: ${summary.pending} ${plural(summary.pending, 'показание', 'показания', 'показаний')}.`, 'info'));
    }
    $('dashAlerts').innerHTML = alerts.join('');

    // Блок «Пора передать показания»
    const day = new Date().getDate();
    const month = H.MONTHS_GEN[new Date().getMonth()];
    const missing = summary.missing;
    const title = document.getElementById('cta-heading');
    if (!missing.length) {
      title.textContent = 'Показания за этот месяц переданы';
      $('ctaText').textContent = 'Спасибо! Если ошиблись — передайте показание ещё раз, пока оно на проверке, и оно заменит прежнее.';
      $('ctaLink').textContent = 'Передать ещё';
    } else {
      const list = missing.map((m) => `№ ${m.number} (${H.RESOURCES[m.resource].label.toLowerCase()})`).join(', ');
      const when = day < summary.windowFrom
        ? `Приём показаний — с ${summary.windowFrom} по ${summary.deadlineDay} ${month}.`
        : day <= summary.deadlineDay
          ? `Осталось дней до ${summary.deadlineDay} ${month}: ${summary.deadlineDay - day + 1}.`
          : `Срок (${summary.deadlineDay} ${month}) прошёл — передайте показания как можно скорее.`;
      $('ctaText').textContent = `Нет показаний в этом месяце: ${list}. ${when}`;
      // Сразу открываем форму с первым счётчиком из списка
      $('ctaLink').href = '/input.html?meter=' + missing[0].id;
    }
  }

  /** Склонение: 1 показание, 2 показания, 5 показаний. */
  function plural(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
  }

  function renderNotifications(list) {
    if (!list.length) return;
    $('notificationsList').innerHTML = list.map((n) => `
      <li class="notification">
        <div class="notification__text">${H.esc(n.message)}</div>
        <div class="notification__date">${H.formatDate(n.sentAt)}${n.broadcast ? ' · для всех абонентов' : ' · лично вам'}</div>
      </li>`).join('');
    $('notificationsSection').hidden = false;
  }

  // ---------------------------------------------------------------- запуск

  async function load() {
    $('greeting').textContent = `${user.name} · лицевой счёт ${user.account} · ${user.address}`;
    try {
      const [summary, meters, readings] = await Promise.all([
        window.Api.get('/cabinet/summary'),
        window.Api.get('/cabinet/meters'),
        window.Api.get('/cabinet/readings', { perPage: 5 }),
      ]);
      renderCards(summary);
      renderChart(summary);
      renderReadings(readings);
      renderAlerts(summary, meters);
      renderNotifications(summary.notifications);
    } catch (err) {
      $('dashAlerts').innerHTML = alertHtml('Не удалось загрузить данные: ' + H.esc(err.message), 'error');
      $('lastReadings').innerHTML = '<tr><td colspan="8" class="state-cell">Нет данных</td></tr>';
    }
  }

  load();
})();
