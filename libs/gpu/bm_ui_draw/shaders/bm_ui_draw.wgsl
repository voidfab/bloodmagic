struct UiFrame {
    width: f32,
    height: f32,
    scale: f32,
    cut: f32,
};

struct UiQuad {
    rect_x: f32,
    rect_y: f32,
    rect_w: f32,
    rect_h: f32,
    clip_x: f32,
    clip_y: f32,
    clip_w: f32,
    clip_h: f32,
    r_tl: f32,
    r_tr: f32,
    r_br: f32,
    r_bl: f32,
    border_width: f32,
    shadow_sigma: f32,
    shadow_offset_y: f32,
    shadow_alpha: f32,
    fill_rgba: u32,
    second_rgba: u32,
    border_rgba: u32,
    shadow_rgba: u32,
    kind: u32,
    flags: u32,
    gradient_angle: f32,
    pad: u32,
};

struct UiTri {
    ax: f32,
    ay: f32,
    bx: f32,
    by: f32,
    cx: f32,
    cy: f32,
    ink_a: u32,
    ink_b: u32,
    ink_c: u32,
    flags: u32,
    clip_x: u32,
    clip_y: u32,
};

struct UiStroke {
    p0x: f32,
    p0y: f32,
    p1x: f32,
    p1y: f32,
    p2x: f32,
    p2y: f32,
    p3x: f32,
    p3y: f32,
    width: f32,
    dash_period: f32,
    ink_rgba: u32,
    kind: u32,
    flags: u32,
    clip_x: u32,
    clip_y: u32,
    pad: u32,
};

struct UiPicture {
    rect_x: f32,
    rect_y: f32,
    rect_w: f32,
    rect_h: f32,
    clip_x: f32,
    clip_y: f32,
    clip_w: f32,
    clip_h: f32,
    uv_u0: f32,
    uv_v0: f32,
    uv_u1: f32,
    uv_v1: f32,
    tint_rgba: u32,
    tex_id: u32,
    flags: u32,
    pad: u32,
};

struct UiGlyph {
    pos_x: f32,
    pos_y: f32,
    size_w: f32,
    size_h: f32,
    atlas_u: f32,
    atlas_v: f32,
    share: f32,
    ink_rgba: u32,
    flags: u32,
    clip_x: u32,
    clip_y: u32,
    pad: u32,
};

@group(0) @binding(0) var<uniform> frame: UiFrame;
@group(0) @binding(1) var<storage, read> quads: array<UiQuad>;
@group(0) @binding(2) var<storage, read> tris: array<UiTri>;
@group(0) @binding(3) var<storage, read> strokes: array<UiStroke>;
@group(0) @binding(4) var<storage, read> pictures: array<UiPicture>;
@group(0) @binding(5) var<storage, read> glyphs: array<UiGlyph>;
@group(0) @binding(6) var linear_sampler: sampler;
@group(1) @binding(0) var atlas_tex: texture_2d<f32>;

const QUAD_KIND_BOX: u32 = 0u;
const QUAD_KIND_GRADIENT: u32 = 1u;
const QUAD_KIND_SHADOW_ONLY: u32 = 2u;
const QUAD_FLAG_PLAIN: u32 = 1u;
const QUAD_FLAG_CLIP: u32 = 2u;
const QUAD_FLAG_CHAMFER: u32 = 4u;

const TRI_FLAG_FLAT: u32 = 1u;
const TRI_FLAG_CLIP: u32 = 2u;

const STROKE_KIND_LINE: u32 = 0u;
const STROKE_KIND_QUAD: u32 = 1u;
const STROKE_KIND_CUBIC: u32 = 2u;
const STROKE_FLAG_ROUND_CAP: u32 = 1u;
const STROKE_FLAG_CLIP: u32 = 2u;

const PIC_FLAG_CLIP: u32 = 1u;
const GLYPH_FLAG_CLIP: u32 = 1u;

fn unpack_rgba8(p: u32) -> vec4<f32> {
    let r = f32(p & 0xFFu) / 255.0;
    let g = f32((p >> 8u) & 0xFFu) / 255.0;
    let b = f32((p >> 16u) & 0xFFu) / 255.0;
    let a = f32((p >> 24u) & 0xFFu) / 255.0;
    return vec4<f32>(r, g, b, a);
}

fn premul_rgba(c: vec4<f32>) -> vec4<f32> {
    let a = clamp(c.w, 0.0, 1.0);
    return vec4<f32>(clamp(c.x, 0.0, 1.0) * a, clamp(c.y, 0.0, 1.0) * a, clamp(c.z, 0.0, 1.0) * a, a);
}

