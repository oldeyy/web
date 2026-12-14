<script setup>
import { computed, reactive, ref } from 'vue'
import { useUsersStore } from '@/stores/users'
import { useAuthStore } from '@/stores/auth'
import { useListQuery } from '@/composables/useListQuery'
import StatusBadge from '@/components/StatusBadge.vue'
import BaseModal from '@/components/BaseModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SortableTh from '@/components/SortableTh.vue'
import AppPagination from '@/components/AppPagination.vue'
import { USER_ROLES, USER_STATUSES, formatDate } from '@/utils/format'
import { formatPhone, isPhoneComplete } from '@/utils/phone'

const store = useUsersStore()
const authStore = useAuthStore()

/*
 * Права в интерфейсе (ПР №11). Кнопки управления видит только администратор;
 * сервер дополнительно проверяет роль в каждом запросе, поэтому скрытие кнопок — не единственная защита.
 */
const canManage = computed(() => authStore.can('users.manage'))
const canNotify = computed(() => authStore.can('users.notify'))
const isMe = (user) => user.id === authStore.user?.id

/** Что может каждая роль — показывается в форме смены роли. */
const ROLE_HINTS = {
  admin: 'Все разделы, управление пользователями и ролями, тарифы, журнал действий',
  operator: 'Показания, счётчики, квитанции, уведомления абонентам; без управления пользователями',
  abonent: 'Только публичный сайт: передача показаний и квитанции; вход в админ-панель запрещён',
}

// Постраничный список с сервера; фильтры по роли и статусу, поиск по ФИО, телефону, счёту, адресу
const list = useListQuery({ sort: 'name', order: 'asc', role: '', status: '' }, (params, options) =>
  store.fetchPage(params, options),
)
const { params } = list

const busy = ref(false)
const notice = ref('')

/** Выполнить изменение, перезагрузить страницу списка и показать сообщение об успехе. */
async function run(action, successText) {
  busy.value = true
  notice.value = ''
  try {
    await action()
    await list.reload()
    notice.value = successText
    return true
  } catch {
    return false // текст ошибки — в store.actionError
  } finally {
    busy.value = false
  }
}

// ---------- Смена роли ----------
const roleTarget = ref(null)
const newRole = ref('')

function openRole(user) {
  store.actionError = null
  roleTarget.value = user
  newRole.value = user.role
}

async function saveRole() {
  const user = roleTarget.value
  if (
    await run(
      () => store.setRole(user.id, newRole.value),
      `Роль пользователя «${user.name}» изменена: ${USER_ROLES[user.role]} → ${USER_ROLES[newRole.value]}`,
    )
  ) {
    roleTarget.value = null
  }
}

// ---------- Блокировка и удаление (с подтверждением) ----------
const blocking = ref(null)
const deleting = ref(null)

async function confirmBlock() {
  const user = blocking.value
  const block = user.status === 'active'
  await run(
    () => store.setStatus(user.id, block ? 'blocked' : 'active'),
    block
      ? `Пользователь «${user.name}» заблокирован`
      : `Пользователь «${user.name}» разблокирован`,
  )
  blocking.value = null
}

async function confirmDelete() {
  const user = deleting.value
  await run(() => store.remove(user.id), `Пользователь «${user.name}» удалён`)
  deleting.value = null
}

// ---------- Новый сотрудник ----------
const creating = ref(false)
const staff = reactive({ name: '', phone: '', password: '', role: 'operator' })
const staffTouched = ref(false)

const staffErrors = computed(() => ({
  name: staff.name.trim().length >= 3 ? '' : 'Введите ФИО',
  phone: isPhoneComplete(staff.phone) ? '' : 'Введите номер полностью',
  password: staff.password.length >= 8 ? '' : 'Пароль — не менее 8 символов',
}))

function openCreate() {
  store.actionError = null
  Object.assign(staff, { name: '', phone: '', password: '', role: 'operator' })
  staffTouched.value = false
  creating.value = true
}

async function saveStaff() {
  staffTouched.value = true
  if (Object.values(staffErrors.value).some(Boolean)) return
  if (await run(() => store.createStaff({ ...staff }), `Сотрудник «${staff.name}» добавлен`)) {
    creating.value = false
  }
}

// ---------- Уведомления ----------
const notifyTarget = ref(undefined) // undefined — окно закрыто, null — рассылка всем
const message = ref('')

function openNotify(user = null) {
  notifyTarget.value = user
  message.value = 'Напоминаем: показания счётчиков принимаются с 15 по 25 число месяца.'
}

