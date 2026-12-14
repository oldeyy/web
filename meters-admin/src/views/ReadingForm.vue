<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useReadingsStore } from '@/stores/readings'
import { useMetersStore } from '@/stores/meters'
import { useTariffsStore } from '@/stores/tariffs'
import { RESOURCES, READING_STATUSES, formatMoney, formatNumber } from '@/utils/format'
import { apiErrorMessage } from '@/services/errors'
import { compressImage, validateImage } from '@/utils/image'

// id приходит из адреса /readings/:id/edit (props: true в маршруте); при создании его нет
const props = defineProps({ id: { type: String, default: null } })

const router = useRouter()
const readingsStore = useReadingsStore()
const metersStore = useMetersStore()
const tariffsStore = useTariffsStore()

const isEdit = computed(() => Boolean(props.id))
const saving = ref(false)
const error = ref(null)
const touched = ref(false) // ошибки полей показываются после первой попытки сохранить

const form = reactive({
  meterId: '',
  date: new Date().toISOString().slice(0, 10),
  prev: 0,
  current: '',
  tariff: 0,
  responsible: '',
  status: 'approved',
  comment: '',
})

// ---------- Фото счётчика (ПР №10) ----------
const photoUrl = ref(null) // фото, уже сохранённое на сервере
const photoFile = ref(null) // новый файл, выбранный в форме (ещё не отправлен)
const photoPreview = ref(null) // временная ссылка для предпросмотра нового файла
const photoError = ref('')
const removePhoto = ref(false) // пользователь нажал «Удалить фото»

/** Выбран файл: проверяем тип и размер, сжимаем и показываем предпросмотр. */
async function onPhotoSelected(event) {
  const file = event.target.files[0]
  event.target.value = '' // чтобы можно было выбрать тот же файл ещё раз
  photoError.value = validateImage(file)
  if (photoError.value) return

  try {
    photoFile.value = await compressImage(file) // 5 МБ с телефона → ~300 КБ
    if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
    photoPreview.value = URL.createObjectURL(photoFile.value)
    removePhoto.value = false
  } catch (err) {
    photoError.value = err.message
  }
}

function clearPhoto() {
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
  photoFile.value = null
  photoPreview.value = null
  removePhoto.value = Boolean(photoUrl.value) // сохранённое фото удалится при сохранении формы
}

// Временную ссылку нужно освободить, когда страница закрывается, иначе файл останется в памяти
onBeforeUnmount(() => photoPreview.value && URL.revokeObjectURL(photoPreview.value))

// ---------- Вычисляемые значения и проверка полей ----------
const meter = computed(() => metersStore.items.find((m) => m.id === Number(form.meterId)))
const unit = computed(() => RESOURCES[meter.value?.resource]?.unit || '')
const consumption = computed(() => Math.max(Number(form.current) - Number(form.prev), 0))
const amount = computed(() => consumption.value * Number(form.tariff))

/** Ошибки полей (валидация на клиенте). Пустая строка — ошибки нет. */
const errors = computed(() => ({
  meterId: form.meterId ? '' : 'Выберите счётчик',
  date: !form.date
    ? 'Укажите дату'
    : form.date > new Date().toISOString().slice(0, 10)
      ? 'Дата не может быть в будущем'
      : '',
  current:
    form.current === ''
      ? 'Введите текущие показания'
      : Number(form.current) < Number(form.prev)
        ? 'Текущие показания не могут быть меньше предыдущих'
        : '',
  tariff: Number(form.tariff) > 0 ? '' : 'Тариф должен быть больше нуля',
  responsible: form.responsible.trim() ? '' : 'Укажите, кто снял показания',
  comment:
    form.status === 'rejected' && !form.comment.trim()
      ? 'Для отклонённого показания нужна причина'
      : '',
}))
const isValid = computed(() => Object.values(errors.value).every((e) => !e))
/** Ошибку поля показываем, только если пользователь уже пытался сохранить форму. */
const fieldError = (name) => (touched.value ? errors.value[name] : '')

