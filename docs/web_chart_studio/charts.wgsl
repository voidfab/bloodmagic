// ChartStudio — Pure WebGPU WGSL renderer for Blood 0.0.19 WASM zero-copy buffers
// Renders all 4 interactive data-viz panes in a single antialiased fragment pass:
//   1. 256-pt multi-series streaming Catmull-Rom splines + gradient fill + EMA
//   2. 64-bar OHLCV candlesticks + EMA-12 + volume histogram
//   3. 8x3 latency percentile beveled bars + peak-hold markers
//   4. 32x16 bilinear thermal density heatmap + isoline contours + color ramp

struct Uniforms {
  view_w: f32,
  view_h: f32,
  dpr: f32,
  time_s: f32,
  theme: f32,
  focus_pane: f32,
  ramp_id: f32,
  live: f32,
  x_min: f32,
  x_max: f32,
  hover_active: f32,
  hover_pane: f32,
  hover_u: f32,
  hover_v: f32,
  hover_idx: f32,
  hover_sub: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> stream_buf: array<vec4<f32>, 256>;
@group(0) @binding(2) var<storage, read> candle_buf: array<vec4<f32>, 128>;
@group(0) @binding(3) var<storage, read> bar_buf: array<vec4<f32>, 24>;
@group(0) @binding(4) var<storage, read> heat_buf: array<f32, 512>;
@group(0) @binding(5) var<storage, read> tick_buf: array<f32, 64>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  let pos = p[vid];
  var out: VsOut;
  out.pos = vec4<f32>(pos, 0.0, 1.0);
  out.uv = vec2<f32>(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  return out;
}

struct Palette {
  bg: vec3<f32>,
  card: vec3<f32>,
  plot_bg: vec3<f32>,
  header_bg: vec3<f32>,
  border: vec3<f32>,
  grid: vec3<f32>,
  c_req: vec3<f32>,
  c_gpu: vec3<f32>,
  c_tok: vec3<f32>,
  c_ema: vec3<f32>,
  c_bull: vec3<f32>,
  c_bear: vec3<f32>,
  c_cross: vec3<f32>,
  is_light: f32,
};

fn get_palette(theme_id: u32) -> Palette {
  var pal: Palette;
  if (theme_id == 1u) {
    // Paper Light
    pal.bg        = vec3<f32>(0.886, 0.914, 0.949);
    pal.card      = vec3<f32>(0.969, 0.980, 0.992);
    pal.plot_bg   = vec3<f32>(0.937, 0.957, 0.980);
    pal.header_bg = vec3<f32>(0.918, 0.941, 0.969);
    pal.border    = vec3<f32>(0.733, 0.796, 0.867);
    pal.grid      = vec3<f32>(0.824, 0.867, 0.918);
    pal.c_req     = vec3<f32>(0.008, 0.518, 0.780);
    pal.c_gpu     = vec3<f32>(0.851, 0.467, 0.024);
    pal.c_tok     = vec3<f32>(0.486, 0.227, 0.929);
    pal.c_ema     = vec3<f32>(0.059, 0.114, 0.180);
    pal.c_bull    = vec3<f32>(0.020, 0.588, 0.412);
    pal.c_bear    = vec3<f32>(0.882, 0.114, 0.282);
    pal.c_cross   = vec3<f32>(0.180, 0.290, 0.420);
    pal.is_light  = 1.0;
  } else if (theme_id == 2u) {
    // Terminal Mint
    pal.bg        = vec3<f32>(0.018, 0.039, 0.030);
    pal.card      = vec3<f32>(0.031, 0.071, 0.055);
    pal.plot_bg   = vec3<f32>(0.020, 0.051, 0.039);
    pal.header_bg = vec3<f32>(0.043, 0.094, 0.074);
    pal.border    = vec3<f32>(0.106, 0.243, 0.188);
    pal.grid      = vec3<f32>(0.067, 0.165, 0.125);
    pal.c_req     = vec3<f32>(0.180, 0.902, 0.651);
    pal.c_gpu     = vec3<f32>(0.984, 0.749, 0.141);
    pal.c_tok     = vec3<f32>(0.220, 0.741, 0.973);
    pal.c_ema     = vec3<f32>(0.851, 0.976, 0.616);
    pal.c_bull    = vec3<f32>(0.180, 0.902, 0.651);
    pal.c_bear    = vec3<f32>(0.984, 0.443, 0.522);
    pal.c_cross   = vec3<f32>(0.541, 0.949, 0.788);
    pal.is_light  = 0.0;
  } else {
    // Obsidian Pro
    pal.bg        = vec3<f32>(0.027, 0.039, 0.063);
    pal.card      = vec3<f32>(0.051, 0.075, 0.118);
    pal.plot_bg   = vec3<f32>(0.035, 0.051, 0.082);
    pal.header_bg = vec3<f32>(0.067, 0.098, 0.153);
    pal.border    = vec3<f32>(0.141, 0.200, 0.294);
    pal.grid      = vec3<f32>(0.094, 0.137, 0.208);
    pal.c_req     = vec3<f32>(0.133, 0.827, 0.933);
    pal.c_gpu     = vec3<f32>(0.961, 0.725, 0.220);
    pal.c_tok     = vec3<f32>(0.659, 0.333, 0.969);
    pal.c_ema     = vec3<f32>(0.925, 0.957, 0.996);
    pal.c_bull    = vec3<f32>(0.133, 0.902, 0.584);
    pal.c_bear    = vec3<f32>(0.957, 0.247, 0.369);
    pal.c_cross   = vec3<f32>(0.600, 0.745, 0.910);
    pal.is_light  = 0.0;
  }
  return pal;
}

fn eval_ramp(t_in: f32, ramp_id: u32) -> vec3<f32> {
  let t = clamp(t_in, 0.0, 1.0);
  if (ramp_id == 1u) {
    // Viridis
    let c0 = vec3<f32>(0.267, 0.005, 0.329);
    let c1 = vec3<f32>(0.254, 0.265, 0.530);
    let c2 = vec3<f32>(0.164, 0.471, 0.558);
    let c3 = vec3<f32>(0.267, 0.679, 0.460);
    let c4 = vec3<f32>(0.993, 0.906, 0.144);
    if (t < 0.25) { return mix(c0, c1, t * 4.0); }
    if (t < 0.50) { return mix(c1, c2, (t - 0.25) * 4.0); }
    if (t < 0.75) { return mix(c2, c3, (t - 0.50) * 4.0); }
    return mix(c3, c4, (t - 0.75) * 4.0);
  } else if (ramp_id == 2u) {
    // Ice-Amber
    let c0 = vec3<f32>(0.035, 0.075, 0.165);
    let c1 = vec3<f32>(0.067, 0.325, 0.553);
    let c2 = vec3<f32>(0.220, 0.776, 0.878);
    let c3 = vec3<f32>(0.969, 0.745, 0.259);
    let c4 = vec3<f32>(0.996, 0.953, 0.820);
    if (t < 0.25) { return mix(c0, c1, t * 4.0); }
    if (t < 0.50) { return mix(c1, c2, (t - 0.25) * 4.0); }
    if (t < 0.75) { return mix(c2, c3, (t - 0.50) * 4.0); }
    return mix(c3, c4, (t - 0.75) * 4.0);
  }
  // Magma (default)
  let c0 = vec3<f32>(0.020, 0.016, 0.086);
  let c1 = vec3<f32>(0.282, 0.078, 0.443);
  let c2 = vec3<f32>(0.714, 0.215, 0.475);
  let c3 = vec3<f32>(0.980, 0.525, 0.224);
  let c4 = vec3<f32>(0.992, 0.957, 0.710);
  if (t < 0.25) { return mix(c0, c1, t * 4.0); }
  if (t < 0.50) { return mix(c1, c2, (t - 0.25) * 4.0); }
  if (t < 0.75) { return mix(c2, c3, (t - 0.50) * 4.0); }
  return mix(c3, c4, (t - 0.75) * 4.0);
}

fn catmull_rom(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
  let t2 = t * t;
  let t3 = t2 * t;
  return 0.5 * (
    (2.0 * p1) +
    (-p0 + p2) * t +
    (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
    (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
  );
}

fn sample_stream_spline(fx: f32) -> vec4<f32> {
  let c = clamp(fx, 0.0, 255.0);
  let i1 = i32(floor(c));
  let t = c - f32(i1);
  let i0 = max(i1 - 1, 0);
  let i2 = min(i1 + 1, 255);
  let i3 = min(i1 + 2, 255);
  let s0 = stream_buf[u32(i0)];
  let s1 = stream_buf[u32(i1)];
  let s2 = stream_buf[u32(i2)];
  let s3 = stream_buf[u32(i3)];
  return vec4<f32>(
    catmull_rom(s0.x, s1.x, s2.x, s3.x, t),
    catmull_rom(s0.y, s1.y, s2.y, s3.y, t),
    catmull_rom(s0.z, s1.z, s2.z, s3.z, t),
    catmull_rom(s0.w, s1.w, s2.w, s3.w, t)
  );
}

fn sample_ema12_spline(fx: f32) -> f32 {
  let c = clamp(fx, 0.0, 63.0);
  let i1 = i32(floor(c));
  let t = c - f32(i1);
  let i0 = max(i1 - 1, 0);
  let i2 = min(i1 + 1, 63);
  let i3 = min(i1 + 2, 63);
  return catmull_rom(
    candle_buf[u32(i0) * 2u + 1u].y,
    candle_buf[u32(i1) * 2u + 1u].y,
    candle_buf[u32(i2) * 2u + 1u].y,
    candle_buf[u32(i3) * 2u + 1u].y,
    t
  );
}

fn sample_heat_bilinear(pu: f32, pv: f32) -> f32 {
  let gx = clamp(pu * 32.0 - 0.5, 0.0, 31.0);
  let gy = clamp(pv * 16.0 - 0.5, 0.0, 15.0);
  let x0 = u32(floor(gx));
  let y0 = u32(floor(gy));
  let x1 = min(x0 + 1u, 31u);
  let y1 = min(y0 + 1u, 15u);
  let fx = gx - f32(x0);
  let fy = gy - f32(y0);
  let v00 = heat_buf[y0 * 32u + x0];
  let v10 = heat_buf[y0 * 32u + x1];
  let v01 = heat_buf[y1 * 32u + x0];
  let v11 = heat_buf[y1 * 32u + x1];
  return mix(mix(v00, v10, fx), mix(v01, v11, fx), fy);
}

fn draw_curve_aa(
  col: vec3<f32>,
  curve_col: vec3<f32>,
  y_px: f32,
  cy_px: f32,
  dy_dx: f32,
  half_w: f32,
  glow_amp: f32,
  is_light: f32
) -> vec3<f32> {
  let perp = abs(y_px - cy_px) / sqrt(1.0 + dy_dx * dy_dx);
  let core = 1.0 - smoothstep(half_w - 0.65, half_w + 0.65, perp);
  var out = col;
  if (glow_amp > 0.001 && is_light < 0.5) {
    let glow = exp(-perp * 0.28) * glow_amp;
    out = out + curve_col * glow;
  }
  return mix(out, curve_col, core);
}

fn draw_grid_ticks(
  col: vec3<f32>,
  pane_slot: u32,
  pv: f32,
  plot_h_px: f32,
  grid_col: vec3<f32>
) -> vec3<f32> {
  let base = pane_slot * 16u;
  let ymin = tick_buf[base + 0u];
  let ymax = tick_buf[base + 1u];
  let span = max(0.0001, ymax - ymin);
  let cnt = min(u32(tick_buf[base + 3u] + 0.5), 8u);
  var out = col;
  for (var i: u32 = 0u; i < 8u; i = i + 1u) {
    if (i >= cnt) { break; }
    let tv = tick_buf[base + 4u + i];
    let ty = 1.0 - (tv - ymin) / span;
    let d_px = abs(pv - ty) * plot_h_px;
    let a = (1.0 - smoothstep(0.35, 1.15, d_px)) * 0.72;
    out = mix(out, grid_col, a);
  }
  return out;
}

@fragment
fn fs_main(inp: VsOut) -> @location(0) vec4<f32> {
  let pal = get_palette(u32(u.theme + 0.5));
  let focus = u32(u.focus_pane + 0.5);
  let ramp = u32(u.ramp_id + 0.5);

  var pane: u32 = 1u;
  var lx: f32 = inp.uv.x;
  var ly: f32 = inp.uv.y;
  var pane_w_px: f32 = u.view_w;
  var pane_h_px: f32 = u.view_h;

  if (focus == 0u) {
    let col_i = select(0u, 1u, inp.uv.x >= 0.5);
    let row_i = select(0u, 1u, inp.uv.y >= 0.5);
    pane = row_i * 2u + col_i + 1u;
    lx = select(inp.uv.x * 2.0, (inp.uv.x - 0.5) * 2.0, col_i == 1u);
    ly = select(inp.uv.y * 2.0, (inp.uv.y - 0.5) * 2.0, row_i == 1u);
    pane_w_px = u.view_w * 0.5;
    pane_h_px = u.view_h * 0.5;
  } else {
    pane = focus;
  }

  let px = lx * pane_w_px;
  let py = ly * pane_h_px;

  // Outer card gap & crisp 1px architectural frame
  let gap = select(5.0, 7.0, focus > 0u);
  let in_card = (px >= gap && px <= pane_w_px - gap && py >= gap && py <= pane_h_px - gap);
  if (!in_card) {
    return vec4<f32>(pal.bg, 1.0);
  }

  var col = pal.card;

  // Header strip inside top of card
  let hdr_h = select(29.0, 36.0, focus > 0u);
  if (py < gap + hdr_h) {
    col = pal.header_bg;
  }
  if (abs(py - (gap + hdr_h)) < 0.75) {
    col = pal.border;
  }

  // Highlight active hovered card border
  let is_hov_pane = (u.hover_active > 0.5 && u32(u.hover_pane + 0.5) == pane);
  let border_dist = min(min(px - gap, pane_w_px - gap - px), min(py - gap, pane_h_px - gap - py));
  if (border_dist < 1.15) {
    let bcol = select(pal.border, pal.c_req, is_hov_pane);
    return vec4<f32>(bcol, 1.0);
  }

  // Exact shared plot rect margins
  let pad_l = select(0.095, 0.068, focus > 0u);
  let pad_r = select(0.965, 0.972, focus > 0u);
  let pad_t = select(0.155, 0.105, focus > 0u);
  let pad_b = select(0.865, 0.895, focus > 0u);

  let pl_px = pad_l * pane_w_px;
  let pr_px = pad_r * pane_w_px;
  let pt_px = pad_t * pane_h_px;
  let pb_px = pad_b * pane_h_px;
  let plot_w_px = max(1.0, pr_px - pl_px);
  let plot_h_px = max(1.0, pb_px - pt_px);

  // Subtle vertical ramp legend on right margin of Pane 4
  if (pane == 4u && px > pr_px + 4.0 && px < pr_px + 13.0 && py >= pt_px && py <= pb_px) {
    let rt = 1.0 - (py - pt_px) / plot_h_px;
    col = eval_ramp(rt, ramp);
    return vec4<f32>(col, 1.0);
  }

  let in_plot = (px >= pl_px && px <= pr_px && py >= pt_px && py <= pb_px);
  if (!in_plot) {
    return vec4<f32>(col, 1.0);
  }

  let pu = clamp((px - pl_px) / plot_w_px, 0.0, 1.0);
  let pv = clamp((py - pt_px) / plot_h_px, 0.0, 1.0);
  let plot_x = pu * plot_w_px;
  let plot_y = pv * plot_h_px;

  col = pal.plot_bg;

  // Plot outer frame hairline
  let p_edge = min(min(plot_x, plot_w_px - plot_x), min(plot_y, plot_h_px - plot_y));

  if (pane == 1u) {
    // =========================================================================
    // PANE 1: 256-sample multi-series streaming splines + gradient fill + EMA
    // =========================================================================
    col = draw_grid_ticks(col, 0u, pv, plot_h_px, pal.grid);
    // Vertical time gridlines (6 divisions)
    let vg = abs(fract(pu * 6.0 + 0.5) - 0.5) * (plot_w_px / 6.0);
    col = mix(col, pal.grid, (1.0 - smoothstep(0.3, 1.0, vg)) * 0.42);

    let ymin = tick_buf[0u];
    let ymax = tick_buf[1u];
    let yspan = max(0.001, ymax - ymin);
    let xspan = max(0.001, u.x_max - u.x_min);

    let fx = (u.x_min + pu * xspan) * 255.0;
    let eps = (xspan / plot_w_px) * 255.0;
    let s_cur = sample_stream_spline(fx);
    let s_prv = sample_stream_spline(fx - eps);
    let s_nxt = sample_stream_spline(fx + eps);

    let y_req = (1.0 - (s_cur.x - ymin) / yspan) * plot_h_px;
    let y_gpu = (1.0 - (s_cur.y - ymin) / yspan) * plot_h_px;
    let y_tok = (1.0 - (s_cur.z - ymin) / yspan) * plot_h_px;
    let y_ema = (1.0 - (s_cur.w - ymin) / yspan) * plot_h_px;

    let d_req = ((s_prv.x - s_nxt.x) / yspan) * plot_h_px * 0.5;
    let d_gpu = ((s_prv.y - s_nxt.y) / yspan) * plot_h_px * 0.5;
    let d_tok = ((s_prv.z - s_nxt.z) / yspan) * plot_h_px * 0.5;
    let d_ema = ((s_prv.w - s_nxt.w) / yspan) * plot_h_px * 0.5;

    // Translucent gradient area fills under REQ/S and TOK/S
    if (plot_y >= y_req) {
      let depth = clamp((plot_y - y_req) / max(1.0, plot_h_px - y_req), 0.0, 1.0);
      let fill_a = (1.0 - depth) * (1.0 - depth) * select(0.26, 0.16, pal.is_light > 0.5);
      col = mix(col, pal.c_req, fill_a);
    }
    if (plot_y >= y_tok) {
      let depth = clamp((plot_y - y_tok) / max(1.0, plot_h_px - y_tok), 0.0, 1.0);
      let fill_a = (1.0 - depth) * (1.0 - depth) * select(0.11, 0.07, pal.is_light > 0.5);
      col = mix(col, pal.c_tok, fill_a);
    }

    // Draw curves back-to-front with analytic AA & outer glow
    col = draw_curve_aa(col, pal.c_tok, plot_y, y_tok, d_tok, 1.15, 0.16, pal.is_light);
    col = draw_curve_aa(col, pal.c_gpu, plot_y, y_gpu, d_gpu, 1.25, 0.18, pal.is_light);
    col = draw_curve_aa(col, pal.c_req, plot_y, y_req, d_req, 1.65, 0.30, pal.is_light);

    // Crisp dashed EMA curve
    let dash = step(0.32, fract(plot_x / 9.0));
    if (dash > 0.5) {
      col = draw_curve_aa(col, pal.c_ema, plot_y, y_ema, d_ema, 1.05, 0.12, pal.is_light);
    }

    // Live pulsing tip dot at rightmost sample when viewing live edge
    if (u.x_max > 0.995) {
      let last_s = stream_buf[255u];
      let tip_y = (1.0 - (last_s.x - ymin) / yspan) * plot_h_px;
      let dist_tip = length(vec2<f32>(plot_x - (plot_w_px - 2.0), plot_y - tip_y));
      let pulse = 0.7 + 0.3 * sin(u.time_s * 6.0);
      if (pal.is_light < 0.5) {
        col = col + pal.c_req * exp(-dist_tip * 0.25) * 0.65 * pulse;
      }
      col = mix(col, pal.c_ema, 1.0 - smoothstep(2.2, 3.2, dist_tip));
    }

    // Snapped crosshair + multi-series rings
    if (is_hov_pane) {
      let hx = u.hover_u * plot_w_px;
      let hy = u.hover_v * plot_h_px;
      let v_line = 1.0 - smoothstep(0.4, 1.0, abs(plot_x - hx));
      let h_line = (1.0 - smoothstep(0.4, 1.0, abs(plot_y - hy))) * step(0.4, fract(plot_x / 6.0));
      col = mix(col, pal.c_cross, max(v_line * 0.55, h_line * 0.38));

      let si = u32(clamp(u.hover_idx + 0.5, 0.0, 255.0));
      let hs = stream_buf[si];
      let hy0 = (1.0 - (hs.x - ymin) / yspan) * plot_h_px;
      let hy1 = (1.0 - (hs.y - ymin) / yspan) * plot_h_px;
      let hy2 = (1.0 - (hs.z - ymin) / yspan) * plot_h_px;
      let d0 = length(vec2<f32>(plot_x - hx, plot_y - hy0));
      let d1 = length(vec2<f32>(plot_x - hx, plot_y - hy1));
      let d2 = length(vec2<f32>(plot_x - hx, plot_y - hy2));
      col = mix(col, pal.c_tok, 1.0 - smoothstep(2.5, 3.6, d2));
      col = mix(col, pal.c_gpu, 1.0 - smoothstep(2.5, 3.6, d1));
      col = mix(col, pal.c_req, 1.0 - smoothstep(3.2, 4.4, d0));
      col = mix(col, pal.plot_bg, 1.0 - smoothstep(1.2, 2.0, d0));
    }
  } else if (pane == 2u) {
    // =========================================================================
    // PANE 2: 64-bar OHLCV Candlesticks + EMA-12 + Volume Histogram
    // =========================================================================
    col = draw_grid_ticks(col, 1u, pv, plot_h_px, pal.grid);
    let vg = abs(fract(pu * 8.0 + 0.5) - 0.5) * (plot_w_px / 8.0);
    col = mix(col, pal.grid, (1.0 - smoothstep(0.3, 1.0, vg)) * 0.36);

    let ymin = tick_buf[16u];
    let ymax = tick_buf[17u];
    let yspan = max(0.001, ymax - ymin);
    let vmax = max(1.0, tick_buf[30u]);
    let xspan = max(0.001, u.x_max - u.x_min);

    let fx = (u.x_min + pu * xspan) * 63.0;
    let ci = u32(clamp(floor(fx + 0.5), 0.0, 63.0));
    let bar_spacing_px = plot_w_px / max(1.0, xspan * 63.0);
    let center_u = (f32(ci) / 63.0 - u.x_min) / xspan;
    let dx_px = abs(plot_x - center_u * plot_w_px);

    let c_ohlc = candle_buf[ci * 2u];
    let c_meta = candle_buf[ci * 2u + 1u];
    let is_bull = c_meta.w > 0.5;
    let c_col = select(pal.c_bear, pal.c_bull, is_bull);
    let is_hov_bar = (is_hov_pane && u32(u.hover_idx + 0.5) == ci);

    // Subtle hovered column highlight
    if (is_hov_bar && dx_px < bar_spacing_px * 0.5) {
      col = mix(col, pal.c_cross, 0.09);
    }

    // Volume histogram in bottom 22% of plot
    let vol_h = (c_meta.x / vmax) * (plot_h_px * 0.22);
    let vol_hw = clamp(bar_spacing_px * 0.36, 1.5, 16.0);
    if (dx_px <= vol_hw && (plot_h_px - plot_y) <= vol_h) {
      let va = select(0.22, 0.42, is_hov_bar);
      col = mix(col, c_col, va);
    }

    // OHLC Wick + Beveled Candle Body
    let y_op = (1.0 - (c_ohlc.x - ymin) / yspan) * plot_h_px;
    let y_hi = (1.0 - (c_ohlc.y - ymin) / yspan) * plot_h_px;
    let y_lo = (1.0 - (c_ohlc.z - ymin) / yspan) * plot_h_px;
    let y_cl = (1.0 - (c_ohlc.w - ymin) / yspan) * plot_h_px;
    let body_top = min(y_op, y_cl);
    let body_bot = max(y_op, y_cl);
    let body_hw = clamp(bar_spacing_px * 0.34, 1.6, 14.0);

    // High-low wick
    if (plot_y >= y_hi && plot_y <= y_lo) {
      let wa = 1.0 - smoothstep(0.55, 1.25, dx_px);
      col = mix(col, c_col, wa * 0.92);
    }

    // Candle body
    let body_min_h = max(body_bot - body_top, 1.8);
    let b_bot = body_top + body_min_h;
    if (plot_y >= body_top && plot_y <= b_bot && dx_px <= body_hw) {
      let edge_x = body_hw - dx_px;
      let edge_y = min(plot_y - body_top, b_bot - plot_y);
      let grad = 1.0 - 0.18 * clamp((plot_y - body_top) / body_min_h, 0.0, 1.0);
      var bcol = c_col * grad;
      if (is_hov_bar && (edge_x < 1.2 || edge_y < 1.2)) {
        bcol = pal.c_ema;
      } else if (edge_y < 1.0 && plot_y - body_top < 1.2) {
        bcol = mix(bcol, vec3<f32>(1.0), 0.25);
      }
      col = bcol;
    }

    // Smooth glowing EMA-12 spline overlay
    let eps = (xspan / plot_w_px) * 63.0;
    let e_cur = sample_ema12_spline(fx);
    let e_prv = sample_ema12_spline(fx - eps);
    let e_nxt = sample_ema12_spline(fx + eps);
    let y_ema12 = (1.0 - (e_cur - ymin) / yspan) * plot_h_px;
    let d_ema12 = ((e_prv - e_nxt) / yspan) * plot_h_px * 0.5;
    col = draw_curve_aa(col, pal.c_gpu, plot_y, y_ema12, d_ema12, 1.45, 0.28, pal.is_light);

    // Crosshair hairlines
    if (is_hov_pane) {
      let hx = u.hover_u * plot_w_px;
      let hy = u.hover_v * plot_h_px;
      let v_line = 1.0 - smoothstep(0.4, 1.0, abs(plot_x - hx));
      let h_line = (1.0 - smoothstep(0.4, 1.0, abs(plot_y - hy))) * step(0.4, fract(plot_x / 6.0));
      col = mix(col, pal.c_cross, max(v_line * 0.45, h_line * 0.45));
    }
  } else if (pane == 3u) {
    // =========================================================================
    // PANE 3: 8-Category x 3-Series (p50, p95, p99) Spring-Animated Bars
    // =========================================================================
    col = draw_grid_ticks(col, 2u, pv, plot_h_px, pal.grid);

    let ymin = tick_buf[32u];
    let ymax = tick_buf[33u];
    let yspan = max(0.001, ymax - ymin);

    let cat_f = pu * 8.0;
    let cat = min(u32(floor(cat_f)), 7u);
    let in_cat = cat_f - f32(cat);

    let is_hov_cat = (is_hov_pane && u32(u.hover_idx + 0.5) == cat);
    if (is_hov_cat) {
      col = mix(col, pal.c_cross, 0.08);
    }

    // Subtle vertical divider between category groups
    if (cat > 0u && in_cat * (plot_w_px / 8.0) < 0.9) {
      col = mix(col, pal.grid, 0.45);
    }

    // 3 bars centered inside [0.10 .. 0.90] of each category slot
    if (in_cat >= 0.10 && in_cat <= 0.90) {
      let sub_f = (in_cat - 0.10) / 0.80 * 3.0;
      let sub = min(u32(floor(sub_f)), 2u);
      let in_sub = sub_f - f32(sub);

      if (in_sub >= 0.10 && in_sub <= 0.90) {
        let bar = bar_buf[cat * 3u + sub];
        let val = bar.x;
        let peak = bar.w;
        let y_top = (1.0 - (val - ymin) / yspan) * plot_h_px;
        let y_pk  = (1.0 - (peak - ymin) / yspan) * plot_h_px;

        var bcol = pal.c_req;
        if (sub == 1u) { bcol = pal.c_gpu; }
        else if (sub == 2u) { bcol = pal.c_bear; }

        let is_hov_bar = (is_hov_cat && u32(u.hover_sub + 0.5) == sub);

        // Beveled vertical gradient bar body
        if (plot_y >= y_top) {
          let h_frac = clamp((plot_y - y_top) / max(1.0, plot_h_px - y_top), 0.0, 1.0);
          var shade = mix(bcol * 1.08, bcol * 0.58, h_frac);
          if (plot_y - y_top < 2.0) {
            shade = mix(shade, vec3<f32>(1.0), 0.32);
          }
          let edge_l = (in_sub - 0.10) * (plot_w_px / 30.0);
          let edge_r = (0.90 - in_sub) * (plot_w_px / 30.0);
          if (is_hov_bar && (edge_l < 1.3 || edge_r < 1.3 || (plot_y - y_top) < 1.5)) {
            shade = pal.c_ema;
          }
          col = shade;
        }

        // Floating peak-hold cap
        if (abs(plot_y - y_pk) <= 1.25 && peak > val + 0.6) {
          col = mix(bcol, pal.c_ema, 0.55);
        }
      }
    }

    if (is_hov_pane) {
      let hy = u.hover_v * plot_h_px;
      let h_line = (1.0 - smoothstep(0.4, 1.0, abs(plot_y - hy))) * step(0.4, fract(plot_x / 6.0));
      col = mix(col, pal.c_cross, h_line * 0.52);
    }
  } else {
    // =========================================================================
    // PANE 4: 32x16 2D Thermal / Latency Density Heatmap + Isoline Contours
    // =========================================================================
    let d = sample_heat_bilinear(pu, pv);
    col = eval_ramp(d, ramp);

    // Analytical finite-difference gradient for uniform-safe isoline contour rings
    let du = 1.0 / plot_w_px;
    let dv = 1.0 / plot_h_px;
    let ddx = sample_heat_bilinear(min(1.0, pu + du), pv) - d;
    let ddy = sample_heat_bilinear(pu, min(1.0, pv + dv)) - d;
    let grad_px = max(0.0005, sqrt(ddx * ddx + ddy * ddy));

    let levels = 8.0;
    let f = fract(d * levels);
    let dist_iso = min(f, 1.0 - f) / (grad_px * levels);
    let iso_a = (1.0 - smoothstep(0.4, 1.35, dist_iso)) * 0.34;
    col = mix(col, vec3<f32>(1.0, 0.98, 0.94), iso_a);

    // Subtle 32x16 micro-cell grid
    let cx = abs(fract(pu * 32.0 + 0.5) - 0.5) * (plot_w_px / 32.0);
    let cy = abs(fract(pv * 16.0 + 0.5) - 0.5) * (plot_h_px / 16.0);
    let cell_line = 1.0 - smoothstep(0.25, 0.85, min(cx, cy));
    col = mix(col, pal.bg, cell_line * 0.14);

    // Precision crosshair reticles + concentric probe ring
    if (is_hov_pane) {
      let hx = u.hover_u * plot_w_px;
      let hy = u.hover_v * plot_h_px;
      let dp = length(vec2<f32>(plot_x - hx, plot_y - hy));
      let ring = 1.0 - smoothstep(0.6, 1.4, abs(dp - 8.5));
      let center_dot = 1.0 - smoothstep(1.4, 2.2, dp);
      let ch_v = (1.0 - smoothstep(0.4, 1.0, abs(plot_x - hx))) * step(10.0, dp);
      let ch_h = (1.0 - smoothstep(0.4, 1.0, abs(plot_y - hy))) * step(10.0, dp);
      col = mix(col, vec3<f32>(1.0, 1.0, 1.0), max(max(ring * 0.92, center_dot), max(ch_v, ch_h) * 0.45));
    }
  }

  // Crisp 1px plot border
  if (p_edge < 1.0) {
    col = mix(col, pal.border, 0.85);
  }

  return vec4<f32>(col, 1.0);
}
