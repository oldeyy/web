/**
 * Архив показаний (archive.html).
 *
 * Данные:
 *   GET /api/cabinet/readings?page=&perPage=&meterId=&resource=&status=&period= — показания абонента
 *     постранично: ответ { data: [...], meta: { page, pages, total } };
 *   GET /api/cabinet/meters   — для списка «№ счетчика» в фильтре;
 *   GET /api/cabinet/receipts — квитанции (ссылка «Квитанция» у показаний того же месяца).
 *
 * Фильтры и номер страницы хранятся в адресе (archive.html?resource=water&page=2):
 * ссылку можно сохранить в закладки, а кнопка «Назад» браузера возвращает прежний фильтр.
 */
(function () {
  'use strict';

  const H = window.Helpers;
  const Api = window.Api;
  if (!window.Cabinet.user) return;

  const PER_PAGE = 10;
  const FILTERS = ['meterId', 'resource', 'status', 'period'];

  const $ = (id) => document.getElementById(id);
  const form = $('filterForm');
  const tbody = document.querySelector('#archiveTable tbody');
  const cards = $('archiveCards');

  let receiptsByPeriod = {}; // '2026-11' → квитанция

  // ---------------------------------------------------------------- состояние в адресе

  /** Текущие фильтры из адреса страницы. */
  function readState() {
    const params = new URLSearchParams(location.search);
    const state = { page: Math.max(1, Number(params.get('page')) || 1) };
    FILTERS.forEach((f) => { state[f] = params.get(f) || ''; });
    return state;
  }

  /** Записать фильтры в адрес (без перезагрузки страницы) и загрузить данные. */
  function go(state, push = true) {
    const params = new URLSearchParams();
    FILTERS.forEach((f) => { if (state[f]) params.set(f, state[f]); });
    if (state.page > 1) params.set('page', state.page);
    const url = location.pathname + (params.toString() ? '?' + params : '');
    if (push) history.pushState(null, '', url);
    load(state);
  }

  /** Подставить значения фильтров в выпадающие списки. */
  function fillForm(state) {
    FILTERS.forEach((f) => { form.elements[f].value = state[f]; });
  }

  // ---------------------------------------------------------------- списки фильтров

  function fillPeriods() {
    // Последние 12 месяцев и три последних года
    const select = $('periodFilter');
    const now = new Date();
    const options = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = H.monthName(ym);
      options.push(`<option value="${ym}">${label[0].toUpperCase() + label.slice(1)}</option>`);
    }
    for (let i = 0; i < 3; i++) {
      const y = now.getFullYear() - i;
      options.push(`<option value="${y}">${y} год</option>`);
    }
    select.insertAdjacentHTML('beforeend', options.join(''));
  }

  async function fillMeters() {
    const meters = await Api.get('/cabinet/meters');
    $('meterFilter').insertAdjacentHTML('beforeend', meters.map((m) =>
      `<option value="${m.id}">${H.esc(m.number)} (${H.RESOURCES[m.resource].label})</option>`).join(''));
  }

  // ---------------------------------------------------------------- таблица и карточки

  /** Ссылка на квитанцию за месяц показания (если квитанция уже выставлена). */
  function receiptLink(reading, mobile) {
    const receipt = reading.status === 'approved' && receiptsByPeriod[reading.date.slice(0, 7)];
    if (!receipt) return '<span class="form-hint">—</span>';
    const cls = mobile ? 'btn btn--small btn--outline print-receipt-btn-mobile' : 'print-receipt-btn';
    return `<a class="${cls}" href="/receipt.html?id=${receipt.id}" title="Квитанция за ${H.monthName(receipt.period)}">🖨️ Квитанция</a>`;
  }

  function photoLink(r) {
    return r.photoUrl ? ` <a class="photo-link" href="${H.esc(r.photoUrl)}" target="_blank" rel="noopener" title="Фото счётчика">📷</a>` : '';
  }

  function render(page) {
    const rows = page.data;
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="10" class="state-cell">По выбранным условиям показаний нет</td></tr>';
      cards.innerHTML = '<p class="state-cell">По выбранным условиям показаний нет</p>';
      return;
    }

    tbody.innerHTML = rows.map((r) => {
      const unit = H.RESOURCES[r.resource].unit;
      return `
        <tr data-id="${r.id}">
          <td>${H.formatDate(r.date)}${photoLink(r)}</td>
          <td>${H.resourceBadge(r.resource)}</td>
          <td>${H.esc(r.meterNumber)}</td>
          <td>${H.formatNumber(r.prev)}</td>
          <td>${H.formatNumber(r.current)}</td>
          <td>${H.formatNumber(r.consumption)} ${unit}</td>
          <td>${H.formatNumber(r.tariff, 2)}</td>
          <td><strong>${H.formatMoney(r.amount)}</strong></td>
          <td>${H.statusBadge(r.status)}${r.comment ? `<div class="form-hint">${H.esc(r.comment)}</div>` : ''}</td>
          <td class="no-print">${receiptLink(r, false)}</td>
        </tr>`;
    }).join('');

    cards.innerHTML = rows.map((r) => {
      const unit = H.RESOURCES[r.resource].unit;
      return `
        <div class="archive-card" data-id="${r.id}">
          <div class="archive-card__row"><span>Дата:</span> ${H.formatDate(r.date)}${photoLink(r)}</div>
          <div class="archive-card__row"><span>Ресурс:</span> ${H.RESOURCES[r.resource].label}</div>
          <div class="archive-card__row"><span>№ счетчика:</span> ${H.esc(r.meterNumber)}</div>
          <div class="archive-card__row"><span>Пред.:</span> ${H.formatNumber(r.prev)}</div>
          <div class="archive-card__row"><span>Текущ.:</span> ${H.formatNumber(r.current)}</div>
          <div class="archive-card__row"><span>Расход:</span> ${H.formatNumber(r.consumption)} ${unit}</div>
          <div class="archive-card__row"><span>Тариф:</span> ${H.formatNumber(r.tariff, 2)} ₽</div>
          <div class="archive-card__row"><span>Сумма:</span> ${H.formatMoney(r.amount)}</div>
          <div class="archive-card__row"><span>Ответственный:</span> ${H.esc(r.responsible)}</div>
          <div class="archive-card__row"><span>Статус:</span> ${H.statusBadge(r.status)}</div>
          ${r.comment ? `<div class="archive-card__row"><span>Комментарий:</span> ${H.esc(r.comment)}</div>` : ''}
          ${receiptLink(r, true).includes('<a') ? receiptLink(r, true) : ''}
        </div>`;
    }).join('');
  }

  /** Номера страниц: 1 … 4 [5] 6 … 12 */
  function renderPagination(meta, state) {
    const nav = $('pagination');
    if (meta.pages <= 1) {
      nav.innerHTML = '';
      return;
    }
    const pages = [];
    for (let p = 1; p <= meta.pages; p++) {
      if (p === 1 || p === meta.pages || Math.abs(p - meta.page) <= 1) pages.push(p);
      else if (pages[pages.length - 1] !== '…') pages.push('…');
    }
    const link = (p, text, extra = '') => `<li><a href="#" class="pagination__link ${extra}" data-page="${p}"`
      + `${p < 1 || p > meta.pages ? ' aria-disabled="true"' : ''}${p === meta.page && !extra ? ' aria-current="page"' : ''}>${text}</a></li>`;

    nav.innerHTML = '<ul class="pagination__list">'
      + link(meta.page - 1, '←', 'pagination__link--prev')
      + pages.map((p) => (p === '…'
        ? '<li><span class="pagination__dots">...</span></li>'
        : link(p, p).replace('pagination__link ', p === meta.page ? 'pagination__link active ' : 'pagination__link ')))
        .join('')
      + link(meta.page + 1, '→', 'pagination__link--next')
      + '</ul>';

    nav.querySelectorAll('[data-page]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        go({ ...state, page: Number(a.dataset.page) });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  // ---------------------------------------------------------------- загрузка

  async function load(state) {
    fillForm(state);
    tbody.innerHTML = '<tr><td colspan="10" class="state-cell">Загрузка…</td></tr>';
    try {
      const page = await Api.get('/cabinet/readings', { ...pick(state), page: state.page, perPage: PER_PAGE });
      // Страница за пределами списка (например, после смены фильтра) — переходим на последнюю
      if (page.meta.pages > 0 && state.page > page.meta.pages) {
        go({ ...state, page: page.meta.pages }, false);
        return;
      }
      render(page);
      renderPagination(page.meta, state);
      $('archiveSummary').textContent = page.meta.total
        ? `Найдено показаний: ${page.meta.total}. Страница ${page.meta.page} из ${page.meta.pages}.`
        : '';
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="10" class="state-cell">Ошибка загрузки: ${H.esc(err.message)}</td></tr>`;
      cards.innerHTML = '';
    }
  }

  function pick(state) {
    const out = {};
    FILTERS.forEach((f) => { out[f] = state[f]; });
    return out;
  }

  async function loadReceipts() {
    const body = $('receiptsBody');
    try {
      const receipts = await Api.get('/cabinet/receipts');
      receiptsByPeriod = {};
      receipts.forEach((r) => { receiptsByPeriod[r.period] = r; });
      body.innerHTML = receipts.length ? receipts.map((r) => `
        <tr>
          <td>${H.monthName(r.period)}</td>
          <td>${H.formatDate(r.issuedAt)}</td>
          <td><strong>${H.formatMoney(r.amount)}</strong></td>
          <td>${H.statusBadge(r.status, H.RECEIPT_STATUSES)}</td>
          <td><a class="print-receipt-btn" href="/receipt.html?id=${r.id}">🖨️ Открыть</a></td>
        </tr>`).join('') : '<tr><td colspan="5" class="state-cell">Квитанций пока нет</td></tr>';
    } catch (err) {
      body.innerHTML = `<tr><td colspan="5" class="state-cell">Ошибка загрузки: ${H.esc(err.message)}</td></tr>`;
    }
  }

  // ---------------------------------------------------------------- экспорт

  /** Все записи по текущему фильтру (не только текущая страница) — по 100 за запрос. */
  async function fetchAll() {
    const filters = pick(readState());
    const all = [];
    let page = 1;
    let pages = 1;
    do {
      const res = await Api.get('/cabinet/readings', { ...filters, page, perPage: 100 });
      all.push(...res.data);
      pages = res.meta.pages;
      page++;
    } while (page <= pages);
    return all;
  }

  /**
   * Экспорт в Excel: HTML-таблица с типом application/vnd.ms-excel —
   * Excel открывает такой файл как обычную таблицу. BOM (﻿) нужен для кириллицы.
   */
  async function exportExcel() {
    const btn = $('exportExcelBtn');
    btn.disabled = true;
    try {
      const rows = await fetchAll();
      const head = ['Дата', 'Ресурс', '№ счётчика', 'Пред.', 'Текущ.', 'Расход', 'Ед.', 'Тариф', 'Сумма', 'Статус', 'Ответственный'];
      const body = rows.map((r) => [
        H.formatDate(r.date), H.RESOURCES[r.resource].label, r.meterNumber, r.prev, r.current, r.consumption,
        H.RESOURCES[r.resource].unit, r.tariff, r.amount, H.READING_STATUSES[r.status].label, r.responsible,
      ]);
      const html = '<html><head><meta charset="UTF-8"></head><body><table border="1">'
        + '<tr>' + head.map((h) => `<th>${h}</th>`).join('') + '</tr>'
        + body.map((row) => '<tr>' + row.map((c) => `<td>${H.esc(c)}</td>`).join('') + '</tr>').join('')
        + '</table></body></html>';
      const blob = new Blob(['﻿' + html], { type: 'application/vnd.ms-excel' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `archive_${H.today()}.xls`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      alert('Не удалось выгрузить архив: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  }

  // ---------------------------------------------------------------- события

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const state = { page: 1 };
    FILTERS.forEach((f) => { state[f] = form.elements[f].value; });
    go(state);
  });
  $('resetFilterBtn').addEventListener('click', () => go({ page: 1 }));
  $('exportExcelBtn').addEventListener('click', exportExcel);
  // PDF: диалог печати браузера → «Сохранить как PDF» (лишнее скрывает print.css)
  $('exportPdfBtn').addEventListener('click', () => window.print());
  // Кнопки «Назад/Вперёд» браузера
  window.addEventListener('popstate', () => load(readState()));

  // Запуск: списки фильтров и квитанции, затем — показания
  fillPeriods();
  Promise.all([fillMeters().catch(() => {}), loadReceipts()]).then(() => load(readState()));
})();
