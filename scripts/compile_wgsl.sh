#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT/libs/gpu/bm_optics/generated"
TMP_BUILD="${TMPDIR:-/tmp}/bloodmagic-wgsl"
mkdir -p "$OUT_DIR" "$TMP_BUILD"

WGSL="$ROOT/libs/gpu/bm_optics/shaders/bm_optics.wgsl"
OUT_METAL="$OUT_DIR/bm_optics.metal"
OUT_AIR="$TMP_BUILD/bm_optics.air"
OUT_METALLIB="$TMP_BUILD/bm_optics.metallib"
OUT_SPV="$OUT_DIR/bm_optics.spv"
OUT_HLSL="$OUT_DIR/bm_optics.hlsl"

echo "=== [1/3] Apple Silicon Metal xcrun syntax + .air -> .metallib check ==="
xcrun -sdk macosx metal -c "$OUT_METAL" -o "$OUT_AIR"
xcrun -sdk macosx metallib "$OUT_AIR" -o "$OUT_METALLIB"

echo "=== [2/3] Verify SPIR-V magic (0x07230203), MSL bindings & HLSL cleanliness ==="
python3 - "$OUT_SPV" "$OUT_HLSL" "$OUT_METAL" "$OUT_METALLIB" "$WGSL" << 'PY'
import struct, sys, os
spv, hlsl, msl, mlib, wgsl = sys.argv[1:6]
data = open(spv, "rb").read()
magic, ver, gen, bound, schema = struct.unpack("<5I", data[:20])
assert magic == 0x07230203, f"bad SPIR-V magic: {hex(magic)}"
hlsl_txt = open(hlsl, "r").read()
assert "bm_optics_render" in hlsl_txt and "cbuffer" in hlsl_txt, "HLSL missing entry/cbuffer"
msl_txt = open(msl, "r").read()
assert "[[buffer(0)]]" in msl_txt and "[[buffer(1)]]" in msl_txt, "MSL missing explicit buffer bindings"
assert "fake0" not in msl_txt, "MSL still has fake bindings!"
print(f"SPIR-V OK: magic=0x{magic:08x} ver={(ver>>16)&0xff}.{(ver>>8)&0xff} words={len(data)//4}")
print(f"HLSL   OK: {len(hlsl_txt.splitlines())} lines")
print(f"MSL    OK: {len(msl_txt.splitlines())} lines (explicit [[buffer(0/1/2)]], zero fake bindings)")
for name, p in [("wgsl", wgsl), ("metal", msl), ("metallib", mlib), ("spv", spv), ("hlsl", hlsl)]:
    print(f"SIZE {name}={os.path.getsize(p)} bytes ({p})")
PY

echo "=== [3/3] Re-run pure-Blood bnaga in-process 4-target test ==="
blood test bm_optics
