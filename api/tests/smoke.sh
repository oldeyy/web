#!/usr/bin/env bash
# Smoke-тесты REST API. Запуск: bash api/tests/smoke.sh [http://localhost:8080/api]
# Требуются curl и jq; база должна быть заполнена sql/seed.sql.
set -u
API=${1:-http://localhost:8080/api}
ORIGIN=http://localhost:5173
PASS=0; FAIL=0

check() { # check "описание" ожидаемый_код фактический_код
  local pad=$((56 - ${#1})); [ $pad -lt 1 ] && pad=1   # ${#} считает символы, а не байты
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf '  \e[32m✔\e[0m %s%*s%s\n' "$1" $pad '' "$3";
  else FAIL=$((FAIL+1)); printf '  \e[31m✘\e[0m %s%*s%s (ожидался %s)\n' "$1" $pad '' "$3" "$2"; fi
}
req() { # req МЕТОД путь [json] [токен] → печатает тело, код в $CODE
  local args=(-s -o /tmp/api_body -w '%{http_code}' -X "$1" "$API$2" -H 'Content-Type: application/json')
  [ -n "${3:-}" ] && args+=(-d "$3")
  [ -n "${4:-}" ] && args+=(-H "Authorization: Bearer $4")
  CODE=$(curl "${args[@]}"); BODY=$(cat /tmp/api_body)
}

echo "== Аутентификация"
req POST /auth/login '{"phone":"+7 900 000-00-01","password":"wrong"}'; check 'Неверный пароль' 401 $CODE
req POST /auth/login '{"phone":"","password":""}';                     check 'Пустые поля' 400 $CODE
req POST /auth/login '{"phone":"+7 912 345-67-89","password":"abonent123"}'; check 'Абонент не допускается в админ-панель' 403 $CODE
req POST /auth/login '{"phone":"8 (900) 000-00-01","password":"admin12345"}'; check 'Вход администратора (телефон в формате 8 …)' 200 $CODE
ADMIN=$(echo "$BODY" | jq -r .accessToken)
req POST /auth/login '{"phone":"+7 916 100-20-30","password":"operator123"}'; check 'Вход оператора' 200 $CODE
OPER=$(echo "$BODY" | jq -r .accessToken)
req GET /auth/me '' "$ADMIN";                                          check 'GET /auth/me' 200 $CODE

echo "== Защита маршрутов (JWT)"
req GET /readings;                                                     check 'Без токена' 401 $CODE
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$API/readings" -H 'Authorization: Token abc'); check 'Неверный формат заголовка' 400 $CODE
req GET /readings '' "${ADMIN%?}x";                                    check 'Подделанная подпись' 401 $CODE
req GET /readings '' "abc.def";                                        check 'Некорректная структура токена' 401 $CODE

echo "== CORS"
H=$(curl -s -o /dev/null -D - -X OPTIONS "$API/readings" -H "Origin: $ORIGIN" \
    -H 'Access-Control-Request-Method: DELETE' -H 'Access-Control-Request-Headers: authorization,content-type')
check 'Preflight OPTIONS → 204' 204 "$(echo "$H" | head -1 | awk '{print $2}')"
check 'Access-Control-Allow-Origin = origin Vue' "$ORIGIN" "$(echo "$H" | grep -i '^access-control-allow-origin' | awk '{print $2}' | tr -d '\r')"
H=$(curl -s -o /dev/null -D - "$API/" -H 'Origin: http://evil.example')
check 'Чужой origin не получает разрешения' 0 "$(echo "$H" | grep -ci '^access-control-allow-origin')"

echo "== Показания"
req GET /readings '' "$ADMIN";                                         check 'GET /readings' 200 $CODE
echo "     всего: $(echo "$BODY" | jq length)"
req GET '/readings?status=pending&resource=water' '' "$ADMIN";        check 'GET /readings?status=pending&resource=water' 200 $CODE
req POST /readings '{"meterId":1,"date":"2026-11-02","prev":500,"current":400,"responsible":"Тест"}' "$ADMIN"
check 'Текущие < предыдущих → ошибка валидации' 422 $CODE
req POST /readings '{"meterId":2,"date":"2026-11-02","prev":0,"current":120,"responsible":"Тест"}' "$OPER"
check 'POST /readings (тариф подставлен автоматически)' 201 $CODE
RID=$(echo "$BODY" | jq .id); echo "     id=$RID tariff=$(echo "$BODY" | jq .tariff) amount=$(echo "$BODY" | jq .amount)"
req GET /readings/$RID '' "$ADMIN";                                    check "GET /readings/$RID" 200 $CODE
req PUT /readings/$RID '{"meterId":2,"date":"2026-11-02","prev":0,"current":150,"responsible":"Тест","status":"pending"}' "$ADMIN"
check "PUT /readings/$RID" 200 $CODE
req PATCH /readings/$RID/status '{"status":"rejected"}' "$ADMIN";     check 'Отклонение без причины' 422 $CODE
req PATCH /readings/$RID/status '{"status":"rejected","comment":"Нет фото"}' "$ADMIN"; check "PATCH /readings/$RID/status" 200 $CODE
req DELETE /readings/$RID '' "$ADMIN";                                 check "DELETE /readings/$RID" 204 $CODE
req GET /readings/$RID '' "$ADMIN";                                    check 'Удалённая запись' 404 $CODE
req DELETE /readings/$RID '' "$ADMIN";                                 check 'Повторный DELETE (идемпотентность результата)' 404 $CODE

echo "== Счётчики"
req POST /meters '{"number":"99001","resource":"water","userId":3,"installedAt":"2026-11-01","verifiedUntil":"2032-11-01"}' "$ADMIN"
check 'POST /meters' 201 $CODE; MID=$(echo "$BODY" | jq .id)
req POST /meters '{"number":"99001","resource":"water","userId":3,"installedAt":"2026-11-01","verifiedUntil":"2032-11-01"}' "$ADMIN"
check 'Дубликат номера' 409 $CODE
req PUT /meters/$MID '{"number":"99001","resource":"water","userId":3,"installedAt":"2026-11-01","verifiedUntil":"2032-11-01","status":"verification"}' "$ADMIN"
check "PUT /meters/$MID" 200 $CODE
req DELETE /meters/$MID '' "$ADMIN";                                   check "DELETE /meters/$MID" 204 $CODE
req DELETE /meters/1 '' "$ADMIN";                                      check 'Удаление счётчика с показаниями' 409 $CODE

echo "== Тарифы и роли"
req GET /tariffs '' "$OPER";                                           check 'Оператор читает тарифы' 200 $CODE
req POST /tariffs '{"resource":"gas","name":"Тест","price":1,"validFrom":"2027-01-01"}' "$OPER"; check 'Оператор не может создать тариф' 403 $CODE
req POST /tariffs '{"resource":"gas","name":"Газ 2027","price":700,"validFrom":"2027-01-01"}' "$ADMIN"; check 'POST /tariffs (администратор)' 201 $CODE
TID=$(echo "$BODY" | jq .id)
req PUT /tariffs/$TID '{"resource":"gas","name":"Газ 2027","price":710,"validFrom":"2027-01-01","validTo":""}' "$ADMIN"; check "PUT /tariffs/$TID" 200 $CODE
req DELETE /tariffs/$TID '' "$ADMIN";                                  check "DELETE /tariffs/$TID" 204 $CODE

echo "== Пользователи, квитанции, уведомления, дашборд"
req GET /users '' "$OPER";                                             check 'GET /users' 200 $CODE
req PUT /users/4 '{"role":"operator"}' "$OPER";                        check 'Оператор не может менять роль' 403 $CODE
req PUT /users/4/role '{"role":"operator"}' "$ADMIN";                 check 'PUT /users/4/role (администратор)' 200 $CODE
req PUT /users/4 '{"role":"abonent","status":"blocked"}' "$ADMIN";    check 'PUT /users/4 (роль и блокировка)' 200 $CODE
req PUT /users/4 '{"status":"active"}' "$ADMIN";                       check 'Разблокировка' 200 $CODE
req PUT /users/1 '{"status":"blocked"}' "$ADMIN";                      check 'Нельзя заблокировать себя' 409 $CODE
req GET '/receipts?status=unpaid' '' "$ADMIN";                         check 'GET /receipts?status=unpaid' 200 $CODE
RCID=$(echo "$BODY" | jq '.[0].id')
req PUT /receipts/$RCID '{"status":"paid"}' "$ADMIN";                  check "PUT /receipts/$RCID (оплачена)" 200 $CODE
req PUT /receipts/$RCID '{"status":"unpaid"}' "$ADMIN";                check "PUT /receipts/$RCID (вернуть статус)" 200 $CODE
req POST /notifications '{"userId":null,"message":"Тестовая рассылка"}' "$OPER"; check 'POST /notifications' 201 $CODE
req GET /dashboard '' "$ADMIN";                                        check 'GET /dashboard' 200 $CODE
echo "     $(echo "$BODY" | jq -c .stats)"

echo "== ПР №10: пагинация, сортировка, поиск, фото"
req GET '/readings?page=2&perPage=5&sort=amount&order=desc' '' "$ADMIN"; check 'GET /readings?page=2&perPage=5&sort=amount' 200 $CODE
check 'meta: страница 2 по 5 записей' '2 5' "$(echo "$BODY" | jq -r '"\(.meta.page) \(.meta.perPage)"')"
check 'Сортировка по сумме по убыванию' true "$(echo "$BODY" | jq '[.data[].amount] | . == (sort | reverse)')"
req GET '/readings?page=1&sort=id;DROP%20TABLE%20users' '' "$ADMIN"; check 'Недопустимое поле сортировки заменено на date' date "$(echo "$BODY" | jq -r .meta.sort)"
CODE=$(curl -s -o /tmp/api_body -w '%{http_code}' -G "$API/meters" --data-urlencode 'q=Ленина' -d page=1 -H "Authorization: Bearer $ADMIN")
check 'Поиск счётчиков ?q=Ленина' 200 $CODE
req GET '/receipts?page=1&status=unpaid' '' "$ADMIN"; check 'Квитанции: итог по фильтру в meta' true "$(echo "$BODY" | jq '.meta.totalAmount > 0')"
IMG=$(mktemp --suffix=.jpg); FAKE=$(mktemp --suffix=.jpg)
# небольшая настоящая картинка JPEG (через расширение GD); если GD нет — берём демо-фото
php -r 'imagejpeg(imagecreatetruecolor(40, 30), $argv[1]);' "$IMG" 2>/dev/null || cp "$(dirname "$0")/../../uploads/readings/sample-1.jpg" "$IMG"
printf '<?php echo 1; ?>' > "$FAKE"
CODE=$(curl -s -o /tmp/api_body -w '%{http_code}' -X POST "$API/readings/1/photo" -H "Authorization: Bearer $ADMIN" -F "photo=@$IMG")
check 'POST /readings/1/photo (картинка)' 200 $CODE
check 'В ответе ссылка на фото' true "$(jq '.photoUrl | startswith("http")' /tmp/api_body)"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/readings/1/photo" -H "Authorization: Bearer $ADMIN" -F "photo=@$FAKE")
check 'PHP-файл под видом .jpg отклонён' 422 $CODE
req DELETE /readings/1/photo '' "$ADMIN";                             check 'DELETE /readings/1/photo' 200 $CODE
rm -f "$IMG" "$FAKE"

echo "== ПР №11: пользователи, роли, журнал действий"
req POST /users '{"name":"Тест Сотрудник","phone":"+7 901 555-44-33","password":"secret123","role":"operator"}' "$OPER"
check 'Оператор не может создать сотрудника' 403 $CODE
req POST /users '{"name":"Тест Сотрудник","phone":"+7 901 555-44-33","password":"123","role":"operator"}' "$ADMIN"
check 'Короткий пароль сотрудника' 422 $CODE
req POST /users '{"name":"Тест Сотрудник","phone":"+7 901 555-44-33","password":"secret123","role":"operator"}' "$ADMIN"
check 'POST /users (администратор)' 201 $CODE; SID=$(echo "$BODY" | jq .id)
req POST /users '{"name":"Дубль","phone":"8 901 555 44 33","password":"secret123","role":"operator"}' "$ADMIN"
check 'Дубликат телефона' 409 $CODE
req PUT /users/$SID '{"status":"blocked"}' "$OPER";                   check 'Оператор не может заблокировать' 403 $CODE
req PUT /users/$SID/role '{"role":"admin"}' "$ADMIN";                 check "PUT /users/$SID/role → admin" 200 $CODE
req GET '/audit-log?page=1' '' "$OPER";                               check 'Оператор не видит журнал' 403 $CODE
req GET '/audit-log?page=1&action=user.role' '' "$ADMIN";             check 'GET /audit-log?action=user.role' 200 $CODE
check 'Смена роли записана в журнал' admin "$(echo "$BODY" | jq -r '.data[0].details.to')"
req DELETE /users/$SID '' "$ADMIN";                                   check "DELETE /users/$SID" 204 $CODE
req GET '/users?page=1&perPage=5&role=abonent&sort=name&order=asc' '' "$ADMIN"
check 'Постраничный список пользователей' 5 "$(echo "$BODY" | jq '.data | length')"

echo "== Личный кабинет абонента (/api/cabinet)"
req POST /cabinet/login '{"phone":"+7 900 000-00-01","password":"admin12345"}'; check 'Сотрудник не входит в кабинет абонента' 403 $CODE
req POST /cabinet/login '{"phone":"+7 912 345-67-89","password":"wrong"}';   check 'Кабинет: неверный пароль' 401 $CODE
req POST /cabinet/login '{"phone":"8 912 345 67 89","password":"abonent123"}'; check 'Вход абонента в кабинет' 200 $CODE
ABON=$(echo "$BODY" | jq -r .accessToken)
req GET /readings '' "$ABON";                                          check 'Токен абонента не открывает API админки' 403 $CODE
req GET /cabinet/meters '' "$ADMIN";                                   check 'Токен сотрудника не открывает кабинет' 403 $CODE
req GET /cabinet/me '' "$ABON";                                        check 'GET /cabinet/me' 200 $CODE
req GET /cabinet/meters '' "$ABON";                                    check 'GET /cabinet/meters' 200 $CODE
check 'Видны только свои счётчики (3 шт.)' 3 "$(echo "$BODY" | jq length)"
check 'Электросчётчик с истёкшей поверкой заблокирован' false "$(echo "$BODY" | jq '.[] | select(.id==2) | .canSubmit')"
req GET /cabinet/summary '' "$ABON";                                   check 'GET /cabinet/summary' 200 $CODE
check 'Сводка: задолженность по квитанциям 9750' true "$(echo "$BODY" | jq '.debt == 9750')"
req GET '/cabinet/readings?page=1&perPage=5&resource=water' '' "$ABON"; check 'GET /cabinet/readings (фильтр, страницы)' 200 $CODE
check 'В истории только вода' '["water"]' "$(echo "$BODY" | jq -c '[.data[].resource] | unique')"
TODAY=$(date +%F)
req POST /cabinet/readings '{"meterId":1,"current":100,"date":"'$TODAY'"}' "$ABON"; check 'Показание меньше предыдущего' 422 $CODE
req POST /cabinet/readings '{"meterId":1,"current":300,"date":"2099-01-01"}' "$ABON"; check 'Дата в будущем' 422 $CODE
req POST /cabinet/readings '{"meterId":2,"current":9000,"date":"'$TODAY'"}' "$ABON"; check 'Счётчик с истёкшей поверкой' 422 $CODE
req POST /cabinet/readings '{"meterId":5,"current":9000,"date":"'$TODAY'"}' "$ABON"; check 'Чужой счётчик' 404 $CODE
req POST /cabinet/readings '{"meterId":1,"current":220.5,"date":"'$TODAY'"}' "$ABON"; check 'POST /cabinet/readings (вода)' 201 $CODE
CRID=$(echo "$BODY" | jq .id)
check 'Сервер подставил предыдущее (217) и тариф (150)' true "$(echo "$BODY" | jq '.prev == 217 and .tariff == 150 and .status == "pending"')"
req POST /cabinet/readings '{"meterId":1,"current":221,"date":"'$TODAY'"}' "$ABON"; check 'Повторная передача заменяет показание на проверке' 200 $CODE
check 'Та же запись обновлена' "$CRID true" "$(echo "$BODY" | jq -r '"\(.id) \(.replaced)"')"
IMG=$(mktemp --suffix=.jpg)
php -r 'imagejpeg(imagecreatetruecolor(40, 30), $argv[1]);' "$IMG" 2>/dev/null || cp "$(dirname "$0")/../../uploads/readings/sample-1.jpg" "$IMG"
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/cabinet/readings/$CRID/photo" -H "Authorization: Bearer $ABON" -F "photo=@$IMG")
check 'Фото к своему показанию на проверке' 200 $CODE
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/cabinet/readings/2/photo" -H "Authorization: Bearer $ABON" -F "photo=@$IMG")
check 'Фото к принятому показанию — нельзя' 409 $CODE
rm -f "$IMG"
req GET /cabinet/receipts '' "$ABON";                                  check 'GET /cabinet/receipts' 200 $CODE
RCID=$(echo "$BODY" | jq '.[0].id')
req GET /cabinet/receipts/$RCID '' "$ABON";                            check "GET /cabinet/receipts/$RCID" 200 $CODE
check 'Сумма строк квитанции = итог' true "$(echo "$BODY" | jq '([.lines[].amount] | add) == .amount')"
req GET /cabinet/receipts/999 '' "$ABON";                              check 'Несуществующая/чужая квитанция' 404 $CODE
req GET '/audit-log?page=1&action=reading.submit' '' "$ADMIN";        check 'Передача показания записана в журнал' "$CRID" "$(echo "$BODY" | jq '.data[0].entityId')"
req DELETE /readings/$CRID '' "$ADMIN";                                check 'Оператор удаляет тестовое показание' 204 $CODE
req POST /cabinet/logout '' "$ABON";                                   check 'POST /cabinet/logout' 204 $CODE
req GET /cabinet/me '' "$ABON";                                        check 'Отозванный токен абонента' 401 $CODE

echo "== Прочие ошибки"
req GET /unknown '' "$ADMIN";                                          check 'Неизвестный маршрут' 404 $CODE
req PATCH /readings '' "$ADMIN";                                       check 'Неподдерживаемый метод' 405 $CODE
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/readings" -H "Authorization: Bearer $ADMIN" -d '{oops'); check 'Некорректный JSON' 400 $CODE

echo "== Выход"
req POST /auth/logout '' "$OPER";                                      check 'POST /auth/logout' 204 $CODE
req GET /readings '' "$OPER";                                          check 'Отозванный токен' 401 $CODE

echo; echo "Итого: пройдено $PASS, ошибок $FAIL"
[ "$FAIL" -eq 0 ]
