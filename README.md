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

## Структура

| Папка | Что внутри |
|---|---|
| `src/model/` | zod-схема персонажа (источник типов), миграции, фабрика |
| `src/rules/` | Чистые функции расчёта, без React. Всё производное считается здесь |
| `src/storage/` | IndexedDB (Dexie) |
| `src/content/` | Данные SRD (пока только демо-персонаж) |
| `src/i18n/` | Строки интерфейса RU/EN |
| `src/ui/` | Компоненты, стор, тема |

Главный принцип: персонаж хранит только введённые данные, `deriveSheet(character)` возвращает весь рассчитанный лист.