fn place(pt: vec2<f32>) -> vec4<f32> {
    let sx = max(frame.width, 1.0);
    let sy = max(frame.height, 1.0);
    return vec4<f32>(pt.x / sx * 2.0 - 1.0, 1.0 - pt.y / sy * 2.0, 0.0, 1.0);
}

fn corner(v: u32) -> vec2<f32> {
    let x = f32((0x1Au >> v) & 1u);
    let y = f32((0x34u >> v) & 1u);
    return vec2<f32>(x, y);
}

fn clip_packed(pt: vec2<f32>, clip_x: u32, clip_y: u32) -> bool {
    let x0 = f32(clip_x & 0xFFFFu);
    let x1 = f32((clip_x >> 16u) & 0xFFFFu);
    let y0 = f32(clip_y & 0xFFFFu);
    let y1 = f32((clip_y >> 16u) & 0xFFFFu);
    return pt.x < x0 || pt.x > x1 || pt.y < y0 || pt.y > y1;
}

fn ui_erf(x: f32) -> f32 {
    let a = abs(x);
    let t = 1.0 / (1.0 + 0.3275911 * a);
    let poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592;
    let s = select(-1.0, 1.0, x >= 0.0);
    return s * (1.0 - poly * t * exp(-a * a));
}

fn rounded_box_sdf(p: vec2<f32>, half_size: vec2<f32>, r: f32) -> f32 {
    let q = abs(p) - half_size + vec2<f32>(r, r);
    return length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn pick_corner_radius(p: vec2<f32>, r4: vec4<f32>, half_size: vec2<f32>) -> f32 {
    let left_r = select(r4.x, r4.w, p.y > 0.0);
    let right_r = select(r4.y, r4.z, p.y > 0.0);
    let chosen = select(left_r, right_r, p.x > 0.0);
    return clamp(chosen, 0.0, min(half_size.x, half_size.y));
}

fn rounded_box_shadow(p: vec2<f32>, half_size: vec2<f32>, r: f32, sigma: f32) -> f32 {
    let s = max(sigma * 0.5, 0.5);
    let k = 1.0 / (1.41421356 * s);
    let q = abs(p) - half_size + vec2<f32>(r, r);
    let d = rounded_box_sdf(p, half_size, r);
    let flat_edge = 0.5 * (1.0 - ui_erf(d * k));
    let bent_raw = 0.5 * (1.0 - ui_erf((d + 1.5 * s * s / max(r, 0.001)) * k));
    let bent = mix(bent_raw, flat_edge, 0.6666667);
    let wx = clamp(0.5 + q.y * 0.5 / s, 0.0, 1.0);
    let wy = clamp(0.5 + q.x * 0.5 / s, 0.0, 1.0);
    let w_side = select(select(0.0, wx, q.x > 0.0), wy, q.y > 0.0);
    let w = select(w_side, 1.0, q.x > 0.0 && q.y > 0.0);
    return clamp(mix(flat_edge, bent, w), 0.0, 1.0);
}

fn encode_srgb(l: f32) -> f32 {
    let x = clamp(l, 0.0, 1.0);
    if (x <= 0.0031308) {
        return x * 12.92;
    }
    return 1.055 * pow(x, 1.0 / 2.4) - 0.055;
}

fn decode_srgb(c: f32) -> f32 {
    let x = clamp(c, 0.0, 1.0);
    if (x <= 0.04045) {
        return x / 12.92;
    }
    return pow((x + 0.055) / 1.055, 2.4);
}

fn stem_over_ground(a: f32, tone: vec3<f32>, ground: f32) -> f32 {
    let g = decode_srgb(ground);
    if (abs(tone.x - g) < 0.02) {
        return a;
    }
    return clamp((decode_srgb(mix(ground, tone.y, a)) - g) / (tone.x - g), 0.0, 1.0);
}

fn dither_rgb(pos: vec2<f32>, c: vec4<f32>) -> vec4<f32> {
    let n = fract(sin(dot(pos, vec2<f32>(12.9898, 78.233))) * 43758.5453) - 0.5;
    let d = n / 255.0;
    return vec4<f32>(
        clamp(c.x + d * c.w, 0.0, c.w),
        clamp(c.y + d * c.w, 0.0, c.w),
        clamp(c.z + d * c.w, 0.0, c.w),
        clamp(c.w, 0.0, 1.0),
    );
}

struct BoxOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) pt: vec2<f32>,
    @location(1) @interpolate(flat) idx: u32,
};

