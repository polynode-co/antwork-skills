#!/usr/bin/env bash
# Builds plugin/, the Claude plugin folder that the Claude Directory reads and
# that .claude-plugin/marketplace.json installs. The work is in
# build-plugin.mjs (Node's standard library only), which says what is copied
# and what the Directory's rules are.
#
#   ./build-plugin.sh          rewrite the copied files, then check the folder
#   ./build-plugin.sh --check  fail if they differ from the sources, or if the
#                              folder breaks a Directory rule (CI)
set -euo pipefail
exec node "$(cd "$(dirname "$0")" && pwd)/build-plugin.mjs" "$@"