// При выборе счётчика подставляем действующий тариф и последние принятые показания
watch(
  () => form.meterId,
  async (meterId, oldId) => {
    if (!meter.value || (isEdit.value && !oldId)) return
    const tariff = tariffsStore.items.find((t) => t.resource === meter.value.resource && !t.validTo)
    form.tariff = tariff?.price ?? 0
    // Сервер возвращает одну последнюю запись (?meterId=&status=approved&perPage=1), а не весь список
    const last = await readingsStore.lastApproved(Number(meterId))
    form.prev = last?.current ?? 0
    form.responsible = meter.value.userName || ''
  },
)

onMounted(async () => {
  // Справочники берутся из кеша Pinia: повторное открытие формы не отправляет запросы (ПР №10)
  await Promise.all([metersStore.fetchAll(), tariffsStore.fetchAll()])
  if (isEdit.value) {
    const reading = await readingsStore.fetchOne(props.id)
    Object.assign(form, reading)
    photoUrl.value = reading.photoUrl
  }
})

async function save() {
  touched.value = true
  if (!isValid.value) return
  saving.value = true
  error.value = null

  const payload = {
    meterId: Number(form.meterId),
    date: form.date,
    prev: Number(form.prev),
    current: Number(form.current),
    tariff: Number(form.tariff),
    responsible: form.responsible,
    status: form.status,
    comment: form.comment,
  }

  try {
    // 1) Сохраняем данные показания (JSON)
    const saved = isEdit.value
      ? await readingsStore.update(props.id, payload)
      : await readingsStore.create(payload)
    // 2) Отдельным запросом отправляем файл (multipart/form-data) или удаляем старое фото
    if (photoFile.value) {
      await readingsStore.uploadPhoto(saved.id, photoFile.value)
    } else if (removePhoto.value) {
      await readingsStore.deletePhoto(saved.id)
    }
    router.push('/readings')
  } catch (err) {
    error.value = apiErrorMessage(err, 'Не удалось сохранить показание')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <div>
        <h1>{{ isEdit ? `Показание № ${id}` : 'Новое показание' }}</h1>
        <p>{{ isEdit ? 'Корректировка переданных данных' : 'Ввод показаний за абонента' }}</p>
      </div>
      <RouterLink to="/readings" class="btn btn--secondary">← К списку</RouterLink>
    </div>

    <!-- novalidate: проверяем поля сами (errors), а не встроенными подсказками браузера -->
    <form class="card" novalidate @submit.prevent="save">
      <div v-if="error" class="alert alert--error" style="margin-bottom: 1rem">{{ error }}</div>

      <div class="form-grid">
        <div class="field">
          <label for="meter">Счётчик</label>
          <select id="meter" v-model="form.meterId" class="select">
            <option value="" disabled>Выберите счётчик</option>
            <option v-for="m in metersStore.items" :key="m.id" :value="m.id">
              № {{ m.number }} — {{ RESOURCES[m.resource].label }} ({{ m.userName }})
            </option>
          </select>
          <span v-if="fieldError('meterId')" class="field__error">{{ fieldError('meterId') }}</span>
        </div>
        <div class="field">
          <label for="date">Дата снятия</label>
          <input id="date" v-model="form.date" class="input" type="date" />
          <span v-if="fieldError('date')" class="field__error">{{ fieldError('date') }}</span>
        </div>
        <div class="field">
          <label for="prev">Предыдущие показания{{ unit && `, ${unit}` }}</label>
          <input id="prev" v-model="form.prev" class="input" type="number" step="0.001" min="0" />
          <span class="field__hint">Подставляются из последнего принятого показания</span>
        </div>
        <div class="field">
          <label for="current">Текущие показания{{ unit && `, ${unit}` }}</label>
          <input
            id="current"
            v-model="form.current"
            class="input"
            type="number"
            step="0.001"
            min="0"
          />
          <!-- Эта ошибка видна сразу: её полезно показать ещё до нажатия «Сохранить» -->
          <span
            v-if="fieldError('current') || (form.current !== '' && errors.current)"
            class="field__error"
          >
            {{ errors.current }}
          </span>
        </div>
        <div class="field">
          <label for="tariff">Тариф, ₽{{ unit && ` / ${unit}` }}</label>
          <input
            id="tariff"
            v-model="form.tariff"
            class="input"
            type="number"
            step="0.01"
            min="0"
          />
          <span v-if="fieldError('tariff')" class="field__error">{{ fieldError('tariff') }}</span>
        </div>
        <div class="field">
          <label for="responsible">Ответственный за снятие</label>
          <input id="responsible" v-model="form.responsible" class="input" type="text" />
          <span v-if="fieldError('responsible')" class="field__error">
            {{ fieldError('responsible') }}
          </span>
        </div>
        <div class="field">
          <label for="status">Статус</label>
          <select id="status" v-model="form.status" class="select">
            <option v-for="(s, key) in READING_STATUSES" :key="key" :value="key">
              {{ s.label }}
            </option>
          </select>
        </div>
        <div class="field">
          <label for="comment">Комментарий</label>
          <input id="comment" v-model="form.comment" class="input" type="text" />
          <span v-if="fieldError('comment')" class="field__error">{{ fieldError('comment') }}</span>
        </div>
      </div>

      <!-- Фото счётчика: предпросмотр нового файла или уже сохранённого фото -->
      <div class="photo-field">
        <span class="photo-field__label">Фото счётчика</span>
        <div class="photo-field__body">
          <img
            v-if="photoPreview || (photoUrl && !removePhoto)"
            :src="photoPreview || photoUrl"
            alt="Фото счётчика"
            class="photo-field__img"
          />
          <div v-else class="photo-field__empty">Фото не прикреплено</div>

          <div class="photo-field__actions">
            <label class="btn btn--secondary btn--sm">
              {{ photoPreview || (photoUrl && !removePhoto) ? 'Заменить фото' : 'Выбрать фото' }}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="visually-hidden"
                @change="onPhotoSelected"
              />
            </label>
            <button
              v-if="photoPreview || (photoUrl && !removePhoto)"
              type="button"
              class="btn btn--ghost btn--sm"
              @click="clearPhoto"
            >
              Удалить фото
            </button>
            <span class="field__hint"
              >JPEG, PNG или WebP; перед отправкой уменьшается до 1600 px</span
            >
            <span v-if="photoFile" class="field__hint">
              Будет загружено: {{ photoFile.name }}, {{ Math.round(photoFile.size / 1024) }} КБ
            </span>
            <span v-if="photoError" class="field__error">{{ photoError }}</span>
          </div>
        </div>
      </div>

      <div class="alert alert--info summary">
        Расход: <strong>{{ formatNumber(consumption) }} {{ unit }}</strong> · К оплате:
        <strong>{{ formatMoney(amount) }}</strong>
      </div>

      <div class="form-actions">
        <RouterLink to="/readings" class="btn btn--secondary">Отмена</RouterLink>
        <button type="submit" class="btn btn--primary" :disabled="saving">
          {{ saving ? 'Сохранение…' : 'Сохранить' }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.summary {
  margin-top: 1.25rem;
}

.photo-field {
  margin-top: 1.25rem;
}

.photo-field__label {
  display: block;
  margin-bottom: 0.4rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--gray-700);
}

.photo-field__body {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  flex-wrap: wrap;
}

.photo-field__img,
.photo-field__empty {
  width: 220px;
  height: 165px;
  border-radius: var(--radius-md);
  border: 1px solid var(--gray-200);
  object-fit: cover;
}

.photo-field__empty {
  display: grid;
  place-items: center;
  color: var(--gray-500);
  font-size: 0.875rem;
  background: var(--gray-50);
  border-style: dashed;
}

.photo-field__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.photo-field__actions label {
  cursor: pointer;
}
</style>