@vertex
fn quad_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> BoxOut {
    let q = quads[i];
    var pad = 1.5;
    if (q.shadow_alpha > 0.001) {
        pad = q.shadow_sigma * 2.4 + abs(q.shadow_offset_y) + 2.0;
    }
    if ((q.flags & QUAD_FLAG_PLAIN) != 0u) {
        pad = 0.0;
    }
    let lo = vec2<f32>(q.rect_x - pad, q.rect_y - pad);
    let sz = vec2<f32>(q.rect_w + 2.0 * pad, q.rect_h + 2.0 * pad);
    let pt = lo + corner(v) * sz;
    return BoxOut(place(pt), pt, i);
}

@fragment
fn quad_fs(in: BoxOut) -> @location(0) vec4<f32> {
    let q = quads[in.idx];
    let fill = unpack_rgba8(q.fill_rgba);
    if ((q.flags & QUAD_FLAG_PLAIN) != 0u) {
        return fill;
    }
    if ((q.flags & QUAD_FLAG_CLIP) != 0u && q.clip_w > 0.0 && q.clip_h > 0.0) {
        if (in.pt.x < q.clip_x || in.pt.x > q.clip_x + q.clip_w || in.pt.y < q.clip_y || in.pt.y > q.clip_y + q.clip_h) {
            discard;
        }
    }
    let half_size = vec2<f32>(q.rect_w, q.rect_h) * 0.5;
    let p = in.pt - vec2<f32>(q.rect_x, q.rect_y) - half_size;
    let r4 = vec4<f32>(q.r_tl, q.r_tr, q.r_br, q.r_bl);
    let r = pick_corner_radius(p, r4, half_size);
    var d = rounded_box_sdf(p, half_size, r);
    if ((q.flags & QUAD_FLAG_CHAMFER) != 0u) {
        let side = max(abs(p.x) - half_size.x, abs(p.y) - half_size.y);
        let cut = (abs(p.x - p.y) - half_size.x - half_size.y + r) * 0.70710678;
        d = max(side, cut);
    }
    let sc = max(frame.scale, 1.0);
    let whole = clamp(0.5 - d * sc, 0.0, 1.0);

    var base = fill;
    if (q.kind == QUAD_KIND_GRADIENT) {
        let second = unpack_rgba8(q.second_rgba);
        let dir = vec2<f32>(cos(q.gradient_angle), sin(q.gradient_angle));
        let norm_p = p / max(half_size, vec2<f32>(1.0, 1.0));
        let t = clamp(dot(norm_p, dir) * 0.5 + 0.5, 0.0, 1.0);
        base = mix(fill, second, t);
    }

    var c = vec4<f32>(0.0, 0.0, 0.0, 0.0);
    if (q.kind != QUAD_KIND_SHADOW_ONLY) {
        c = base * whole;
        if (q.border_width > 0.01) {
            let rim_col = unpack_rgba8(q.border_rgba);
            let inner = clamp(0.5 - (d + q.border_width) * sc, 0.0, 1.0);
            let rim = rim_col * (whole - inner);
            c = rim + base * max(whole - rim.w, 0.0);
        }
    }

    if (q.shadow_alpha > 0.001 && c.w < 1.0) {
        let sh_p = p - vec2<f32>(0.0, q.shadow_offset_y);
        let sh_r = pick_corner_radius(sh_p, r4, half_size);
        let s = rounded_box_shadow(sh_p, half_size, sh_r, q.shadow_sigma) * q.shadow_alpha;
        let sh_col = unpack_rgba8(q.shadow_rgba);
        let sh_premul = vec4<f32>(sh_col.x * s, sh_col.y * s, sh_col.z * s, s);
        c = dither_rgb(in.pos.xy, c + sh_premul * (1.0 - c.w));
    }
    return c;
}

struct TriOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) pt: vec2<f32>,
    @location(1) color: vec4<f32>,
    @location(2) @interpolate(flat) flags: u32,
    @location(3) @interpolate(flat) clip_x: u32,
    @location(4) @interpolate(flat) clip_y: u32,
};

@vertex
fn tri_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> TriOut {
    let t = tris[i];
    var pt = vec2<f32>(t.ax, t.ay);
    var col = unpack_rgba8(t.ink_a);
    if (v == 1u) {
        pt = vec2<f32>(t.bx, t.by);
        if ((t.flags & TRI_FLAG_FLAT) == 0u) {
            col = unpack_rgba8(t.ink_b);
        }
    } else if (v == 2u) {
        pt = vec2<f32>(t.cx, t.cy);
        if ((t.flags & TRI_FLAG_FLAT) == 0u) {
            col = unpack_rgba8(t.ink_c);
        }
    }
    return TriOut(place(pt), pt, col, t.flags, t.clip_x, t.clip_y);
}

