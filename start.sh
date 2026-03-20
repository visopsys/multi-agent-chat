#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "==> Starting Go backend on :8080"
cd "$ROOT/backend"
go run main.go &
BACKEND_PID=$!

echo "==> Starting Vite dev server on :5173"
cd "$ROOT/frontend"
npm run dev &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null" EXIT INT TERM
wait
