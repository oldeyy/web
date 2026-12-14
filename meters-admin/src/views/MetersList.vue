<script setup>
import { computed, onMounted, ref } from 'vue'
import { useMetersStore } from '@/stores/meters'
import { useUsersStore } from '@/stores/users'
import { useListQuery } from '@/composables/useListQuery'
import ResourceBadge from '@/components/ResourceBadge.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import BaseModal from '@/components/BaseModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SortableTh from '@/components/SortableTh.vue'
import AppPagination from '@/components/AppPagination.vue'
import { RESOURCES, METER_STATUSES, formatDate } from '@/utils/format'

const store = useMetersStore()
const usersStore = useUsersStore()

// Постраничный список с сервера; параметры — в адресной строке (ПР №10)
const list = useListQuery(
  { sort: 'number', order: 'asc', resource: '', status: '' },
  (params, options) => store.fetchPage(params, options),
)
const { params } = list

const editing = ref(null) // редактируемая запись (null — модальное окно закрыто)
const deleting = ref(null) // счётчик, ожидающий подтверждения удаления
const busy = ref(false)

const abonents = computed(() => usersStore.items.filter((u) => u.role === 'abonent'))

onMounted(() => {
  usersStore.fetchAll() // список абонентов для формы (из кеша, если уже загружен)
})

function openForm(meter = null) {
  store.actionError = null
  editing.value = meter
    ? { ...meter }
    : {
        number: '',
        resource: 'water',
        userId: '',
        installedAt: '',
        verifiedUntil: '',
        status: 'active',
      }
}

async function save() {
  const { id, number, resource, userId, installedAt, verifiedUntil, status } = editing.value
  const payload = { number, resource, userId: Number(userId), installedAt, verifiedUntil, status }
  busy.value = true
  try {
    if (id) await store.update(id, payload)
    else await store.create(payload)
    editing.value = null
    await list.reload() // новый счётчик должен появиться в списке на своём месте
  } catch {
    // ошибка (например, дубликат номера) показывается в модальном окне
  } finally {
    busy.value = false
  }
}

async function confirmDelete() {
  busy.value = true
  try {
    await store.remove(deleting.value.id)
    await list.reload()
  } catch {
    // например, 409: у счётчика есть показания — текст ошибки над таблицей
  } finally {
    busy.value = false
    deleting.value = null
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>Счётчики</h1>
        <p>Приборы учёта абонентов и сроки их поверки</p>
      </div>
      <button class="btn btn--primary" @click="openForm()">+ Добавить счётчик</button>
    </div>

    <div v-if="store.actionError && !editing" class="alert alert--error action-error">
      {{ store.actionError }}
    </div>
    <div class="card">
      <div class="filters">
        <input
          :value="params.q"
          class="input"
          type="search"
          placeholder="№ счётчика, абонент или адрес"
          @input="list.setSearch($event.target.value)"
        />
        <select
          :value="params.resource"
          class="select"
          aria-label="Ресурс"
          @change="list.setFilter('resource', $event.target.value)"
        >
          <option value="">Все ресурсы</option>
          <option v-for="(r, key) in RESOURCES" :key="key" :value="key">{{ r.label }}</option>
        </select>
        <select
          :value="params.status"
          class="select"
          aria-label="Статус"
          @change="list.setFilter('status', $event.target.value)"
        >
          <option value="">Все статусы</option>
          <option v-for="(st, key) in METER_STATUSES" :key="key" :value="key">
            {{ st.label }}
          </option>
        </select>
      </div>

      <div v-if="store.error" class="alert alert--error">{{ store.error }}</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <SortableTh
                field="number"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                № счётчика
              </SortableTh>
              <SortableTh
                field="resource"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Ресурс
              </SortableTh>
              <SortableTh
                field="userName"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Абонент
              </SortableTh>
              <th>Адрес</th>
              <SortableTh
                field="installedAt"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Установлен
              </SortableTh>
              <SortableTh
                field="verifiedUntil"
                :sort="params.sort"
                :order="params.order"
                @sort="list.setSort"
              >
                Поверка до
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
            <tr v-for="m in store.page.data" :key="m.id">
              <td>
                <strong>{{ m.number }}</strong>
              </td>
              <td><ResourceBadge :resource="m.resource" /></td>
              <td>{{ m.userName }}</td>
              <td>{{ m.address }}</td>
              <td>{{ formatDate(m.installedAt) }}</td>
              <td>{{ formatDate(m.verifiedUntil) }}</td>
              <td><StatusBadge :value="m.status" :dictionary="METER_STATUSES" /></td>
              <td>
                <div class="actions">
                  <button class="btn btn--sm btn--ghost" title="Редактировать" @click="openForm(m)">
                    ✎
                  </button>
                  <button class="btn btn--sm btn--ghost" title="Удалить" @click="deleting = m">
                    🗑
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!store.loading && !store.page.data.length">
              <td colspan="8" class="table-empty">Счётчики не найдены</td>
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

    <ConfirmDialog
      v-if="deleting"
      title="Удалить счётчик?"
      :message="`Счётчик № ${deleting.number} (${deleting.userName}) будет удалён. Если по нему уже есть показания, сервер запретит удаление — такой счётчик нужно вывести из эксплуатации.`"
      :busy="busy"
      @confirm="confirmDelete"
      @cancel="deleting = null"
    />

    <BaseModal
      v-if="editing"
      :title="editing.id ? `Счётчик № ${editing.number}` : 'Новый счётчик'"
      @close="editing = null"
    >
      <form @submit.prevent="save">
        <div v-if="store.actionError" class="alert alert--error action-error">
          {{ store.actionError }}
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="m-number">Заводской номер</label>
            <input id="m-number" v-model="editing.number" class="input" required pattern="\d{5,}" />
          </div>
          <div class="field">
            <label for="m-resource">Ресурс</label>
            <select id="m-resource" v-model="editing.resource" class="select">
              <option v-for="(r, key) in RESOURCES" :key="key" :value="key">{{ r.label }}</option>
            </select>
          </div>
          <div class="field">
            <label for="m-user">Абонент</label>
            <select id="m-user" v-model="editing.userId" class="select" required>
              <option value="" disabled>Выберите абонента</option>
              <option v-for="u in abonents" :key="u.id" :value="u.id">
                {{ u.name }} (л/с {{ u.account }})
              </option>
            </select>
          </div>
          <div class="field">
            <label for="m-status">Статус</label>
            <select id="m-status" v-model="editing.status" class="select">
              <option v-for="(s, key) in METER_STATUSES" :key="key" :value="key">
                {{ s.label }}
              </option>
            </select>
          </div>
          <div class="field">
            <label for="m-installed">Дата установки</label>
            <input
              id="m-installed"
              v-model="editing.installedAt"
              class="input"
              type="date"
              required
            />
          </div>
          <div class="field">
            <label for="m-verified">Поверка действительна до</label>
            <input
              id="m-verified"
              v-model="editing.verifiedUntil"
              class="input"
              type="date"
              required
            />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--secondary" @click="editing = null">Отмена</button>
          <button type="submit" class="btn btn--primary">Сохранить</button>
        </div>
      </form>
    </BaseModal>
  </section>
</template>
