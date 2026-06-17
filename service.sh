#!/usr/bin/env bash
# Triple K Petty Cash System — service.sh
# Usage: ./service.sh {start|stop|restart|status|log|open}
PID_FILE=".petty_cash.pid"
LOG_FILE="logs/service.log"
PORT="${PORT:-5000}"
cd "$(dirname "$0")"
GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'; NC='\033[0m'; BOLD='\033[1m'
banner() { echo ""; echo -e "${BOLD}══════════════════════════════════════${NC}"; echo -e "${BOLD}  Triple K Co. Ltd — Petty Cash System ${NC}"; echo -e "${BOLD}  Developed by MeleTech Consultancy    ${NC}"; echo -e "${BOLD}══════════════════════════════════════${NC}"; }
is_running() { [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; }
start() {
  banner
  if is_running; then echo -e "${YELLOW}  ⚠ Already running (PID $(cat $PID_FILE))${NC}"; echo -e "  → http://localhost:${PORT}"; echo ""; return; fi
  if ! command -v node &>/dev/null; then echo -e "${RED}  ✗ Node.js not found. Install from nodejs.org${NC}"; exit 1; fi
  [ ! -d "node_modules" ] && echo "  Installing deps..." && npm install --quiet
  mkdir -p logs
  nohup node launcher.js >> "$LOG_FILE" 2>&1 &
  echo $! > "$PID_FILE"
  echo -n "  Waiting"
  for i in $(seq 1 15); do sleep 0.6; curl -sf "http://localhost:${PORT}/api/health" >/dev/null 2>&1 && echo "" && echo -e "${GREEN}  ✓ Server RUNNING → http://localhost:${PORT}${NC}" && echo "" && return; echo -n "."; done
  echo "" && echo -e "${RED}  ✗ Check logs/service.log${NC}"
}
stop() {
  banner
  if ! is_running; then echo -e "${YELLOW}  Server is not running${NC}"; rm -f "$PID_FILE"; echo ""; return; fi
  kill "$(cat $PID_FILE)" 2>/dev/null; sleep 1; kill -9 "$(cat $PID_FILE)" 2>/dev/null || true
  rm -f "$PID_FILE"; echo -e "${GREEN}  ✓ Server STOPPED${NC}"; echo ""
}
case "${1:-status}" in
  start)   start ;;
  stop)    stop ;;
  restart) stop; sleep 1; start ;;
  status)  banner; if is_running; then echo -e "  Status: ${GREEN}RUNNING${NC}  PID $(cat $PID_FILE)  → http://localhost:${PORT}"; else echo -e "  Status: ${RED}STOPPED${NC}  Run: ./service.sh start"; fi; echo "" ;;
  log)     tail -f "$LOG_FILE" ;;
  open)    command -v xdg-open &>/dev/null && xdg-open "http://localhost:${PORT}" || open "http://localhost:${PORT}" 2>/dev/null || echo "Open: http://localhost:${PORT}" ;;
  *)       echo "Usage: ./service.sh {start|stop|restart|status|log|open}" ;;
esac
