struct TimelineTrackUniforms {
    viewport: vec4<f32>,
    layout_cfg: vec4<f32>,
    play_cfg: vec4<f32>,
    curve_p1p2: vec4<f32>,
    clip_a: vec4<f32>,
    clip_b: vec4<f32>,
    bg_color: vec4<f32>,
    lane_bg: vec4<f32>,
    border_rgba: vec4<f32>,
    playhead_rgba: vec4<f32>,
    clip_col_a: vec4<f32>,
    clip_col_b: vec4<f32>,
    clip_col_c: vec4<f32>,
    clip_col_d: vec4<f32>,
    grade_cfg: vec4<f32>,
    reserved: vec4<f32>,    // z: edge_mode
};

@group(0) @binding(0) var<uniform> u: TimelineTrackUniforms;
@group(0) @binding(1) var<storage, read_write> out_pixels: array<u32>;

fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(127.1, 311.7));
    p += dot(p, p + vec2<f32>(19.19, 19.19));
    return fract(p.x * p.y);
}

// 0 and 1 preserve the original inputs. Positive modes use the industrial
// material. 2 = square, 3 = opposing chamfers, 4 = rounded. Negative
// modes change the silhouette only, retaining the classic material.
fn industrial() -> bool { return u.reserved.z >= 2.0; }

fn sd_box(p: vec2<f32>, b: vec2<f32>, r_in: f32) -> f32 {
    let edge_mode = abs(u.reserved.z);
    if (edge_mode >= 2.0 && edge_mode < 3.5) {
        let q0 = abs(p) - b;
        let edge = max(q0.x, q0.y);
        if (edge_mode < 2.5) { return edge; }
        let cut = min(max(0.0, r_in * 0.65), min(b.x, b.y) * 0.62);
        return max(edge, (abs(p.x - p.y) - b.x - b.y + cut) * 0.70710678);
    }
    let r = min(r_in, min(b.x, b.y) * 0.96);
    let q = abs(p) - max(b - vec2<f32>(r, r), vec2<f32>(0.0, 0.0));
    return length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_seg(p: vec2<f32>, a: vec2<f32>, b: vec2<f32>) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    return length(pa - ba * h);
}

fn eval_bezier(t: f32, p0: vec2<f32>, p1: vec2<f32>, p2: vec2<f32>, p3: vec2<f32>) -> vec2<f32> {
    let s = 1.0 - t;
    return p0 * (s * s * s) + p1 * (3.0 * s * s * t) + p2 * (3.0 * s * t * t) + p3 * (t * t * t);
}

fn linear_to_srgb(c: vec3<f32>) -> vec3<f32> {
    let x = max(c, vec3<f32>(0.0, 0.0, 0.0));
    let lo = x * 12.92;
    let hi = vec3<f32>(1.055, 1.055, 1.055) * pow(x, vec3<f32>(1.0 / 2.4, 1.0 / 2.4, 1.0 / 2.4)) - vec3<f32>(0.055, 0.055, 0.055);
    return select(hi, lo, x <= vec3<f32>(0.0031308, 0.0031308, 0.0031308));
}

