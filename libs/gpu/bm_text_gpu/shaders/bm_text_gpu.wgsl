// Single-source WGSL twin for bm_text_gpu (verified via bnaga to MSL/SPIR-V/HLSL).
// Uses exact 1:1 R8 texel fetch, IEC 61966-2-1 linear blending, stem darkening, halo, and clip.

struct BmtgParams {
    width: u32,
    height: u32,
    atlas_w: u32,
    atlas_h: u32,
    quad_count: u32,
    tile_cols: u32,
    tile_rows: u32,
    max_per_tile: u32,
};

struct BmtgGlyphQuad {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    uv0: u32,
    rgba: u32,
    flags: u32,
    clip_x: u32,
};

@group(0) @binding(0) var<uniform> params: BmtgParams;
@group(0) @binding(1) var<storage, read> atlas_words: array<u32>;
@group(0) @binding(2) var<storage, read> quads: array<BmtgGlyphQuad>;
@group(0) @binding(3) var<storage, read_write> out_rgba: array<u32>;

const BMTG_TF_DARK_ON_LIGHT: u32 = 1u;
const BMTG_TF_HALO: u32 = 2u;
const BMTG_TF_LAYER1: u32 = 4u;
const BMTG_TF_CLIP_ACTIVE: u32 = 8u;
const BMTG_GAMMA_DARK: f32 = 0.72;
const BMTG_GAMMA_LIGHT: f32 = 1.04;

fn srgb_to_lin_ch(c: f32) -> f32 {
    if (c <= 0.04045) {
        return c / 12.92;
    }
    return pow((c + 0.055) / 1.055, 2.4);
}

fn lin_to_srgb_ch(c: f32) -> f32 {
    let x = clamp(c, 0.0, 1.0);
    if (x <= 0.0031308) {
        return x * 12.92;
    }
    return 1.055 * pow(x, 1.0 / 2.4) - 0.055;
}

fn srgb_to_lin(c: vec3<f32>) -> vec3<f32> {
    return vec3<f32>(srgb_to_lin_ch(c.x), srgb_to_lin_ch(c.y), srgb_to_lin_ch(c.z));
}

fn lin_to_srgb(c: vec3<f32>) -> vec3<f32> {
    return vec3<f32>(lin_to_srgb_ch(c.x), lin_to_srgb_ch(c.y), lin_to_srgb_ch(c.z));
}

fn unpack_rgba(p: u32) -> vec4<f32> {
    return vec4<f32>(
        f32(p & 0xFFu) / 255.0,
        f32((p >> 8u) & 0xFFu) / 255.0,
        f32((p >> 16u) & 0xFFu) / 255.0,
        f32((p >> 24u) & 0xFFu) / 255.0,
    );
}

fn pack_rgba(c: vec3<f32>) -> u32 {
    let r = u32(clamp(c.x * 255.0 + 0.5, 0.0, 255.0));
    let g = u32(clamp(c.y * 255.0 + 0.5, 0.0, 255.0));
    let b = u32(clamp(c.z * 255.0 + 0.5, 0.0, 255.0));
    return r | (g << 8u) | (b << 16u) | 0xFF000000u;
}

fn atlas_alpha(ax: u32, ay: u32) -> f32 {
    if (ax >= params.atlas_w || ay >= params.atlas_h) {
        return 0.0;
    }
    let idx = ay * params.atlas_w + ax;
    let word = atlas_words[idx >> 2u];
    let shift = (idx & 3u) * 8u;
    return f32((word >> shift) & 0xFFu) / 255.0;
}

@compute @workgroup_size(16, 16, 1)
fn bmtg_composite(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= params.width || gid.y >= params.height) {
        return;
    }
    let px = gid.x;
    let py = gid.y;
    let fpx = f32(px);
    let fpy = f32(py);
    let out_idx = py * params.width + px;
    let dst_srgb = unpack_rgba(out_rgba[out_idx]);
    var dst_lin = srgb_to_lin(dst_srgb.xyz);

    for (var layer: u32 = 0u; layer < 2u; layer = layer + 1u) {
        for (var i: u32 = 0u; i < params.quad_count; i = i + 1u) {
            let q = quads[i];
            let ql = select(0u, 1u, (q.flags & BMTG_TF_LAYER1) != 0u);
            if (ql != layer) {
                continue;
            }
            if ((q.flags & BMTG_TF_CLIP_ACTIVE) != 0u) {
                let c0 = q.clip_x & 0xFFFFu;
                let c1 = (q.clip_x >> 16u) & 0xFFFFu;
                if (px < c0 || px >= c1) {
                    continue;
                }
            }
            let halo = (q.flags & BMTG_TF_HALO) != 0u;
            let pad = select(0.0, 1.0, halo);
            if (fpx < q.x - pad || fpx >= q.x + q.w + pad || fpy < q.y - pad || fpy >= q.y + q.h + pad) {
                continue;
            }
            let lx = i32(fpx - q.x);
            let ly = i32(fpy - q.y);
            let gw = i32(q.w);
            let gh = i32(q.h);
            let u0 = q.uv0 & 0xFFFFu;
            let v0 = (q.uv0 >> 16u) & 0xFFFFu;
            let fg_srgb = unpack_rgba(q.rgba);
            let fg_lin = srgb_to_lin(fg_srgb.xyz);

            if (halo) {
                var hs = 0.0;
                if (lx - 1 >= 0 && lx - 1 < gw && ly >= 0 && ly < gh) { hs = hs + atlas_alpha(u0 + u32(lx - 1), v0 + u32(ly)) * 0.18; }
                if (lx + 1 >= 0 && lx + 1 < gw && ly >= 0 && ly < gh) { hs = hs + atlas_alpha(u0 + u32(lx + 1), v0 + u32(ly)) * 0.18; }
                if (lx >= 0 && lx < gw && ly - 1 >= 0 && ly - 1 < gh) { hs = hs + atlas_alpha(u0 + u32(lx), v0 + u32(ly - 1)) * 0.18; }
                if (lx >= 0 && lx < gw && ly + 1 >= 0 && ly + 1 < gh) { hs = hs + atlas_alpha(u0 + u32(lx), v0 + u32(ly + 1)) * 0.18; }
                let ha = clamp(hs * fg_srgb.w * 0.42, 0.0, 0.45);
                dst_lin = mix(dst_lin, fg_lin, ha);
            }

            if (lx >= 0 && lx < gw && ly >= 0 && ly < gh) {
                var cov = atlas_alpha(u0 + u32(lx), v0 + u32(ly));
                if (cov > 0.0) {
                    let gamma = select(BMTG_GAMMA_LIGHT, BMTG_GAMMA_DARK, (q.flags & BMTG_TF_DARK_ON_LIGHT) != 0u);
                    cov = pow(cov, gamma);
                    dst_lin = mix(dst_lin, fg_lin, cov * fg_srgb.w);
                }
            }
        }
    }

    out_rgba[out_idx] = pack_rgba(lin_to_srgb(dst_lin));
}
