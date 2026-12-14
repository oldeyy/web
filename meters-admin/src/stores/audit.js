import { createCrudStore } from './createCrudStore'

/** Журнал действий сотрудников (ПР №11): только чтение, постраничный список GET /audit-log. */
export const useAuditStore = createCrudStore('audit', '/audit-log')
