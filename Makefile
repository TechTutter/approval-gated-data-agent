.PHONY: up down seed dev test lint eval

up:
	docker compose up -d --wait postgres

down:
	docker compose down

seed:
	uv run python -m db.seed

dev:
	uv run uvicorn backend.api:app --reload

test:
	uv run pytest

lint:
	uv run ruff check . && uv run ruff format --check .

eval:
	uv run python -m evals.run