async function sendNotify() {
  const target = notifyTarget.value
  try {
    await store.notify(target?.id ?? null, message.value)
  } catch {
    return
  }
  notice.value = target
    ? `Уведомление отправлено: ${target.name}`
    : 'Рассылка отправлена всем абонентам'
  notifyTarget.value = undefined
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Пользователи</h1>
        <p>Абоненты и сотрудники: роли, блокировка, уведомления</p>
      </div>
      <div class="page-header__actions">
        <button v-if="canNotify" class="btn btn--secondary" @click="openNotify()">
          ✉ Рассылка всем
        </button>
        <!-- Кнопка видна только администратору (users.manage) -->
        <button v-if="canManage" class="btn btn--primary" @click="openCreate">
          + Добавить сотрудника
        </button>
      </div>
    </div>

    <div v-if="!canManage" class="alert alert--info action-error">
      Вы вошли как «{{ USER_ROLES[authStore.user?.role] }}»: смена ролей, блокировка и удаление
      пользователей доступны только администратору.
    </div>
    <div v-if="notice" class="alert alert--success action-error">{{ notice }}</div>
    <div
      v-if="store.actionError && !roleTarget && !creating"
      class="alert alert--error action-error"
    >
      {{ store.actionError }}
    </div>

    <div class="card">
      <div class="filters">
        <input
          :value="params.q"
          class="input"
          type="search"
          placeholder="ФИО, телефон, лицевой счёт или адрес"
          @input="list.setSearch($event.target.value)"
        />
        <select
          :value="params.role"
          class="select"
          aria-label="Роль"
          @change="list.setFilter('role', $event.target.value)"
        >
          <option value="">Все роли</option>
          <option v-for="(label, key) in USER_ROLES" :key="key" :value="key">{{ label }}</option>
        </select>
        <select
          :value="params.status"
          class="select"
          aria-label="Статус"
          @change="list.setFilter('status', $event.target.value)"
        >
          <option value="">Все статусы</option>
          <option v-for="(st, key) in USER_STATUSES" :key="key" :value="key">{{ st.label }}</option>
        </select>
      </div>

      <div v-if="store.error" class="alert alert--error">{{ store.error }}</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <SortableTh
                field="name"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                ФИО
              </SortableTh>
              <th>Телефон</th>
              <th>Лицевой счёт</th>
              <th>Адрес</th>
              <SortableTh
                field="createdAt"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Регистрация
              </SortableTh>
              <SortableTh
                field="role"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Роль
              </SortableTh>
              <SortableTh
                field="status"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Статус
              </SortableTh>
              <th class="num">Действия</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in store.page.data" :key="u.id">
              <td>
                <strong>{{ u.name }}</strong>
                <span v-if="isMe(u)" class="badge badge--muted me">это вы</span>
              </td>
              <td>{{ u.phone }}</td>
              <td>{{ u.account }}</td>
              <td>{{ u.address }}</td>
              <td>{{ formatDate(u.createdAt) }}</td>
              <td>
                <span :class="['badge', `role--${u.role}`]">{{ USER_ROLES[u.role] }}</span>
              </td>
              <td><StatusBadge :value="u.status" :dictionary="USER_STATUSES" /></td>
              <td>
                <div class="actions">
                  <button
                    v-if="canNotify && u.role === 'abonent'"
                    class="btn btn--sm btn--ghost"
                    title="Отправить уведомление"
                    @click="openNotify(u)"
                  >
                    ✉
                  </button>
                  <!-- Управление — только администратору и не над собой (сервер это тоже запрещает) -->
                  <template v-if="canManage && !isMe(u)">
                    <button
                      class="btn btn--sm btn--secondary"
                      title="Сменить роль"
                      @click="openRole(u)"
                    >
                      Роль
                    </button>
                    <button
                      class="btn btn--sm btn--secondary"
                      :title="u.status === 'active' ? 'Заблокировать' : 'Разблокировать'"
                      @click="blocking = u"
                    >
                      {{ u.status === 'active' ? 'Блок.' : 'Разблок.' }}
                    </button>
                    <button class="btn btn--sm btn--ghost" title="Удалить" @click="deleting = u">
                      🗑
                    </button>
                  </template>
                </div>
              </td>
            </tr>
            <tr v-if="!store.loading && !store.page.data.length">
              <td colspan="8" class="table-empty">Пользователи не найдены</td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination
        v-if="store.page.meta"
        :meta="store.page.meta"
        @update:page="list.setPage"
        @update:per-page="list.setPerPage"
      />
    </div>

    <!-- Форма смены роли -->
    <BaseModal v-if="roleTarget" :title="`Роль: ${roleTarget.name}`" @close="roleTarget = null">
      <form @submit.prevent="saveRole">
        <div v-if="store.actionError" class="alert alert--error action-error">
          {{ store.actionError }}
        </div>
        <fieldset class="roles">
          <legend class="visually-hidden">Роль пользователя</legend>
          <label
            v-for="(label, key) in USER_ROLES"
            :key="key"
            :class="['role-option', { 'role-option--active': newRole === key }]"
          >
            <input v-model="newRole" type="radio" name="role" :value="key" />
            <span>
              <strong>{{ label }}</strong>
              <small>{{ ROLE_HINTS[key] }}</small>
            </span>
          </label>
        </fieldset>
        <div class="form-actions">
          <button type="button" class="btn btn--secondary" @click="roleTarget = null">
            Отмена
          </button>
          <button
            type="submit"
            class="btn btn--primary"
            :disabled="busy || newRole === roleTarget.role"
          >
            Сохранить роль
          </button>
        </div>
      </form>
    </BaseModal>

    <ConfirmDialog
      v-if="blocking"
      :title="
        blocking.status === 'active'
          ? 'Заблокировать пользователя?'
          : 'Разблокировать пользователя?'
      "
      :message="
        blocking.status === 'active'
          ? `«${blocking.name}» не сможет войти, а уже выданный ему токен перестанет действовать при следующем запросе.`
          : `«${blocking.name}» снова сможет входить в систему.`
      "
      :confirm-label="blocking.status === 'active' ? 'Заблокировать' : 'Разблокировать'"
      :busy="busy"
      @confirm="confirmBlock"
      @cancel="blocking = null"
    />

    <ConfirmDialog
      v-if="deleting"
      title="Удалить пользователя?"
      :message="`Учётная запись «${deleting.name}» будет удалена. Абонента со счётчиками удалить нельзя — его можно только заблокировать.`"
      :busy="busy"
      @confirm="confirmDelete"
      @cancel="deleting = null"
    />

    <!-- Новый сотрудник -->
    <BaseModal v-if="creating" title="Новый сотрудник" @close="creating = false">
      <form novalidate @submit.prevent="saveStaff">
        <div v-if="store.actionError" class="alert alert--error action-error">
          {{ store.actionError }}
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="s-name">ФИО</label>
            <input id="s-name" v-model="staff.name" class="input" />
            <span v-if="staffTouched && staffErrors.name" class="field__error">{{
              staffErrors.name
            }}</span>
          </div>
          <div class="field">
            <label for="s-phone">Телефон (логин)</label>
            <input
              id="s-phone"
              :value="staff.phone"
              class="input"
              type="tel"
              placeholder="+7 (900) 000-00-00"
              @input="staff.phone = formatPhone($event.target.value)"
            />
            <span v-if="staffTouched && staffErrors.phone" class="field__error">{{
              staffErrors.phone
            }}</span>
          </div>
          <div class="field">
            <label for="s-password">Пароль</label>
            <input
              id="s-password"
              v-model="staff.password"
              class="input"
              type="text"
              autocomplete="new-password"
            />
            <span v-if="staffTouched && staffErrors.password" class="field__error">
              {{ staffErrors.password }}
            </span>
            <span v-else class="field__hint"
              >Не менее 8 символов; на сервере хранится только хэш</span
            >
          </div>
          <div class="field">
            <label for="s-role">Роль</label>
            <select id="s-role" v-model="staff.role" class="select">
              <option value="operator">{{ USER_ROLES.operator }}</option>
              <option value="admin">{{ USER_ROLES.admin }}</option>
            </select>
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--secondary" @click="creating = false">Отмена</button>
          <button type="submit" class="btn btn--primary" :disabled="busy">Добавить</button>
        </div>
      </form>
    </BaseModal>

    <BaseModal
      v-if="notifyTarget !== undefined"
      :title="notifyTarget ? `Уведомление: ${notifyTarget.name}` : 'Рассылка всем абонентам'"
      @close="notifyTarget = undefined"
    >
      <form @submit.prevent="sendNotify">
        <div class="field">
          <label for="message">Текст уведомления</label>
          <textarea id="message" v-model="message" class="textarea" rows="4" required></textarea>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--secondary" @click="notifyTarget = undefined">
            Отмена
          </button>
          <button type="submit" class="btn btn--primary">Отправить</button>
        </div>
      </form>
    </BaseModal>
  </section>
</template>

<style scoped>
.page-header__actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.me {
  margin-left: 0.35rem;
}

/* Цвет бейджа роли */
.role--admin {
  background: #ede9fe;
  color: #6d28d9;
}

.role--operator {
  background: var(--primary-light);
  color: var(--primary-dark);
}

.role--abonent {
  background: var(--gray-100);
  color: var(--gray-600);
}

.roles {
  border: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.role-option {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  padding: 0.75rem;
  border: 1px solid var(--gray-200);
  border-radius: var(--radius-md);
  cursor: pointer;
}

.role-option--active {
  border-color: var(--primary);
  background: var(--primary-light);
}

.role-option small {
  display: block;
  color: var(--gray-600);
}
</style>
