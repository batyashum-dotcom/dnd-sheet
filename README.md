# Лист персонажа 5e (2014 / 2024)

Интерактивный «умный» лист персонажа. Спецификация: [docs/SPEC.md](docs/SPEC.md).

## Запуск

Node.js 24 установлен в `~/.local/node`. Добавьте его в PATH (например, в `~/.zshrc`):

```bash
export PATH="$HOME/.local/node/bin:$PATH"
```

```bash
npm run dev        # dev-сервер на http://localhost:5173
npm test           # тесты (Vitest)
npm run typecheck  # проверка типов
npm run build      # продакшен-сборка + PWA
```

## Публикация

Сайт собирает Cloudflare Workers (статические файлы, `wrangler.jsonc`) из ветки `main` на GitHub: каждый push публикует новую версию.
Настройки в Cloudflare: Build command — `npm run build`, Deploy command — `npx wrangler deploy`.
Версия Node берётся из `.node-version`.
Заголовки кэширования — в `public/_headers` (сервис-воркер и `index.html` не кэшируются, чтобы обновления доходили сразу).

## Структура

| Папка | Что внутри |
|---|---|
| `src/model/` | zod-схема персонажа (источник типов), миграции, фабрика |
| `src/rules/` | Чистые функции расчёта, без React. Всё производное считается здесь |
| `src/storage/` | IndexedDB (Dexie) |
| `src/content/` | Каталог классов, справочник SRD (`srd/`), демо-персонаж |
| `scripts/` | Загрузка и сборка справочника SRD |
| `src/i18n/` | Строки интерфейса RU/EN |
| `src/ui/` | Компоненты, стор, тема |

Главный принцип: персонаж хранит только введённые данные, `deriveSheet(character)` возвращает весь рассчитанный лист.

## Справочник SRD

Готовые файлы справочника лежат в `src/content/srd/data/` и попадают в git. Пересобирать их нужно, только если меняется источник или русский слой:

```bash
npm run srd:fetch   # сырые JSON 5e-bits (коммит зафиксирован) → data/srd-raw/ (не в git)
npm run open5e:fetch  # подклассы, расы, предыстории, черты Tome of Heroes и Open5e Originals (OGL) → data/open5e-raw/ (не в git)
npm run srd:build   # → src/content/srd/data/{2014,2024}.json и .ru.json
```

Наш перевод вносится в `src/content/srd/ru-manual.json` (поверх черновых названий из 5e-bits), затем `npm run srd:build`.
Тексты SRD 5.1 / 5.2 — © Wizards of the Coast, CC-BY-4.0; данные 5e-bits — MIT.
Подклассы, расы, предыстории и черты Tome of Heroes (© 2022 Open Design LLC, Kobold Press) и Open5e Originals — Open Game Content по OGL 1.0a, см. [LICENSE-OGL.md](LICENSE-OGL.md); данные — Open5e.