@fragment
fn tri_fs(in: TriOut) -> @location(0) vec4<f32> {
    if ((in.flags & TRI_FLAG_CLIP) != 0u && clip_packed(in.pt, in.clip_x, in.clip_y)) {
        discard;
    }
    return in.color;
}

fn eval_cubic(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
    let mt = 1.0 - t;
    let a = mt * mt * mt;
    let b = 3.0 * mt * mt * t;
    let c = 3.0 * mt * t * t;
    let d = t * t * t;
    return p0 * a + p1 * b + p2 * c + p3 * d;
}

fn eval_cubic_deriv(p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>, t: f32) -> vec2<f32> {
    let mt = 1.0 - t;
    return (p1 - p0) * (3.0 * mt * mt) + (p2 - p1) * (6.0 * mt * t) + (p3 - p2) * (3.0 * t * t);
}

@vertex
fn stroke_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> BoxOut {
    let s = strokes[i];
    let pad = s.width * 0.5 + 2.0;
    let p0 = vec2<f32>(s.p0x, s.p0y);
    let p1 = vec2<f32>(s.p1x, s.p1y);
    let p2 = vec2<f32>(s.p2x, s.p2y);
    let p3 = vec2<f32>(s.p3x, s.p3y);
    var lo = min(p0, p3);
    var hi = max(p0, p3);
    if (s.kind >= STROKE_KIND_QUAD) {
        lo = min(lo, p1);
        hi = max(hi, p1);
    }
    if (s.kind == STROKE_KIND_CUBIC) {
        lo = min(lo, p2);
        hi = max(hi, p2);
    }
    lo = lo - vec2<f32>(pad, pad);
    hi = hi + vec2<f32>(pad, pad);
    let pt = mix(lo, hi, corner(v));
    return BoxOut(place(pt), pt, i);
}

@fragment
fn stroke_fs(in: BoxOut) -> @location(0) vec4<f32> {
    let s = strokes[in.idx];
    if ((s.flags & STROKE_FLAG_CLIP) != 0u && clip_packed(in.pt, s.clip_x, s.clip_y)) {
        discard;
    }
    let p0 = vec2<f32>(s.p0x, s.p0y);
    let p1 = vec2<f32>(s.p1x, s.p1y);
    let p2 = vec2<f32>(s.p2x, s.p2y);
    let p3 = vec2<f32>(s.p3x, s.p3y);
    let aa = 0.75 / max(frame.scale, 1.0);
    let half_w = s.width * 0.5;
    var t: f32 = 0.0;
    var d: f32 = 1e6;

    if (s.kind == STROKE_KIND_LINE) {
        let ab = p3 - p0;
        let denom = max(dot(ab, ab), 1e-8);
        t = dot(in.pt - p0, ab) / denom;
        let proj = mix(p0, p3, clamp(t, 0.0, 1.0));
        d = length(in.pt - proj);
    } else if (s.kind == STROKE_KIND_QUAD) {
        t = 0.5;
        for (var it: u32 = 0u; it < 5u; it = it + 1u) {
            let a = mix(p0, p1, t);
            let b = mix(p1, p3, t);
            let q = mix(a, b, t);
            let slope = 2.0 * (b - a);
            t = clamp(t - dot(q - in.pt, slope) / (dot(slope, slope) + 1e-5), 0.0, 1.0);
        }
        let qa = mix(p0, p1, t);
        let qb = mix(p1, p3, t);
        d = length(in.pt - mix(qa, qb, t));
    } else {
        var best_t = 0.0;
        var best_d2 = 1e12;
        var prev = p0;
        for (var seg: u32 = 1u; seg <= 8u; seg = seg + 1u) {
            let t1 = f32(seg) * 0.125;
            let cur = eval_cubic(p0, p1, p2, p3, t1);
            let e = cur - prev;
            let u = clamp(dot(in.pt - prev, e) / max(dot(e, e), 1e-8), 0.0, 1.0);
            let diff = in.pt - (prev + e * u);
            let d2 = dot(diff, diff);
            if (d2 < best_d2) {
                best_d2 = d2;
                best_t = (f32(seg - 1u) + u) * 0.125;
            }
            prev = cur;
        }
        t = best_t;
        for (var nr: u32 = 0u; nr < 3u; nr = nr + 1u) {
            let pos_c = eval_cubic(p0, p1, p2, p3, t);
            let vel = eval_cubic_deriv(p0, p1, p2, p3, t);
            t = clamp(t - dot(pos_c - in.pt, vel) / (dot(vel, vel) + 1e-5), 0.0, 1.0);
        }
        d = length(in.pt - eval_cubic(p0, p1, p2, p3, t));
    }

    if (t < 0.0 || t > 1.0) {
        if ((s.flags & STROKE_FLAG_ROUND_CAP) == 0u) {
            discard;
        }
        d = min(length(in.pt - p0), length(in.pt - p3));
    }
    if (s.dash_period > 0.0) {
        let phase = (fract(t * max(length(p3 - p0), 1.0) / s.dash_period) - 0.5) * s.dash_period;
        d = length(vec2<f32>(phase, d));
    }
    let cov = clamp((half_w + 0.5 * aa - d) / aa, 0.0, 1.0);
    return unpack_rgba8(s.ink_rgba) * cov;
}

