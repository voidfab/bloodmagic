#!/usr/bin/env python3
"""Asset prep helper for bm_entity: keys a studio creature image or 2x2 pose sheet
into a zero-dependency .bment binary (header + premultiplied BGRA8 albedo +
normal/depth/eye-shine BGRA8 map) ready for direct Metal upload.
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import struct
import subprocess
import sys
from pathlib import Path

BMENT_MAGIC = b"BMENT001"
BMENT_HEADER_FMT = "<8sIIHHIII"
BMENT_HEADER_BYTES = struct.calcsize(BMENT_HEADER_FMT)
BMENT_FLAG_PREMUL_BGRA = 1
BMENT_FLAG_NORMAL_DEPTH = 2


def _clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    span = edge1 - edge0
    if span <= 1e-6:
        return 1.0 if x >= edge1 else 0.0
    t = _clamp01((x - edge0) / span)
    return t * t * (3.0 - 2.0 * t)


def _load_ppm(path: Path) -> tuple[int, int, bytearray]:
    raw = path.read_bytes()
    n = len(raw)
    i = 0

    def next_token() -> bytes:
        nonlocal i
        while i < n:
            b = raw[i]
            if b == 35:  # '#'
                while i < n and raw[i] != 10:
                    i += 1
            elif b in (9, 10, 13, 32):
                i += 1
            else:
                break
        start = i
        while i < n and raw[i] not in (9, 10, 13, 32, 35):
            i += 1
        return raw[start:i]

    magic = next_token()
    if magic != b"P6":
        raise ValueError(f"unsupported PPM magic: {magic!r}")
    w = int(next_token())
    h = int(next_token())
    maxv = int(next_token())
    if maxv != 255:
        raise ValueError(f"unsupported PPM maxval: {maxv}")
    i += 1  # single whitespace delimiter
    rgb = raw[i : i + w * h * 3]
    if len(rgb) != w * h * 3:
        raise ValueError("truncated PPM pixel payload")
    rgba = bytearray(w * h * 4)
    rgba[0::4] = rgb[0::3]
    rgba[1::4] = rgb[1::3]
    rgba[2::4] = rgb[2::3]
    rgba[3::4] = b"\xff" * (w * h)
    return w, h, rgba


def _resize_rgba_bilinear(src: bytearray, sw: int, sh: int, dw: int, dh: int) -> bytearray:
    if sw == dw and sh == dh:
        return src
    out = bytearray(dw * dh * 4)
    sx_scale = (sw - 1) / max(dw - 1, 1)
    sy_scale = (sh - 1) / max(dh - 1, 1)
    for y in range(dh):
        fy = y * sy_scale
        y0 = int(fy)
        y1 = min(y0 + 1, sh - 1)
        ty = fy - y0
        ity = 1.0 - ty
        row0 = y0 * sw * 4
        row1 = y1 * sw * 4
        dst_row = y * dw * 4
        for x in range(dw):
            fx = x * sx_scale
            x0 = int(fx)
            x1 = min(x0 + 1, sw - 1)
            tx = fx - x0
            itx = 1.0 - tx
            i00 = row0 + x0 * 4
            i10 = row0 + x1 * 4
            i01 = row1 + x0 * 4
            i11 = row1 + x1 * 4
            w00 = itx * ity
            w10 = tx * ity
            w01 = itx * ty
            w11 = tx * ty
            di = dst_row + x * 4
            out[di] = int(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11 + 0.5)
            out[di + 1] = int(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11 + 0.5)
            out[di + 2] = int(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11 + 0.5)
            out[di + 3] = int(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11 + 0.5)
    return out


def load_image_rgba(path: Path, target_w: int, target_h: int) -> bytearray:
    try:
        from PIL import Image  # type: ignore[import-not-found]

        with Image.open(path) as im:
            im = im.convert("RGBA")
            if im.size != (target_w, target_h):
                im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
            return bytearray(im.tobytes())
    except ImportError:
        pass

    if path.suffix.lower() == ".ppm":
        sw, sh, rgba = _load_ppm(path)
        return _resize_rgba_bilinear(rgba, sw, sh, target_w, target_h)

    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("Neither Pillow nor ffmpeg is available to decode non-PPM images")

    cmd = [
        ffmpeg,
        "-v",
        "error",
        "-i",
        str(path),
        "-vf",
        f"scale={target_w}:{target_h}:flags=lanczos",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
    ]
    proc = subprocess.run(cmd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    expected = target_w * target_h * 4
    if len(proc.stdout) != expected:
        raise RuntimeError(f"ffmpeg returned {len(proc.stdout)} bytes, expected {expected}")
    return bytearray(proc.stdout)


def bake_rgba_to_bment_buffers(
    rgba: bytearray,
    width: int,
    height: int,
    pose_cols: int,
    pose_rows: int,
    key_threshold: float,
    key_feather: float,
    normal_strength: float,
) -> tuple[bytearray, bytearray]:
    n_px = width * height
    if len(rgba) != n_px * 4:
        raise ValueError(f"RGBA buffer length mismatch: got {len(rgba)}, expected {n_px * 4}")

    has_source_alpha = any(rgba[i] < 250 for i in range(3, n_px * 4, 4))
    inv255 = 1.0 / 255.0

    # Step 1: compute luma and matte-keyed alpha
    raw_alpha = [0.0] * n_px
    luma = [0.0] * n_px
    lo = _clamp01(key_threshold)
    hi = _clamp01(max(key_threshold + key_feather, key_threshold + 0.01))
    inv_span = 1.0 / (hi - lo)

    for idx in range(n_px):
        o = idx * 4
        r = rgba[o] * inv255
        g = rgba[o + 1] * inv255
        b = rgba[o + 2] * inv255
        a_src = rgba[o + 3] * inv255
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        luma[idx] = lum
        if has_source_alpha:
            raw_alpha[idx] = a_src
        else:
            mx = r if r >= g and r >= b else (g if g >= b else b)
            metric = mx * 0.65 + lum * 0.35
            t = (metric - lo) * inv_span
            if t <= 0.0:
                raw_alpha[idx] = 0.0
            elif t >= 1.0:
                raw_alpha[idx] = 1.0
            else:
                raw_alpha[idx] = t * t * (3.0 - 2.0 * t)

    # Step 2: gentle 3x3 silhouette feathering within each pose tile + premultiplied BGRA8 albedo
    albedo_bgra = bytearray(n_px * 4)
    normal_depth_bgra = bytearray(n_px * 4)
    tile_w = width // pose_cols
    tile_h = height // pose_rows
    sqrt = math.sqrt

    for tr in range(pose_rows):
        y_start = tr * tile_h
        y_end = y_start + tile_h
        for tc in range(pose_cols):
            x_start = tc * tile_w
            x_end = x_start + tile_w

            # Tile-local smoothed alpha and height field
            t_alpha = [0.0] * (tile_w * tile_h)
            t_height = [0.0] * (tile_w * tile_h)
            inv_tw = 1.0 / max(tile_w - 1, 1)
            inv_th = 1.0 / max(tile_h - 1, 1)

            for ly in range(tile_h):
                gy = y_start + ly
                gy_u = gy - 1 if ly > 0 else gy
                gy_d = gy + 1 if ly + 1 < tile_h else gy
                row_c = gy * width
                row_u = gy_u * width
                row_d = gy_d * width
                ny_norm = (ly * inv_th - 0.5) * 2.0
                ny2 = ny_norm * ny_norm
                t_row = ly * tile_w
                for lx in range(tile_w):
                    gx = x_start + lx
                    gx_l = gx - 1 if lx > 0 else gx
                    gx_r = gx + 1 if lx + 1 < tile_w else gx

                    a_c = raw_alpha[row_c + gx]
                    a_avg = (
                        a_c * 4.0
                        + raw_alpha[row_c + gx_l]
                        + raw_alpha[row_c + gx_r]
                        + raw_alpha[row_u + gx]
                        + raw_alpha[row_d + gx]
                    ) * 0.125
                    # Preserve crisp transparent zero outside matte
                    af = 0.0 if a_avg < 0.015 else a_avg
                    t_alpha[t_row + lx] = af

                    nx_norm = (lx * inv_tw - 0.5) * 2.0
                    rad = 1.0 - (nx_norm * nx_norm * 0.65 + ny2 * 0.55)
                    radial_dome = sqrt(rad) if rad > 0.0 else 0.0
                    lum = luma[row_c + gx]
                    t_height[t_row + lx] = af * (0.58 * radial_dome + 0.42 * lum)

                    # Write premultiplied BGRA8 albedo
                    go = (row_c + gx) * 4
                    albedo_bgra[go] = int(rgba[go + 2] * af + 0.5)
                    albedo_bgra[go + 1] = int(rgba[go + 1] * af + 0.5)
                    albedo_bgra[go + 2] = int(rgba[go] * af + 0.5)
                    albedo_bgra[go + 3] = int(af * 255.0 + 0.5)

            # Sobel gradients -> unit normal (R=nx, G=ny), B=depth, A=eye/thermal mask (BGRA order)
            strength = max(normal_strength, 0.1)
            for ly in range(tile_h):
                ly_u = ly - 1 if ly > 0 else ly
                ly_d = ly + 1 if ly + 1 < tile_h else ly
                r_u = ly_u * tile_w
                r_c = ly * tile_w
                r_d = ly_d * tile_w
                v_frac = ly * inv_th
                head_band = _smoothstep(0.05, 0.16, v_frac) * (1.0 - _smoothstep(0.32, 0.44, v_frac))
                gy = y_start + ly
                g_row = gy * width
                for lx in range(tile_w):
                    lx_l = lx - 1 if lx > 0 else lx
                    lx_r = lx + 1 if lx + 1 < tile_w else lx
                    af = t_alpha[r_c + lx]
                    go = (g_row + x_start + lx) * 4

                    if af <= 0.001:
                        normal_depth_bgra[go] = 0        # B: depth
                        normal_depth_bgra[go + 1] = 128  # G: ny = 0
                        normal_depth_bgra[go + 2] = 128  # R: nx = 0
                        normal_depth_bgra[go + 3] = 0    # A: eye/thermal mask
                        continue

                    h_ul = t_height[r_u + lx_l]
                    h_uc = t_height[r_u + lx]
                    h_ur = t_height[r_u + lx_r]
                    h_cl = t_height[r_c + lx_l]
                    h_cr = t_height[r_c + lx_r]
                    h_dl = t_height[r_d + lx_l]
                    h_dc = t_height[r_d + lx]
                    h_dr = t_height[r_d + lx_r]

                    gx_sobel = (h_ur + 2.0 * h_cr + h_dr) - (h_ul + 2.0 * h_cl + h_dl)
                    gy_sobel = (h_dl + 2.0 * h_dc + h_dr) - (h_ul + 2.0 * h_uc + h_ur)

                    nx_v = -gx_sobel * strength
                    ny_v = -gy_sobel * strength
                    nz_v = 1.0
                    inv_len = 1.0 / sqrt(nx_v * nx_v + ny_v * ny_v + nz_v * nz_v)
                    nx_v *= inv_len
                    ny_v *= inv_len

                    depth_v = _clamp01(t_height[r_c + lx])
                    u_frac = lx * inv_tw
                    eye_x_band = _smoothstep(0.24, 0.34, u_frac) * (1.0 - _smoothstep(0.66, 0.76, u_frac))
                    lum = luma[g_row + x_start + lx]
                    eye_spec = head_band * eye_x_band * _smoothstep(0.55, 0.88, lum)
                    thermal_core = af * (0.35 + 0.45 * depth_v)
                    mask_v = _clamp01(max(eye_spec, thermal_core))

                    normal_depth_bgra[go] = int(depth_v * 255.0 + 0.5)               # B: depth
                    normal_depth_bgra[go + 1] = int((ny_v * 0.5 + 0.5) * 255.0 + 0.5)  # G: normal Y
                    normal_depth_bgra[go + 2] = int((nx_v * 0.5 + 0.5) * 255.0 + 0.5)  # R: normal X
                    normal_depth_bgra[go + 3] = int(mask_v * 255.0 + 0.5)            # A: eye/thermal mask

    return albedo_bgra, normal_depth_bgra


def write_bment(
    output_path: Path,
    width: int,
    height: int,
    pose_cols: int,
    pose_rows: int,
    albedo_bgra: bytearray,
    normal_depth_bgra: bytearray,
) -> None:
    flags = BMENT_FLAG_PREMUL_BGRA | BMENT_FLAG_NORMAL_DEPTH
    header = struct.pack(
        BMENT_HEADER_FMT,
        BMENT_MAGIC,
        width,
        height,
        pose_cols,
        pose_rows,
        flags,
        len(albedo_bgra),
        len(normal_depth_bgra),
    )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as f:
        f.write(header)
        f.write(albedo_bgra)
        f.write(normal_depth_bgra)


def inspect_bment(path: Path) -> dict[str, object]:
    data = path.read_bytes()
    if len(data) < BMENT_HEADER_BYTES:
        raise ValueError(f"file too small for .bment header ({len(data)} bytes)")
    magic, w, h, cols, rows, flags, alb_len, norm_len = struct.unpack_from(BMENT_HEADER_FMT, data, 0)
    if magic != BMENT_MAGIC:
        raise ValueError(f"invalid .bment magic: {magic!r}")
    expected = BMENT_HEADER_BYTES + alb_len + norm_len
    if len(data) != expected or alb_len != w * h * 4 or norm_len != w * h * 4:
        raise ValueError(f"size mismatch: file={len(data)} expected={expected} dims={w}x{h}")

    alb_mv = memoryview(data)[BMENT_HEADER_BYTES : BMENT_HEADER_BYTES + alb_len]
    norm_mv = memoryview(data)[BMENT_HEADER_BYTES + alb_len :]
    n_px = w * h
    nonzero_alpha = 0
    max_norm_err = 0.0
    for i in range(n_px):
        o = i * 4
        if alb_mv[o + 3] > 0:
            nonzero_alpha += 1
        nx = (norm_mv[o + 2] / 255.0) * 2.0 - 1.0
        ny = (norm_mv[o + 1] / 255.0) * 2.0 - 1.0
        xy2 = nx * nx + ny * ny
        if xy2 > 1.02:
            max_norm_err = max(max_norm_err, xy2 - 1.0)
    return {
        "magic": magic.decode("ascii"),
        "width": w,
        "height": h,
        "pose_cols": cols,
        "pose_rows": rows,
        "flags": flags,
        "albedo_bytes": alb_len,
        "normal_bytes": norm_len,
        "total_bytes": len(data),
        "nonzero_alpha_pixels": nonzero_alpha,
        "alpha_coverage": round(nonzero_alpha / max(n_px, 1), 4),
        "max_normal_xy2_excess": round(max_norm_err, 6),
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Bake creature image or 2x2 pose sheet into a .bment Metal asset.")
    parser.add_argument("input", type=Path, help="Input image path (or .bment path when --inspect is set)")
    parser.add_argument("output", type=Path, nargs="?", help="Output .bment path")
    parser.add_argument("--mode", choices=["sheet2x2", "single"], default="sheet2x2", help="Atlas layout mode")
    parser.add_argument("--size", type=int, default=0, help="Square atlas pixel size (default: 1024 for sheet2x2, 512 for single)")
    parser.add_argument("--key-threshold", type=float, default=0.07, help="Dark matte key low threshold [0..1]")
    parser.add_argument("--key-feather", type=float, default=0.14, help="Dark matte key feather width [0..1]")
    parser.add_argument("--normal-strength", type=float, default=2.2, help="Sobel pseudo-normal relief strength")
    parser.add_argument("--inspect", action="store_true", help="Inspect and validate an existing .bment file")
    args = parser.parse_args(argv)

    if args.inspect:
        info = inspect_bment(args.input)
        print(json.dumps(info, indent=2))
        return 0

    if args.output is None:
        parser.error("output path is required unless --inspect is specified")

    pose_cols, pose_rows = (2, 2) if args.mode == "sheet2x2" else (1, 1)
    size = args.size if args.size > 0 else (1024 if args.mode == "sheet2x2" else 512)
    if size < 16 or size % pose_cols != 0 or size % pose_rows != 0:
        raise ValueError(f"invalid atlas size {size} for layout {pose_cols}x{pose_rows}")

    rgba = load_image_rgba(args.input, size, size)
    albedo_bgra, normal_depth_bgra = bake_rgba_to_bment_buffers(
        rgba=rgba,
        width=size,
        height=size,
        pose_cols=pose_cols,
        pose_rows=pose_rows,
        key_threshold=args.key_threshold,
        key_feather=args.key_feather,
        normal_strength=args.normal_strength,
    )
    write_bment(args.output, size, size, pose_cols, pose_rows, albedo_bgra, normal_depth_bgra)
    info = inspect_bment(args.output)
    print(json.dumps(info))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
