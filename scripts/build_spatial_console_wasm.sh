#!/bin/sh
# Standalone 5-panel security operator console WASM kernel (zero imports).
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_spatial_console/spatial_console.wasm"
mkdir -p "$PWD/docs/web_spatial_console"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-sconsole.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/ui" "$tmp/libs/gpu"
cp -R web/spatial_console_wasm "$tmp/web/"
cp -R libs/ui/bm_security_console_app "$tmp/libs/ui/"
cp -R libs/ui/bm_spatial_console "$tmp/libs/ui/"
cp -R libs/ui/bm_agent_control "$tmp/libs/ui/"
cp -R libs/ui/bm_iso_blueprint "$tmp/libs/ui/"
cp -R libs/gpu/bm_scene3d "$tmp/libs/gpu/"
cp -R libs/gpu/bm_video_surface "$tmp/libs/gpu/"
if [ -f package.lock ]; then
    cat > "$tmp/package.lock" <<'EOF'
Lock {
  deps: [
    LockedDep {
      name: "color"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.26"
      commit: "5e39bf1df33b6f948a10ad29dc8060682bf0233d"
      hash: "blake3:484063e81d436a451d6068e93f7bda269d90cb1a928fab6ea83a7bfb465809d5"
      path: "pkg/color"
    }
    LockedDep {
      name: "math"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.26"
      commit: "5e39bf1df33b6f948a10ad29dc8060682bf0233d"
      hash: "blake3:4cab60c623580f21264a107fb388a3527db9069bb9585cac0d213dde827eb158"
      path: "pkg/math"
    }
    LockedDep {
      name: "verify"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.26"
      commit: "5e39bf1df33b6f948a10ad29dc8060682bf0233d"
      hash: "blake3:d25cf4bb535f147a3b9029e4cf117ea87a2aa94edfaf9d0b1d82c877823243f1"
      path: "pkg/verify"
      test_only: true
    }
  ]
}
EOF
fi
cd "$tmp"
cat > workspace.blood <<'EOF'
Workspace {
    members: [
        "libs/gpu/bm_scene3d",
        "libs/gpu/bm_video_surface",
        "libs/ui/bm_agent_control",
        "libs/ui/bm_iso_blueprint",
        "libs/ui/bm_spatial_console",
        "libs/ui/bm_security_console_app",
        "web/spatial_console_wasm",
    ]
    toolchain: "0.0.26"
}
EOF
blood build spatial_console_wasm --target wasm32-unknown-unknown --emit cdylib --release --opt z -o spatial_console.wasm
node -e '
const bytes = require("node:fs").readFileSync("spatial_console.wasm");
const mod = new WebAssembly.Module(bytes);
const imps = WebAssembly.Module.imports(mod);
if (imps.length) throw Error("Expected a standalone zero-import module, got: " + JSON.stringify(imps));
const exps = WebAssembly.Module.exports(mod).map(e => e.name);
console.log(bytes.length + " bytes / " + exps.length + " exports / 0 imports");
console.log("exports:", exps.join(", "));
'
cp spatial_console.wasm "$out"