struct PicOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) pt: vec2<f32>,
    @location(1) uv: vec2<f32>,
    @location(2) @interpolate(flat) idx: u32,
};

@vertex
fn picture_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> PicOut {
    let m = pictures[i];
    let o = corner(v);
    let pt = vec2<f32>(m.rect_x, m.rect_y) + o * vec2<f32>(m.rect_w, m.rect_h);
    let uv = mix(vec2<f32>(m.uv_u0, m.uv_v0), vec2<f32>(m.uv_u1, m.uv_v1), o);
    return PicOut(place(pt), pt, uv, i);
}

@fragment
fn picture_fs(in: PicOut) -> @location(0) vec4<f32> {
    let m = pictures[in.idx];
    if ((m.flags & PIC_FLAG_CLIP) != 0u && m.clip_w > 0.0 && m.clip_h > 0.0) {
        if (in.pt.x < m.clip_x || in.pt.x > m.clip_x + m.clip_w || in.pt.y < m.clip_y || in.pt.y > m.clip_y + m.clip_h) {
            discard;
        }
    }
    let texel = textureSampleLevel(atlas_tex, linear_sampler, in.uv, 0.0);
    let tint = unpack_rgba8(m.tint_rgba);
    let premul = vec4<f32>(texel.x * texel.w, texel.y * texel.w, texel.z * texel.w, texel.w);
    return premul * tint;
}

struct GlyphOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) pt: vec2<f32>,
    @location(1) uv: vec2<f32>,
    @location(2) @interpolate(flat) ink: vec4<f32>,
    @location(3) @interpolate(flat) tone: vec3<f32>,
    @location(4) @interpolate(flat) flags: u32,
    @location(5) @interpolate(flat) clip_x: u32,
    @location(6) @interpolate(flat) clip_y: u32,
};

@vertex
fn glyph_vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> GlyphOut {
    let g = glyphs[i];
    let o = corner(v);
    let inv_cut = 1.0 / max(frame.cut, 0.001);
    let pt = (vec2<f32>(g.pos_x, g.pos_y) + o * vec2<f32>(g.size_w, g.size_h) * g.share) * inv_cut;
    let dims = vec2<f32>(textureDimensions(atlas_tex));
    let uv = (vec2<f32>(g.atlas_u, g.atlas_v) + o * vec2<f32>(g.size_w, g.size_h)) / max(dims, vec2<f32>(1.0, 1.0));
    let ink = unpack_rgba8(g.ink_rgba);
    let rgb = ink.xyz / max(ink.w, 1e-6);
    let light = clamp(dot(rgb, vec3<f32>(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    let shown = encode_srgb(light);
    let tone = vec3<f32>(light, shown, smoothstep(0.35, 0.65, shown));
    return GlyphOut(place(pt), pt, uv, ink, tone, g.flags, g.clip_x, g.clip_y);
}

@fragment
fn glyph_fs(in: GlyphOut) -> @location(0) vec4<f32> {
    if ((in.flags & GLYPH_FLAG_CLIP) != 0u && clip_packed(in.pt, in.clip_x, in.clip_y)) {
        discard;
    }
    let a = textureSampleLevel(atlas_tex, linear_sampler, in.uv, 0.0).x;
    if (a <= 0.002) {
        discard;
    }
    var k = a;
    if (in.tone.z <= 0.0) {
        k = stem_over_ground(a, in.tone, 0.94);
    } else if (in.tone.z >= 1.0) {
        k = stem_over_ground(a, in.tone, 0.06);
    } else {
        let d_light = stem_over_ground(a, in.tone, 0.94);
        let d_dark = stem_over_ground(a, in.tone, 0.06);
        k = mix(d_light, d_dark, in.tone.z);
    }
    return in.ink * k;
}
