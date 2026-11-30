# Rapper Backend (`backend/`)

Серверная часть и слой хранения данных для доски **Rapper**.

Сейчас проект подготовлен как самостоятельный модуль/подрепозиторий: запускается локально без внешних зависимостей (на стандартной библиотеке Python 3.11+ и SQLite), а также содержит спецификацию и задел под переход на FastAPI + PostgreSQL + реальный MCP/LLM-шлюз.

## Структура

```text
backend/
├── app/
│   ├── __init__.py
│   ├── config.py        # Настройки из окружения (.env)
│   ├── db.py            # Инициализация SQLite и операции хранения
│   └── server.py        # HTTP JSON API + CORS + MCP webhook
├── db/
│   └── schema.sql       # Схема БД (projects, pages, areas, cards, chats, mcp_runs)
├── tests/
│   └── test_api.py      # Автотесты API и базы данных
├── .env.example
├── .gitignore
├── pyproject.toml
├── requirements.txt     # Зависимости для FastAPI / Uvicorn / MCP SDK
└── run.py               # Точка входа локального сервера
```

## Быстрый старт (без установки пакетов)

Из корня проекта:

```bash
python3 backend/run.py
```

Сервер поднимется на `http://127.0.0.1:8787`:
- `GET /api/health` — статус сервиса и SQLite
- `GET /api/workspace` / `PUT /api/workspace` — чтение и сохранение состояния доски
- `GET /api/projects` / `POST /api/projects` — список и создание проектов
- `POST /api/mcp/push` — приём результатов от внешнего ИИ-агента через MCP

## Тесты

```bash
python3 -m unittest discover -s backend/tests -v
```

## Выделение в отдельный Git-репозиторий (опционально)

Если понадобится деплоить бэкенд отдельно от GitHub Pages:

```bash
git subtree split --prefix=backend -b rapper-backend
```
