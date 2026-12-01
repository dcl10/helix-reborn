# Local development

## Prerequisites

- Docker, with Compose v2 (`docker compose`, not `docker-compose`)
- Node 22
- .NET 10 SDK
- [uv](https://docs.astral.sh/uv/)
- macOS only: `brew install libomp`, the OpenMP runtime XGBoost needs (helix-core's tests import it)

## Starting and stopping the dependencies

`docker-compose.yml` starts only the backing services (Postgres, Keycloak, RabbitMQ, object storage, MailHog) by
default. The app's own services (web, api, eda, workers) live under the `app` profile — see "Running the whole app"
below. Without that profile, run the app yourself (`npm run dev`, `dotnet run`, `uv run ...`).

```bash
docker compose up -d       # start the dependencies
docker compose ps          # check status - everything should be healthy or running
docker compose down        # stop them, keep the data
docker compose down -v     # stop them and delete all data (see Resetting data, below)
```

Keycloak takes 30-60 seconds to become reachable after it reports "started" in `docker compose ps`; give it a moment
before testing sign-in.

## Running the whole app

`docker compose --profile app up -d --build` builds and runs every Helix image on top of the dependencies above:
`migrate` (one-shot EF Core migrations), `api`, `web`, `eda`, `training` and `evaluation`. Settings that are the same
for every developer (local credentials, service URLs) are written into `docker-compose.yml`. The rest (Keycloak client
secrets, `AUTH_SECRET` and a few knobs) come from `.env` at the repo root, which Compose uses to fill in the
`${...}` references. Running the web app outside Docker (`npm run dev`) uses `web/.env.local` instead.

```bash
cp .env.example .env
```

`.env`'s defaults are enough to start the stack, but sign-in needs two client secrets from Keycloak:

1. Start just the dependencies and wait for Keycloak: `docker compose up -d` then give it 30-60 seconds.
2. Sign in to the admin console (`http://localhost:8080/admin`, `admin` / `admin` unless you changed
   `KC_BOOTSTRAP_ADMIN_*`).
3. For each of `helix-web` and `helix-api` (Clients -> the client -> Credentials tab), copy its client secret into
   `.env` as `KEYCLOAK_WEB_CLIENT_SECRET` and `KEYCLOAK_API_CLIENT_SECRET`.
4. Generate a session-cookie secret for the web app: `npx auth secret` (run from `web/`, or any machine with Node),
   and set `AUTH_SECRET` in `.env` to the value it writes.

Then bring up the rest of the stack:

```bash
docker compose --profile app up -d --build
docker compose ps     # migrate should show "exited (0)"; everything else running or healthy
```

Ports: web `http://localhost:3000`, API `http://localhost:5080` (`/health`), EDA `http://localhost:8001` (internal;
only the API calls it). Training and evaluation have no host port — they only consume queues.

### End-to-end checklist

Once the stack is up, this exercises every service:

1. Sign in at `http://localhost:3000` (an invited user — see `docs/auth-setup.md` for creating the first invite).
2. Create an experiment.
3. Upload a CSV dataset.
4. Generate an EDA plot for it (exercises `web` -> `api` -> `eda` -> object storage).
5. Configure a pipeline.
6. Run training (exercises `api` -> `training.jobs` -> the training worker -> `jobs.events` -> `api`).
7. Run an evaluation on the trained model (same path, `evaluation.jobs` / the evaluation worker).
8. Make a prediction with the trained model.
9. Download a results zip (datasets, plots, tables).

### Resetting the app

```bash
docker compose --profile app down
docker compose --profile app up -d --build
```

This keeps the dependencies' data (Postgres, RustFS, RabbitMQ) but rebuilds and restarts the app's own containers.
To reset everything, including the app database, see "Resetting data" below, then re-run the migration and secrets
steps above.

## URLs, ports and credentials

| Service | URL | Port(s) | Credentials |
| --- | --- | --- | --- |
| Postgres (app) | `localhost:5432` | 5432 | `helix` / `dev_password`, database `helix` |
| Postgres (Keycloak) | `localhost:5433` | 5433 | `keycloak` / `keycloak_password`, database `keycloak` |
| Keycloak admin console | `http://localhost:8080/admin` | 8080 | `admin` / `admin` (from `KC_BOOTSTRAP_ADMIN_USERNAME`/`PASSWORD`, default) |
| RabbitMQ management UI | `http://localhost:15672` | 5672 (AMQP), 15672 (UI) | `helix` / `dev_password` |
| Object storage console (RustFS) | `http://localhost:9001` | 9000 (S3 API), 9001 (console) | `helix` / `dev_password` |
| MailHog inbox | `http://localhost:8025` | 1025 (SMTP), 8025 (UI) | none |

## Resetting data

```bash
docker compose down -v
```

This removes every named volume (`postgres-app-data`, `postgres-keycloak-data`, `rabbitmq-data`, `rustfs-data`), so
the next `docker compose up -d` starts from empty databases, an empty queue and an empty bucket. Keycloak also loses
any realm state (until #4, there's none to lose).

## Object storage: RustFS, not MinIO

MinIO stopped publishing new images to Docker Hub (and the `quay.io/minio/*` mirror also rejects anonymous pulls), so
local object storage uses [RustFS](https://github.com/rustfs/rustfs) instead, which is S3-API compatible. The
`rustfs-init` service creates the `helix` bucket on startup using the same image's bundled `rc` CLI (RustFS's
equivalent of MinIO's `mc`).
