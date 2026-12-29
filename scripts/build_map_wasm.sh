#!/bin/sh
# Keep the original Atlas entry point. The Blood builder owns the
# package list, output paths, optimization and import checks.
set -eu
cd "$(dirname "$0")/.."
if [ "$#" -eq 0 ]; then
    set -- atlas_entry survey_surface atlas_globe globe_surface galaxy_surface coast_surface cartography_surface atlas_galaxy atlas_island atlas_vector atlas_analysis atlas_time atlas_signals atlas_workspace
fi
for name do
    shift
    [ "$name" != map_atlas_studio ] || name=atlas_globe
    set -- "$@" "$name"
done
exec blood run bm_wasm_build.main -- "$@"
