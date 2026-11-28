# syntax=docker/dockerfile:1
#
# One Dockerfile for the three Python services (EDA, training, evaluation). Build from services/, naming which
# service with --build-arg SERVICE:
#   docker build -f services/Dockerfile --build-arg SERVICE=eda services
#   docker build -f services/Dockerfile --build-arg SERVICE=training services
#   docker build -f services/Dockerfile --build-arg SERVICE=evaluation services

ARG PYTHON_VERSION=3.12

# ── Install the workspace with uv ──
FROM ghcr.io/astral-sh/uv:python${PYTHON_VERSION}-bookworm-slim AS build
ARG SERVICE
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never
WORKDIR /app
# Every workspace member's pyproject.toml, so uv can resolve the workspace, before the rest of the source (caching).
COPY pyproject.toml uv.lock ./
COPY packages/helix-core/pyproject.toml packages/helix-core/
COPY eda/pyproject.toml eda/
COPY training/pyproject.toml training/
COPY evaluation/pyproject.toml evaluation/
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-workspace --package helix-${SERVICE}
COPY . .
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --package helix-${SERVICE}

# ── Runtime ──
FROM python:${PYTHON_VERSION}-slim-bookworm AS runtime
ARG SERVICE
ARG HELIX_VERSION=dev
LABEL org.opencontainers.image.revision=$HELIX_VERSION \
      org.opencontainers.image.source=https://github.com/dcl10/helix-reborn
# libgomp1: the OpenMP runtime XGBoost and scikit-learn need at runtime.
RUN apt-get update \
 && apt-get install -y --no-install-recommends libgomp1 \
 && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 10001 helix
COPY --from=build --chown=helix:helix /app /app
ENV PATH="/app/.venv/bin:$PATH" \
    HELIX_VERSION=$HELIX_VERSION \
    SERVICE=$SERVICE \
    MPLCONFIGDIR=/tmp/matplotlib
USER helix
WORKDIR /app
CMD ["sh", "-c", "exec helix-${SERVICE}"]