fn eval_timeline_track(px: vec2<f32>) -> vec4<f32> {
    let res = max(u.viewport.xy, vec2<f32>(1.0, 1.0));
    let scale = max(u.reserved.x, 0.5);
    let aa = max(0.85 * scale, 0.75);
    let t_anim = u.viewport.z;

    let hdr_w = clamp(u.layout_cfg.x, 0.14, 0.28) * res.x;
    let ruler_h = max(u.layout_cfg.y * scale, 24.0 * scale);
    let track_h = max(u.layout_cfg.z * scale, 32.0 * scale);
    let tracks_y0 = ruler_h;
    let tracks_y1 = tracks_y0 + track_h * 4.0;
    let area_w = max(res.x - hdr_w, 1.0);

    var col = u.bg_color.rgb;

    // 1. SMPTE Ruler
    if (px.y < ruler_h) {
        col = u.lane_bg.rgb * 1.18;
        if (px.x >= hdr_w) {
            let rx = px.x - hdr_w;
            let loop_x0 = hdr_w + clamp(u.play_cfg.y, 0.05, 0.9) * area_w;
            let loop_x1 = hdr_w + clamp(u.play_cfg.z, 0.1, 0.98) * area_w;
            if (px.x >= loop_x0 && px.x <= loop_x1 && px.y < 6.0 * scale) {
                col = mix(col, u.playhead_rgba.rgb, 0.65);
            }
            let maj_step = area_w / 8.0;
            let min_step = maj_step / 4.0;
            let d_maj = abs(fract(rx / maj_step + 0.5) - 0.5) * maj_step;
            let d_min = abs(fract(rx / min_step + 0.5) - 0.5) * min_step;
            if (px.y > ruler_h - 11.0 * scale) {
                col = mix(col, vec3<f32>(0.68, 0.78, 0.92), (1.0 - smoothstep(0.0, 1.1 * scale, d_maj)) * 0.78);
            }
            if (px.y > ruler_h - 5.5 * scale) {
                col = mix(col, u.border_rgba.rgb, (1.0 - smoothstep(0.0, 0.9 * scale, d_min)) * 0.55);
            }
        } else {
            let smpte_d = sd_box(px - vec2<f32>(hdr_w * 0.5, ruler_h * 0.5), vec2<f32>(hdr_w * 0.36, 5.5 * scale), 3.0 * scale);
            col = mix(col, u.playhead_rgba.rgb * 0.45, (1.0 - smoothstep(-aa, aa, smpte_d)) * 0.75);
        }
        let hb = 1.0 - smoothstep(0.0, 1.0 * scale, abs(px.y - ruler_h));
        col = mix(col, u.border_rgba.rgb, hb);
    }

    // 2. Four multi-track lanes + headers + clips
    if (px.y >= tracks_y0 && px.y < tracks_y1) {
        let track_i = clamp(i32(floor((px.y - tracks_y0) / track_h)), 0, 3);
        let ly = tracks_y0 + f32(track_i) * track_h;
        let cy = ly + track_h * 0.5;
        let alt = select(0.92, 1.05, (track_i % 2) == 0);
        col = u.lane_bg.rgb * alt;

        if (px.x < hdr_w) {
            col = u.lane_bg.rgb * 1.12;
            let bar_col = select(
                select(u.clip_col_c.rgb, u.clip_col_d.rgb, track_i == 3),
                select(u.clip_col_a.rgb, u.clip_col_b.rgb, track_i == 1),
                track_i < 2,
            );
            let stripe = sd_box(px - vec2<f32>(3.0 * scale, cy), vec2<f32>(2.5 * scale, track_h * 0.48), 0.0);
            col = mix(col, bar_col, 1.0 - smoothstep(-aa * 0.5, aa * 0.5, stripe));
            let lbl_d = sd_box(px - vec2<f32>(38.0 * scale, cy), vec2<f32>(24.0 * scale, 3.0 * scale), 1.8 * scale);
            col = mix(col, vec3<f32>(0.76, 0.84, 0.94), (1.0 - smoothstep(-aa * 0.6, aa * 0.6, lbl_d)) * 0.82);
            // Mute/Solo dots
            let md = select(length(px - vec2<f32>(hdr_w - 26.0 * scale, cy)) - 3.6 * scale, sd_box(px - vec2<f32>(hdr_w - 26.0 * scale, cy), vec2<f32>(2.8 * scale), 0.0), industrial());
            let sd = select(length(px - vec2<f32>(hdr_w - 13.0 * scale, cy)) - 3.6 * scale, sd_box(px - vec2<f32>(hdr_w - 13.0 * scale, cy), vec2<f32>(2.8 * scale), 0.0), industrial());
            col = mix(col, select(vec3<f32>(0.24, 0.28, 0.38), bar_col, track_i != 2), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, md));
            col = mix(col, select(vec3<f32>(0.24, 0.28, 0.38), u.clip_col_d.rgb, track_i == 1), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, sd));
        } else {
            // Grid lines
            let grid_step = area_w / 8.0;
            let gd = abs(fract((px.x - hdr_w) / grid_step + 0.5) - 0.5) * grid_step;
            col = mix(col, u.border_rgba.rgb, (1.0 - smoothstep(0.0, 0.9 * scale, gd)) * 0.22);

            if (track_i == 0) {
                // Audio clip with procedural waveform bars
                let x0 = hdr_w + u.clip_a.x * area_w;
                let x1 = hdr_w + u.clip_a.y * area_w;
                let cc = vec2<f32>((x0 + x1) * 0.5, cy);
                let ch = vec2<f32>((x1 - x0) * 0.5, track_h * 0.38);
                let cd = sd_box(px - cc, ch, 6.0 * scale);
                let cm = 1.0 - smoothstep(-aa, aa, cd);
                if (cm > 0.001) {
                    var ccol = u.clip_col_a.rgb * 0.32;
                    let lx = (px.x - x0) / max(x1 - x0, 1.0);
                    let amp = (0.28 + 0.68 * abs(sin(lx * 38.0 + t_anim * 0.6) * cos(lx * 11.0))) * ch.y * 0.85;
                    let wv = 1.0 - smoothstep(0.0, 1.1 * scale, abs(px.y - cy) - amp);
                    let bar_gap = smoothstep(0.2, 0.45, fract((px.x - x0) / (4.5 * scale)));
                    ccol = mix(ccol, u.clip_col_a.rgb, wv * bar_gap * 0.92);
                    col = mix(col, ccol, cm);
                }
                col = mix(col, u.clip_col_a.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(cd))) * 0.85);
            } else if (track_i == 1) {
                // Color ramp video clip
                let x0 = hdr_w + u.clip_a.z * area_w;
                let x1 = hdr_w + u.clip_a.w * area_w;
                let cc = vec2<f32>((x0 + x1) * 0.5, cy);
                let ch = vec2<f32>((x1 - x0) * 0.5, track_h * 0.38);
                let cd = sd_box(px - cc, ch, 6.0 * scale);
                let cm = 1.0 - smoothstep(-aa, aa, cd);
                if (cm > 0.001) {
                    let u_clip = clamp((px.x - x0) / max(x1 - x0, 1.0), 0.0, 1.0);
                    let rcol = select(mix(u.clip_col_b.rgb * 0.72, u.clip_col_a.rgb * 0.82, u_clip), u.clip_col_b.rgb * 0.37, industrial());
                    col = mix(col, rcol, cm * 0.82);
                }
                col = mix(col, u.clip_col_b.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(cd))) * 0.9);
            } else if (track_i == 2) {
                // Event cue diamond keyframes
                for (var k: i32 = 0; k < 5; k = k + 1) {
                    let kx = hdr_w + (0.14 + f32(k) * 0.17) * area_w;
                    let kp = px - vec2<f32>(kx, cy);
                    let kr = vec2<f32>(kp.x * 0.7071 - kp.y * 0.7071, kp.x * 0.7071 + kp.y * 0.7071);
                    let kd = sd_box(kr, vec2<f32>(6.5 * scale, 6.5 * scale), 1.0 * scale);
                    col = mix(col, u.clip_col_c.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, kd));
                    if (!industrial()) { col = mix(col, vec3<f32>(1.0, 1.0, 1.0), (1.0 - smoothstep(0.0, 1.0 * scale, abs(kd))) * 0.55); }
                }
            } else {
                // GPU Trace span bars
                let x0 = hdr_w + u.clip_b.x * area_w;
                let x1 = hdr_w + u.clip_b.y * area_w;
                let cc = vec2<f32>((x0 + x1) * 0.5, cy);
                let ch = vec2<f32>((x1 - x0) * 0.5, track_h * 0.34);
                let cd = sd_box(px - cc, ch, 5.0 * scale);
                col = mix(col, u.clip_col_d.rgb * 0.42, (1.0 - smoothstep(-aa, aa, cd)) * 0.92);
                col = mix(col, u.clip_col_d.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(cd))) * 0.85);
                let x2 = hdr_w + u.clip_b.z * area_w;
                let x3 = hdr_w + u.clip_b.w * area_w;
                let c2 = vec2<f32>((x2 + x3) * 0.5, cy);
                let h2 = vec2<f32>((x3 - x2) * 0.5, track_h * 0.34);
                let d2 = sd_box(px - c2, h2, 5.0 * scale);
                col = mix(col, u.playhead_rgba.rgb * 0.36, (1.0 - smoothstep(-aa, aa, d2)) * 0.92);
                col = mix(col, u.playhead_rgba.rgb, (1.0 - smoothstep(0.0, 1.2 * scale, abs(d2))) * 0.85);
            }
        }
        // Horizontal lane separator
        let ls = 1.0 - smoothstep(0.0, 0.9 * scale, abs(px.y - (ly + track_h)));
        col = mix(col, u.border_rgba.rgb, ls * 0.55);
    }

    // 3. Lower Cubic Bezier Curve Editor
    if (px.y >= tracks_y1) {
        col = u.bg_color.rgb * 0.82;
        let top_sep = 1.0 - smoothstep(0.0, 1.2 * scale, abs(px.y - tracks_y1));
        col = mix(col, u.border_rgba.rgb, top_sep * 0.9);
        if (px.x >= hdr_w + 16.0 * scale && px.x <= res.x - 16.0 * scale && px.y >= tracks_y1 + 14.0 * scale && px.y <= res.y - 14.0 * scale) {
            let p0 = vec2<f32>(hdr_w + 34.0 * scale, res.y - 24.0 * scale);
            let p3 = vec2<f32>(res.x - 34.0 * scale, tracks_y1 + 26.0 * scale);
            let span = p3 - p0;
            let p1 = p0 + vec2<f32>(u.curve_p1p2.x * span.x, u.curve_p1p2.y * span.y);
            let p2 = p0 + vec2<f32>(u.curve_p1p2.z * span.x, u.curve_p1p2.w * span.y);

            // Subtle curve editor grid
            let gx = abs(fract((px.x - p0.x) / max(span.x / 6.0, 1.0) + 0.5) - 0.5) * max(span.x / 6.0, 1.0);
            let gy = abs(fract((px.y - p3.y) / max(-span.y / 4.0, 1.0) + 0.5) - 0.5) * max(-span.y / 4.0, 1.0);
            let gm = max(1.0 - smoothstep(0.0, 0.9 * scale, gx), 1.0 - smoothstep(0.0, 0.9 * scale, gy));
            col = mix(col, u.border_rgba.rgb, gm * 0.24);

            // Tangent handle lines
            let h1 = sd_seg(px, p0, p1);
            let h2 = sd_seg(px, p3, p2);
            col = mix(col, u.clip_col_c.rgb, (1.0 - smoothstep(0.5 * scale, 1.5 * scale, min(h1, h2))) * 0.65);

            // Piecewise-linear SDF to Cubic Bezier
            var d_min = 1e6;
            var prev = p0;
            for (var s: i32 = 1; s <= 18; s = s + 1) {
                let curr = eval_bezier(f32(s) / 18.0, p0, p1, p2, p3);
                d_min = min(d_min, sd_seg(px, prev, curr));
                prev = curr;
            }
            if (!industrial()) { col += u.playhead_rgba.rgb * exp(-d_min / (7.0 * scale)) * 0.35; }
            col = mix(col, u.playhead_rgba.rgb, 1.0 - smoothstep(select(1.2, 0.48, industrial()) * scale, select(2.6, 1.74, industrial()) * scale, d_min));

            // Tangent handle knobs + endpoint diamonds
            let k1 = length(px - p1) - 5.2 * scale;
            let k2 = length(px - p2) - 5.2 * scale;
            col = mix(col, u.clip_col_c.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, min(k1, k2)));
            let e0 = length(px - p0) - 5.5 * scale;
            let e3 = length(px - p3) - 5.5 * scale;
            col = mix(col, vec3<f32>(0.96, 0.99, 1.0), 1.0 - smoothstep(-aa * 0.6, aa * 0.6, min(e0, e3)));
        }
    }

    // Vertical header divider
    let hd = 1.0 - smoothstep(0.0, 1.1 * scale, abs(px.x - hdr_w));
    col = mix(col, u.border_rgba.rgb, hd * 0.85);

    // 4. Playhead needle + shield cap across all tracks
    let ph_x = hdr_w + clamp(u.play_cfg.x, 0.02, 0.98) * area_w;
    let ph_d = abs(px.x - ph_x);
    if (!industrial()) { col += u.playhead_rgba.rgb * exp(-ph_d / (5.5 * scale)) * 0.25; }
    col = mix(col, u.playhead_rgba.rgb, 1.0 - smoothstep(0.5 * scale, 1.5 * scale, ph_d));
    let cap_d = sd_box(px - vec2<f32>(ph_x, 8.0 * scale), vec2<f32>(6.5 * scale, 7.0 * scale), 2.0 * scale);
    col = mix(col, u.playhead_rgba.rgb, 1.0 - smoothstep(-aa * 0.6, aa * 0.6, cap_d));

    // Industrial tokens are already in display space.
    if (industrial()) { return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0); }
    let expo = max(u.grade_cfg.x, 0.5);
    let mapped = linear_to_srgb(col * expo / (col * expo + vec3<f32>(1.0, 1.0, 1.0)));
    let dith = (hash21(px) - 0.5) / 255.0;
    return vec4<f32>(clamp(mapped + vec3<f32>(dith, dith, dith), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}

@compute @workgroup_size(16, 16, 1)
fn timeline_track_render(@builtin(global_invocation_id) gid: vec3<u32>) {
    let w = u32(u.viewport.x);
    let h = u32(u.viewport.y);
    if (gid.x >= w || gid.y >= h) {
        return;
    }
    let rgba = eval_timeline_track(vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5));
    let r = u32(clamp(rgba.r, 0.0, 1.0) * 255.0 + 0.5);
    let g = u32(clamp(rgba.g, 0.0, 1.0) * 255.0 + 0.5);
    let b = u32(clamp(rgba.b, 0.0, 1.0) * 255.0 + 0.5);
    let packed_rgba = (255u << 24u) | (b << 16u) | (g << 8u) | r;
    let packed_bgra = (255u << 24u) | (r << 16u) | (g << 8u) | b;
    out_pixels[gid.y * w + gid.x] = select(packed_rgba, packed_bgra, u.viewport.w > 0.5);
}

struct VsOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
    var verts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0),
    );
    let xy = verts[vid];
    var out: VsOut;
    out.pos = vec4<f32>(xy, 0.0, 1.0);
    out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
    return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    return eval_timeline_track(in.uv * u.viewport.xy);
}
