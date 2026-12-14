/**
 * Квитанция (receipt.html?id=1).
 *
 * GET /api/cabinet/receipts/{id} возвращает квитанцию, данные абонента и строки —
 * принятые показания за расчётный месяц. Сервер отдаёт только квитанции текущего абонента:
 * чужой id → 404 «Квитанция не найдена».
 * Разметка повторяет макет бумажной квитанции; печать — window.print().
 */
(function () {
  'use strict';

  const H = window.Helpers;
  if (!window.Cabinet.user) return;

  const box = document.getElementById('receipt');
  const printBtn = document.getElementById('printBtn');

  // Название услуги в квитанции по ресурсу
  const SERVICES = { electricity: 'Электроснабжение', water: 'Водоснабжение', gas: 'Газоснабжение' };

  // Реквизиты получателя платежа (учебные, как в макете)
  const RECIPIENT = {
    name: 'ООО «Все счётчики»',
    inn: '7730263950',
    bik: '04452060',
    account: '40702810837924156700',
    corr: '30101810500000000600',
  };

  function render(r) {
    const period = H.monthName(r.period);
    const periodTitle = period[0].toUpperCase() + period.slice(1);
    document.title = `Квитанция за ${period} | Архив показаний счетчиков`;

    // Строки показаний: дата, счётчик, предыдущее и текущее
    const readingsRows = r.lines.map((l) => `
      <tr>
        <td>${H.formatDate(l.date)}</td>
        <td>${H.esc(l.meterNumber)}</td>
        <td>${H.formatNumber(l.prev)}</td>
        <td>${H.formatNumber(l.current)}</td>
      </tr>`).join('');

    // Строки услуг: объём, тариф, сумма
    const serviceRows = r.lines.map((l) => `
      <tr>
        <td>${SERVICES[l.resource]} (сч. № ${H.esc(l.meterNumber)})</td>
        <td>${H.formatNumber(l.consumption)} ${H.esc(r.units[l.resource])}</td>
        <td>${H.formatNumber(l.tariff, 2)}</td>
        <td>${H.formatNumber(l.amount, 2)}</td>
      </tr>`).join('');

    const empty = '<tr><td colspan="4">Принятых показаний за период нет — начисление по нормативу</td></tr>';

    box.innerHTML = `
      <div class="receipt__header">
        <h2>Оплата за ${H.esc(periodTitle)}</h2>
        <p>Получатель: ${RECIPIENT.name}</p>
        <p>Плательщик: ${H.esc(r.user.name)}</p>
        <p>Лицевой счёт: ${H.esc(r.user.account)}</p>
        <p>Адрес: ${H.esc(r.user.address)}</p>
        <p>Дата выставления: ${H.formatDate(r.issuedAt)}</p>
        <p class="receipt__status no-print">Статус: ${H.statusBadge(r.status, H.RECEIPT_STATUSES)}</p>
      </div>

      <table class="receipt__table">
        <tr><th>Дата</th><th>№ счётчика</th><th>Пред</th><th>Тек</th></tr>
        ${readingsRows || empty}
      </table>

      <div class="receipt__details">
        <h3>Квитанция об оплате за ${H.esc(period)}</h3>
        <table class="receipt__services">
          <thead>
            <tr><th>Услуги</th><th>Объём потреб.</th><th>Тариф, руб.</th><th>Сумма, руб.</th></tr>
          </thead>
          <tbody>
            ${serviceRows || empty}
            <tr><td colspan="3" style="text-align:right;"><strong>Всего к оплате</strong></td><td><strong>${H.formatNumber(r.amount, 2)}</strong></td></tr>
          </tbody>
        </table>
        <p>ИНН ${RECIPIENT.inn}</p>
      </div>

      <div class="receipt__footer">
        <p>Всего к оплате: <strong>${H.formatMoney(r.amount)}</strong></p>
        <p>БИК: ${RECIPIENT.bik}<br>р/с: ${RECIPIENT.account}<br>к/с: ${RECIPIENT.corr}</p>
      </div>

      <div class="receipt__stub">
        <p>Отрывной корешок — лицевой счёт ${H.esc(r.user.account)}, ${H.esc(period)}, ${H.formatMoney(r.amount)}</p>
      </div>`;
    printBtn.disabled = false;
  }

  async function load() {
    const id = Number(new URLSearchParams(location.search).get('id'));
    if (!id) {
      box.innerHTML = '<div class="alert alert--error">Не указан номер квитанции. Откройте квитанцию из <a href="/archive.html">архива</a>.</div>';
      return;
    }
    try {
      render(await window.Api.get('/cabinet/receipts/' + id));
    } catch (err) {
      box.innerHTML = `<div class="alert alert--error">${H.esc(err.message)}. <a href="/archive.html">Вернуться в архив</a></div>`;
    }
  }

  printBtn.addEventListener('click', () => window.print());
  load();
})();
