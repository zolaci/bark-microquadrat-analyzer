#!/bin/sh
# Refresh the local index before each lookup. Graphify reuses unchanged files.
set -eu
cd "$(dirname "$0")/.."

run_graphify() {
    if command -v graphify >/dev/null 2>&1; then
        graphify "$@"
    elif command -v uvx >/dev/null 2>&1; then
        # A cloud workspace may have a read-only home directory.
        UV_TOOL_DIR="${UV_TOOL_DIR:-$PWD/graphify-out/.uv-tools}" \
        UV_CACHE_DIR="${UV_CACHE_DIR:-$PWD/graphify-out/.uv-cache}" \
            uvx --from graphifyy==0.9.138 graphify "$@"
    else
        echo "Install Graphify (graphifyy) or uv to use this optional lookup." >&2
        return 127
    fi
}

if [ "$#" -eq 0 ]; then
    run_graphify update .
else
    run_graphify update . >/dev/null
    run_graphify "$@"
fi
