/**
 * Страница «Передать показания» (input.html).
 *
 * 1. Загружает счётчики абонента: GET /api/cabinet/meters.
 *    Для каждого сервер присылает последнее принятое показание, тариф, срок поверки,
 *    показание «на проверке» и можно ли сейчас передавать показания (canSubmit / blockReason).
 * 2. При вводе считает расход и сумму: (текущее − предыдущее) × тариф.
 * 3. Отправляет POST /api/cabinet/readings { meterId, current, date, responsible }.
 *    Сервер повторяет все проверки — браузерной проверке доверять нельзя.
 * 4. Если выбрано фото — отправляет его вторым запросом:
 *    POST /api/cabinet/readings/{id}/photo (multipart/form-data, поле photo).
 *
 * Ссылка input.html?meter=2 сразу выбирает счётчик с id 2 (с главной страницы).
 */
(function () {
  'use strict';

  const H = window.Helpers;
  const Api = window.Api;
  const user = window.Cabinet.user;
  if (!user) return; // нет входа — cabinet.js уже отправил на login.html

  const $ = (id) => document.getElementById(id);
  const form = $('meterReadingForm');
  const meterSelect = $('meterSelect');
  const prevReading = $('prevReading');
  const currentReading = $('currentReading');
  const readingDate = $('readingDate');
  const responsible = $('responsible');
  const photoInput = $('photoInput');
  const submitBtn = $('submitBtn');

  let meters = [];       // счётчики с сервера
  let meter = null;      // выбранный счётчик

  // Поля формы и id их блоков с ошибкой (ключи — как в ответе сервера 422: fields.current и т. д.)
  const FIELDS = {
    meterId: [meterSelect, 'meterError'],
    current: [currentReading, 'currentError'],
    date: [readingDate, 'dateError'],
    responsible: [responsible, 'responsibleError'],
    photo: [photoInput, 'photoError'],
  };

  function setError(field, text) {
    const [input, errorId] = FIELDS[field];
    const el = $(errorId);
    if (text) el.textContent = text;
    el.classList.toggle('is-visible', Boolean(text));
    input.classList.toggle('is-invalid', Boolean(text));
  }

  function clearErrors() {
    Object.keys(FIELDS).forEach((f) => setError(f, ''));
  }

  function showAlert(el, text, tone) {
    el.innerHTML = text;
    el.className = 'alert alert--' + tone;
    el.hidden = !text;
  }

  // ---------------------------------------------------------------- загрузка счётчиков

  async function loadMeters() {
    try {
      meters = await Api.get('/cabinet/meters');
    } catch (err) {
      showAlert($('pageAlert'), H.esc('Не удалось загрузить счётчики: ' + err.message), 'error');
      meterSelect.innerHTML = '<option value="">Нет данных</option>';
      return;
    }

    if (!meters.length) {
      meterSelect.innerHTML = '<option value="">Счётчики не найдены</option>';
      showAlert($('pageAlert'), 'За вашим лицевым счётом не закреплено ни одного счётчика. Обратитесь в управляющую компанию.', 'info');
      submitBtn.disabled = true;
      return;
    }

    // В подписи — номер и ресурс; заблокированные счётчики помечаем, но не скрываем,
    // чтобы абонент увидел причину (например, истёкшую поверку)
    meterSelect.innerHTML = '<option value="">Выберите счетчик</option>' + meters.map((m) => {
      const r = H.RESOURCES[m.resource];
      const mark = !m.canSubmit ? ' — приём закрыт' : m.pending ? ' — на проверке' : m.submittedThisMonth ? ' — передано' : '';
      return `<option value="${m.id}">${H.esc(m.number)} (${H.esc(r ? r.label : m.resource)})${mark}</option>`;
    }).join('');

    // ?meter=ID из адреса, иначе — первый счётчик, по которому ещё не передавали в этом месяце
    const fromUrl = new URLSearchParams(location.search).get('meter');
    const preselect = meters.find((m) => String(m.id) === fromUrl)
      || meters.find((m) => m.canSubmit && !m.submittedThisMonth);
    if (preselect) meterSelect.value = String(preselect.id);
    selectMeter();
  }

  /** Сроки приёма: напоминание вверху страницы (окно приёма с 15 по 25 число). */
  function showDeadline() {
    const day = new Date().getDate();
    if (day < 15) {
      showAlert($('pageAlert'), 'Рекомендуемый срок передачи показаний — с 15 по 25 число. Передать можно и сейчас — показание учтётся в этом месяце.', 'info');
    } else if (day <= 25) {
      showAlert($('pageAlert'), `Идёт приём показаний: до 25 ${H.MONTHS_GEN[new Date().getMonth()]} включительно.`, 'info');
    } else {
      showAlert($('pageAlert'), 'Срок передачи показаний за этот месяц (25 число) прошёл. Показание будет принято, но начисление может быть сделано по среднему.', 'warning');
    }
  }

  // ---------------------------------------------------------------- выбор счётчика

  function selectMeter() {
    meter = meters.find((m) => String(m.id) === meterSelect.value) || null;
    clearErrors();
    const meterAlert = $('meterAlert');

    if (!meter) {
      ['meterType', 'meterTariff', 'meterAddress', 'meterLastCheck'].forEach((id) => { $(id).textContent = '—'; });
      prevReading.value = '';
      $('prevHint').textContent = '';
      showAlert(meterAlert, '', 'info');
      calculateTotal();
      return;
    }

    const r = H.RESOURCES[meter.resource];
    $('meterType').textContent = r ? r.title : meter.resource;
    $('meterTariff').textContent = meter.tariff === null ? 'не задан' : H.formatNumber(meter.tariff, 2);
    $('tariffUnit').textContent = 'руб./' + meter.unit;
    $('meterAddress').textContent = user.address || '—';
    $('meterLastCheck').textContent = H.formatDate(meter.verifiedUntil);
    $('unitLabel').textContent = meter.unit;

    // Предыдущее показание — последнее принятое оператором (или 0 для нового счётчика)
    prevReading.value = meter.lastValue === null ? '0' : H.formatNumber(meter.lastValue);
    $('prevHint').textContent = meter.lastDate
      ? 'Принято ' + H.formatDate(meter.lastDate)
      : 'Принятых показаний ещё нет — расход считается от нуля';

    // Дату нельзя выбрать раньше последнего принятого показания и позже сегодняшнего дня
    readingDate.min = meter.lastDate || '';
    readingDate.max = H.today();
    currentReading.min = meter.lastValue || 0;

    // Предупреждения
    if (!meter.canSubmit) {
      showAlert(meterAlert, '⚠ ' + H.esc(meter.blockReason), 'error');
    } else if (meter.pending) {
      showAlert(meterAlert, `По этому счётчику уже передано показание <strong>${H.formatNumber(meter.pending.current)}</strong> `
        + `от ${H.formatDate(meter.pending.date)} — оно ещё на проверке. Если отправить новое, оно заменит прежнее.`, 'warning');
    } else if (meter.submittedThisMonth) {
      showAlert(meterAlert, 'В этом месяце показание по счётчику уже принято. Новое показание тоже будет отправлено на проверку.', 'info');
    } else {
      showAlert(meterAlert, '', 'info');
    }

    const blocked = !meter.canSubmit;
    [currentReading, readingDate, responsible, photoInput, submitBtn].forEach((el) => { el.disabled = blocked; });
    calculateTotal();
  }

  // ---------------------------------------------------------------- расчёт суммы

  function prevValue() {
    return meter && meter.lastValue !== null ? Number(meter.lastValue) : 0;
  }

  function calculateTotal() {
    const curr = parseFloat(currentReading.value);
    let consumption = 0;
    if (meter && !Number.isNaN(curr) && curr >= prevValue()) {
      consumption = curr - prevValue();
    }
    const amount = meter && meter.tariff ? consumption * meter.tariff : 0;
    $('consumptionValue').textContent = H.formatNumber(consumption);
    $('totalAmount').textContent = H.formatNumber(amount, 2);
    return { consumption, amount };
  }

  /** Проверка в браузере — те же правила, что на сервере, чтобы не ждать ответа. */
  function validate() {
    clearErrors();
    let ok = true;
    if (!meter) {
      setError('meterId', 'Выберите счётчик');
      return false;
    }
    const curr = parseFloat(currentReading.value);
    if (currentReading.value === '' || Number.isNaN(curr)) {
      setError('current', 'Введите текущее показание');
      ok = false;
    } else if (curr < prevValue()) {
      setError('current', `Показание не может быть меньше предыдущего (${H.formatNumber(prevValue())})`);
      ok = false;
    }
    if (!readingDate.value) {
      setError('date', 'Укажите дату снятия');
      ok = false;
    } else if (readingDate.value > H.today()) {
      setError('date', 'Дата снятия не может быть в будущем');
      ok = false;
    } else if (meter.lastDate && readingDate.value < meter.lastDate) {
      setError('date', `Дата раньше последнего принятого показания (${H.formatDate(meter.lastDate)})`);
      ok = false;
    }
    const file = photoInput.files[0];
    if (file && file.size > 5 * 1024 * 1024) {
      setError('photo', 'Размер файла — не более 5 МБ');
      ok = false;
    }
    return ok;
  }

  // ---------------------------------------------------------------- отправка

  async function submit(e) {
    e.preventDefault();
    form.classList.add('was-validated');
    if (!validate()) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Отправляем…';
    const file = photoInput.files[0];
    const sentMeter = meter;

    try {
      const reading = await Api.post('/cabinet/readings', {
        meterId: meter.id,
        current: parseFloat(currentReading.value),
        date: readingDate.value,
        responsible: responsible.value.trim(),
      });

      // Фото — отдельным запросом: показание уже сохранено, даже если фото не загрузится
      let photoMessage = '';
      if (file) {
        const data = new FormData();
        data.append('photo', file);
        try {
          await Api.post(`/cabinet/readings/${reading.id}/photo`, data);
          photoMessage = ['Фото счётчика приложено.', 'success'];
        } catch (err) {
          photoMessage = ['Показание сохранено, но фото не загрузилось: ' + err.message, 'warning'];
        }
      }

      showSuccess(sentMeter, reading, photoMessage);
    } catch (err) {
      if (err.status === 422) {
        // Ошибки полей от сервера — под соответствующими полями
        Object.entries(err.fields).forEach(([field, text]) => {
          if (FIELDS[field]) setError(field, text);
        });
        if (!Object.keys(err.fields).some((f) => FIELDS[f])) showAlert($('pageAlert'), H.esc(err.message), 'error');
      } else {
        showAlert($('pageAlert'), H.esc(err.message), 'error');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Отправить показания';
    }
  }

  function showSuccess(sentMeter, reading, photoMessage) {
    $('formContainer').hidden = true;
    $('pageAlert').hidden = true;
    $('successContainer').hidden = false;
    $('successTitle').textContent = reading.replaced ? 'Показание обновлено!' : 'Показания успешно переданы!';
    $('successText').textContent = reading.replaced
      ? 'Прежнее показание на проверке заменено новым. Оператор проверит его в ближайшее время.'
      : 'Показание отправлено в управляющую компанию и ожидает проверки оператором.';
    $('successMeter').textContent = `№ ${sentMeter.number} (${H.RESOURCES[sentMeter.resource].label})`;
    // Расход и сумму берём из ответа сервера — это то, что реально записано в базу
    $('successConsumption').textContent = H.formatNumber(reading.consumption);
    $('successUnit').textContent = sentMeter.unit;
    $('successAmount').textContent = H.formatNumber(reading.amount, 2);
    showAlert($('photoResult'), photoMessage ? H.esc(photoMessage[0]) : '', photoMessage ? photoMessage[1] : 'info');
  }

  function resetForm() {
    form.reset();
    form.classList.remove('was-validated');
    clearErrors();
    readingDate.value = H.today();
    responsible.value = user.name;
    $('photoPreview').hidden = true;
  }

  // ---------------------------------------------------------------- события

  meterSelect.addEventListener('change', selectMeter);
  currentReading.addEventListener('input', () => {
    calculateTotal();
    if (form.classList.contains('was-validated')) validate();
  });
  readingDate.addEventListener('change', () => {
    if (form.classList.contains('was-validated')) validate();
  });

  // Предпросмотр выбранного фото (файл читается в браузере, на сервер пока не отправляется)
  photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    const preview = $('photoPreview');
    setError('photo', '');
    if (!file) {
      preview.hidden = true;
      return;
    }
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  });

  form.addEventListener('submit', submit);

  $('cancelBtn').addEventListener('click', () => {
    resetForm();
    meterSelect.value = '';
    selectMeter();
  });

  // «Передать ещё» — обновляем список (у счётчика теперь есть показание на проверке)
  $('anotherReadingBtn').addEventListener('click', async () => {
    $('successContainer').hidden = true;
    $('formContainer').hidden = false;
    resetForm();
    showDeadline();
    await loadMeters();
  });

  resetForm();
  showDeadline();
  loadMeters();
})();
