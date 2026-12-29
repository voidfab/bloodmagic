#!/bin/sh
# Build the optical kernel from the same workspace as the native host.
set -eu
cd "$(dirname "$0")/.."
exec blood --frozen run bm_wasm_build.main -- umbra_studio
