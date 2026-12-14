#!/usr/bin/env bash
# Сборка релиза для хостинга (ПР №12).
#
#   bash deploy/build.sh [папка]      по умолчанию build/site
#
# Результат — папка, которую целиком загружают в корень сайта (FTP, rsync, панель хостинга):
#   index.html, archive.html, …, assets/   публичная часть сайта
#   api/                                  REST API (PHP)
#   uploads/                              загруженные фото (папка должна быть доступна PHP на запись)
#   admin/                                собранная админка Vue (npm run build)
# Рядом, в build/sql/, — схема и тестовые данные для импорта в MySQL.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/build/site}"
SQL_OUT="$(dirname "$OUT")/sql"

echo "1/4 Сборка админки (Vue + Vite, режим production)"
cd "$ROOT/meters-admin"
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run build

echo "2/4 Подготовка папки $OUT"
rm -rf "$OUT" "$SQL_OUT"
mkdir -p "$OUT" "$SQL_OUT"

echo "3/4 Копирование файлов"
cd "$ROOT"
# публичная часть: страницы и ресурсы (отчёты и служебные файлы не копируем)
for f in *.html; do
  case "$f" in otchet*) ;; *) cp "$f" "$OUT/" ;; esac
done
cp -r assets favicon.ico favicon.svg robots.txt sitemap.xml .htaccess "$OUT/"
# API без тестов и локальных настроек
mkdir -p "$OUT/api"
cp -r api/core api/models api/controllers "$OUT/api/"
cp api/index.php api/routes.php api/config.php api/config.local.example.php api/.htaccess api/.user.ini "$OUT/api/"
# каталог загрузок: настройки и демо-фото
mkdir -p "$OUT/uploads/readings"
cp uploads/.htaccess "$OUT/uploads/"
cp uploads/readings/sample-*.jpg "$OUT/uploads/readings/"
# админка
cp -r meters-admin/dist "$OUT/admin"
# SQL — не в корень сайта, а рядом
cp sql/schema.sql sql/seed.sql "$SQL_OUT/"

echo "4/4 Готово"
echo "  сайт: $OUT ($(du -sh "$OUT" | cut -f1), файлов: $(find "$OUT" -type f | wc -l))"
echo "  SQL:  $SQL_OUT"
echo "Дальше: загрузить содержимое $OUT в корень сайта, импортировать SQL,"
echo "создать api/config.local.php по образцу config.local.example.php (пароль БД и JWT_SECRET)."
