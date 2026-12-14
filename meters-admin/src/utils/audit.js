/**
 * Русские названия действий из журнала (ПР №11).
 * Сервер хранит короткие коды (reading.approve), а пользователю показываем понятный текст.
 */
export const AUDIT_ACTIONS = {
  'auth.login': 'Вход в админ-панель',
  'auth.logout': 'Выход из админ-панели',
  'cabinet.login': 'Вход абонента в личный кабинет',
  'cabinet.logout': 'Выход абонента из личного кабинета',
  'reading.submit': 'Показание передано абонентом',
  'reading.create': 'Добавлено показание',
  'reading.update': 'Изменено показание',
  'reading.approve': 'Показание принято',
  'reading.reject': 'Показание отклонено',
  'reading.pending': 'Показание возвращено на проверку',
  'reading.delete': 'Показание удалено',
  'reading.photo': 'Загружено фото счётчика',
  'reading.photo_delete': 'Удалено фото счётчика',
  'meter.create': 'Добавлен счётчик',
  'meter.update': 'Изменён счётчик',
  'meter.delete': 'Удалён счётчик',
  'user.create': 'Создан сотрудник',
  'user.update': 'Изменён профиль пользователя',
  'user.role': 'Изменена роль',
  'user.block': 'Пользователь заблокирован',
  'user.unblock': 'Пользователь разблокирован',
  'user.delete': 'Пользователь удалён',
  'tariff.create': 'Добавлен тариф',
  'tariff.update': 'Изменён тариф',
  'tariff.delete': 'Удалён тариф',
  'receipt.update': 'Изменён статус квитанции',
  'notification.send': 'Отправлено уведомление',
}

/** Группы для фильтра журнала: ?action=reading покажет все действия с показаниями. */
export const AUDIT_GROUPS = {
  auth: 'Вход и выход',
  cabinet: 'Личный кабинет абонентов',
  reading: 'Показания',
  meter: 'Счётчики',
  user: 'Пользователи',
  tariff: 'Тарифы',
  receipt: 'Квитанции',
  notification: 'Уведомления',
}

/** Цвет бейджа действия: удаление и блокировка — красные, вход — серый, остальное — синее. */
export function auditTone(action) {
  if (/delete|block|reject/.test(action) && !action.includes('unblock')) return 'error'
  if (action.startsWith('auth.') || action.startsWith('cabinet.')) return 'muted'
  if (/approve|create|unblock/.test(action)) return 'success'
  return 'warning'
}
