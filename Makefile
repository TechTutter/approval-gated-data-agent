.PHONY: up down seed dev ask test lint eval

RUN := uv run $(if $(wildcard .env),--env-file .env)

up:
	docker compose up -d --wait postgres

down:
	docker compose down

seed:
	$(RUN) python -m db.seed

dev:
	$(RUN) uvicorn backend.api:app --reload

ask:  # make ask Q="How many orders were cancelled in 2025?"
	$(RUN) python -m backend.cli "$(Q)"

test:
	$(RUN) pytest

lint:
	uv run ruff check . && uv run ruff format --check .

eval:
	$(RUN) python -m evals.run
