/**
 * Вспомогательные функции публичной части сайта: форматирование чисел, дат и денег,
 * названия ресурсов, экранирование HTML, маска телефона.
 * Подключается первым; функции доступны через объект window.Helpers.
 */
(function () {
  'use strict';

  /** Ресурсы: подпись, название для карточек, CSS-модификатор бейджа и иконка. */
  const RESOURCES = {
    electricity: { label: 'Электричество', title: 'Электроэнергия', unit: 'кВт·ч', icon: 'assets/img/flash.png', color: '#fbbf24' },
    water: { label: 'Вода', title: 'Вода', unit: 'м³', icon: 'assets/img/blood-drop.png', color: '#0ea5e9' },
    gas: { label: 'Газ', title: 'Газ', unit: 'м³', icon: 'assets/img/flame.png', color: '#f97316' },
  };

  /** Статусы показаний — те же, что в админ-панели. */
  const READING_STATUSES = {
    pending: { label: 'На проверке', tone: 'warning' },
    approved: { label: 'Принято', tone: 'success' },
    rejected: { label: 'Отклонено', tone: 'error' },
  };

  const RECEIPT_STATUSES = {
    paid: { label: 'Оплачена', tone: 'success' },
    unpaid: { label: 'Не оплачена', tone: 'warning' },
    overdue: { label: 'Просрочена', tone: 'error' },
  };

  const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const MONTHS_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

  /**
   * Экранирование HTML. Всё, что пришло с сервера (ФИО, комментарии оператора, адрес),
   * вставляется в разметку только через esc() — иначе текст вида <script> выполнился бы (XSS).
   */
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }

  /** 1234.5 → «1 234,5» (до 3 знаков после запятой, лишние нули убираются). */
  function formatNumber(value, maxFraction = 3) {
    return Number(value || 0).toLocaleString('ru-RU', { maximumFractionDigits: maxFraction });
  }

  /** 1250 → «1 250 ₽», 525.5 → «525,50 ₽». */
  function formatMoney(value) {
    const n = Number(value || 0);
    return n.toLocaleString('ru-RU', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + ' ₽';
  }

  /** '2026-12-07' → '07.12.2026' */
  function formatDate(iso) {
    if (!iso) return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
  }

  /** '2026-11' → 'ноябрь 2026' */
  function monthName(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }

  /** Сегодняшняя дата в формате ГГГГ-ММ-ДД (по местному времени, а не UTC). */
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Бейдж ресурса: <span class="resource-badge resource-badge--water">Вода</span> */
  function resourceBadge(resource) {
    const r = RESOURCES[resource];
    return `<span class="resource-badge resource-badge--${esc(resource)}">${esc(r ? r.label : resource)}</span>`;
  }

  /** Бейдж статуса показания или квитанции. */
  function statusBadge(status, map = READING_STATUSES) {
    const s = map[status] || { label: status, tone: 'muted' };
    return `<span class="status-badge status-badge--${s.tone}">${esc(s.label)}</span>`;
  }

  /**
   * Маска телефона: по мере ввода приводит номер к виду +7 (900) 000-00-01.
   * Ввод с 8 или без кода страны тоже понимается: 8900… и 900… → +7 (900) …
   */
  function formatPhone(raw) {
    let digits = String(raw).replace(/\D/g, '');
    if (digits.startsWith('8')) digits = '7' + digits.slice(1);
    if (digits && !digits.startsWith('7')) digits = '7' + digits;
    digits = digits.slice(0, 11);
    if (!digits) return '';
    let out = '+7';
    if (digits.length > 1) out += ' (' + digits.slice(1, 4);
    if (digits.length >= 4) out += ') ' + digits.slice(4, 7);
    if (digits.length >= 7) out += '-' + digits.slice(7, 9);
    if (digits.length >= 9) out += '-' + digits.slice(9, 11);
    return out;
  }

  /** Номер введён полностью (11 цифр)? */
  function isPhoneComplete(value) {
    return String(value).replace(/\D/g, '').length === 11;
  }

  window.Helpers = {
    RESOURCES, READING_STATUSES, RECEIPT_STATUSES, MONTHS, MONTHS_GEN, MONTHS_SHORT,
    esc, formatNumber, formatMoney, formatDate, monthName, today, resourceBadge, statusBadge,
    formatPhone, isPhoneComplete,
  };
})();
