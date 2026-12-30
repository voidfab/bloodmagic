// SPDX-License-Identifier: MIT
// Study 58 — Amber CRT Automaton (CD-58, study_id 57, B5-E studio env/optics + B5-A micro-detail).

struct StageUniforms {
  u0: vec4<f32>, // time_s, width, height, dpr
  u1: vec4<f32>, // p0, p1, p2, study_id
  u2: vec4<f32>, // bloom_strength, bloom_threshold, ca_strength, exposure
  u3: vec4<f32>, // grain_strength, crt_mask, agx_enabled, agx_look
};

@group(0) @binding(0) var<uniform> u: StageUniforms;
@group(0) @binding(1) var<uniform> env_u: BmStudioEnvParams;
@group(0) @binding(2) var md_samp: sampler;
@group(0) @binding(3) var md_map0: texture_2d<f32>; // height, ao, curv, rough
@group(0) @binding(4) var md_map1: texture_2d<f32>; // nx, ny, aniso, grain

@group(0) @binding(5) var soft: texture_2d<f32>; // the small pass: distance, occlusion, two shadows

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  let x = f32((vid << 1u) & 2u);
  let y = f32(vid & 2u);
  out.uv = vec2<f32>(x, 1.0 - y);
  out.pos = vec4<f32>(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
  return out;
}

const MAT_WALL: f32 = 1.0;
const MAT_BIG_PANEL: f32 = 2.0;
const MAT_FRAME: f32 = 3.0;
const MAT_CASING: f32 = 4.0;
const MAT_GUNMETAL: f32 = 5.0;
const MAT_CRT_GLASS: f32 = 6.0;
const MAT_ARMOR: f32 = 7.0;
const MAT_OXBLOOD: f32 = 8.0;
const MAT_COPPER_HOSE: f32 = 9.0;
const MAT_KEYCAP: f32 = 10.0;
const MAT_SUB_SCREEN: f32 = 11.0;
const MAT_OCHRE_CABLE: f32 = 12.0;
const MAT_DARK_CABLE: f32 = 13.0;
const MAT_LED_AMBER: f32 = 14.0;
const MAT_DESK: f32 = 15.0;
const MAT_KB_PLATE: f32 = 16.0;
const MAT_BRASS: f32 = 17.0;
const MAT_DARK_HOSE: f32 = 18.0;

struct Hit {
  d: f32,
  m: f32,
};

struct Pose {
  t: f32,
  head_c: vec3<f32>,
  head_yaw: f32,
  head_pitch: f32,
  head_roll: f32,
  kb_c: vec3<f32>,
  kb_yaw: f32,
  kb_pitch: f32,
  desk_y: f32,
  flicker: f32,
  breath: f32,
  sway: f32,
  // How much each hand types, how far it is off the keys, and the key that is down by itself: column, row, depth.
  types_l: f32,
  types_r: f32,
  lift_l: f32,
  lift_r: f32,
  own_key: vec3<f32>,
};

// Everything repeats after this long, 10 pi. A rate that is no multiple of 0.2 is off by then, and `turned`
// makes up for it in the last seconds.
const ROUND: f32 = 31.4159265;
const TURN: f32 = 6.2831853;

// The angle after t seconds at this rate, brought to a whole number of turns at the end of the round.
fn turned(t: f32, rate: f32) -> f32 {
  return rate * t + (round(rate * 5.0) * 0.2 - rate) * ROUND * smoothstep(23.0, 31.0, t);
}

// The keys that go down with no hand on them: column, row, second. The sixth comes after a pause, the seventh ends
// the line, and the last four write the short one that the robot finds when the round begins.
const OWN_KEYS = array<vec3<f32>, 11>(
  vec3<f32>(0.0, 0.0, 15.2), vec3<f32>(0.0, 2.0, 16.7), vec3<f32>(3.0, 0.0, 17.9), vec3<f32>(-2.0, 0.0, 19.1),
  vec3<f32>(1.0, -1.0, 20.3), vec3<f32>(-3.0, 0.0, 22.9), vec3<f32>(6.0, 0.0, 24.1),
  vec3<f32>(-1.0, 1.0, 25.4), vec3<f32>(4.0, 1.0, 26.4), vec3<f32>(-4.0, 0.0, 27.4), vec3<f32>(1.0, 1.0, 28.4),
);
const LINE_END: f32 = 24.1;

fn make_pose(seconds: f32) -> Pose {
  let t = seconds - ROUND * floor(seconds / ROUND);
  var p: Pose;
  p.t = t;
  p.breath = sin(turned(t, 2.05));
  p.sway = sin(turned(t, 1.15));
  p.types_l = 1.0 - smoothstep(11.6, 12.0, t) * (1.0 - smoothstep(30.7, 31.2, t));
  p.types_r = 1.0 - smoothstep(12.5, 12.9, t) * (1.0 - smoothstep(30.5, 31.0, t));
  // The right hand goes on for a moment, comes up later and not as far.
  p.lift_l = smoothstep(12.2, 13.7, t) * (1.0 - smoothstep(29.2, 30.6, t));
  p.lift_r = 0.68 * smoothstep(13.1, 14.5, t) * (1.0 - smoothstep(28.9, 30.3, t));
  p.own_key = vec3<f32>(0.0, 0.0, 0.0);
  for (var i = 0; i < 11; i = i + 1) {
    let k = OWN_KEYS[i];
    let since = t - k.z;
    if (since > -0.1 && since < 0.9) { p.own_key = vec3<f32>(k.xy, smoothstep(-0.1, 0.03, since) * (1.0 - smoothstep(0.35, 0.9, since))); }
  }
  p.head_c = vec3<f32>(-0.04 + 0.020 * p.sway, 0.43 + 0.026 * p.breath, 0.12);
  p.head_yaw = 0.42 + 0.145 * sin(turned(t, 1.15) - 0.3);
  p.head_pitch = 0.17 + 0.105 * sin(turned(t, 1.55) + 0.4);
  p.head_roll = 0.088 * sin(turned(t, 1.05) + 0.9);
  p.desk_y = -0.52;
  p.kb_c = vec3<f32>(-0.08, -0.445, 0.58);
  p.kb_yaw = -0.26;
  p.kb_pitch = 0.34;
  p.flicker = 0.94 + 0.06 * sin(turned(t, 8.7)) + 0.10 * sin(t * 2.2 + 0.6);
  return p;
}

fn rot2(a: f32) -> mat2x2<f32> {
  let c = cos(a);
  let s = sin(a);
  return mat2x2<f32>(vec2<f32>(c, s), vec2<f32>(-s, c));
}

fn turn_head(d: vec3<f32>, po: Pose) -> vec3<f32> {
  var q = d;
  let xy = rot2(po.head_roll) * q.xy;
  q.x = xy.x;
  q.y = xy.y;
  let yz = rot2(po.head_pitch) * q.yz;
  q.y = yz.x;
  q.z = yz.y;
  let xz = rot2(po.head_yaw) * q.xz;
  q.x = xz.x;
  q.z = xz.y;
  return q;
}

fn turn_kb(d: vec3<f32>, po: Pose) -> vec3<f32> {
  var q = d;
  let yz = rot2(po.kb_pitch) * q.yz;
  q.y = yz.x;
  q.z = yz.y;
  let xz = rot2(-po.kb_yaw) * q.xz;
  q.x = xz.x;
  q.z = xz.y;
  return q;
}

// The head and keyboard turns, the same for every point of a frame.
var<private> head_turn: mat3x3<f32>;
var<private> kb_turn: mat3x3<f32>;

fn set_turns(po: Pose) {
  let x = vec3<f32>(1.0, 0.0, 0.0);
  let y = vec3<f32>(0.0, 1.0, 0.0);
  let z = vec3<f32>(0.0, 0.0, 1.0);
  head_turn = mat3x3<f32>(turn_head(x, po), turn_head(y, po), turn_head(z, po));
  kb_turn = mat3x3<f32>(turn_kb(x, po), turn_kb(y, po), turn_kb(z, po));
}

fn world_to_head(p: vec3<f32>, po: Pose) -> vec3<f32> {
  return (p - po.head_c) * head_turn;
}

fn head_dir_to_world(d: vec3<f32>, po: Pose) -> vec3<f32> {
  return bm_safe_norm(head_turn * d);
}

fn head_pt_to_world(q: vec3<f32>, po: Pose) -> vec3<f32> {
  return head_turn * q + po.head_c;
}

fn world_to_kb(p: vec3<f32>, po: Pose) -> vec3<f32> {
  return (p - po.kb_c) * kb_turn;
}

fn kb_pt_to_world(q: vec3<f32>, po: Pose) -> vec3<f32> {
  return kb_turn * q + po.kb_c;
}

fn hmin(a: Hit, b: Hit) -> Hit {
  if (a.d < b.d) { return a; }
  return b;
}

fn sd_box(p: vec3<f32>, b: vec3<f32>) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec3<f32>(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

fn sd_rbox(p: vec3<f32>, b: vec3<f32>, r: f32) -> f32 {
  return sd_box(p, b - vec3<f32>(r)) - r;
}

fn sd_box2(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - (b - vec2<f32>(r));
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn sd_cap(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, r: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

fn sd_tcap(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, ra: f32, rb: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

fn sd_orbox(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, hw: f32, hh: f32, r: f32) -> f32 {
  let dir = bm_safe_norm(b - a);
  let mid = (a + b) * 0.5;
  let hl = length(b - a) * 0.5;
  let up_ref = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(dir.y) > 0.88);
  let rt = bm_safe_norm(cross(up_ref, dir));
  let up = cross(dir, rt);
  let d = p - mid;
  return sd_rbox(vec3<f32>(dot(d, rt), dot(d, up), dot(d, dir)), vec3<f32>(hw, hh, hl), r);
}

fn sd_cyl_x(p: vec3<f32>, h: f32, r: f32) -> f32 {
  let d = vec2<f32>(length(p.yz) - r, abs(p.x) - h);
  return min(max(d.x, d.y), 0.0) + length(max(d, vec2<f32>(0.0)));
}

fn sd_cyl_z(p: vec3<f32>, h: f32, r: f32) -> f32 {
  let d = vec2<f32>(length(p.xy) - r, abs(p.z) - h);
  return min(max(d.x, d.y), 0.0) + length(max(d, vec2<f32>(0.0)));
}

// Nearest surface found so far. Parts that cannot be nearer are skipped, which leaves the picture
// the same. It starts from what the caller knows: a distance grows no faster than the point moves.
var<private> nearest: f32 = 1e5;

fn beyond(p: vec3<f32>, low: vec3<f32>, high: vec3<f32>) -> bool {
  return length(max(max(low - p, p - high), vec3<f32>(0.0))) > nearest;
}

fn sd_hose(p: vec3<f32>, a: vec3<f32>, b: vec3<f32>, sag: vec3<f32>, r: f32, freq: f32, amp: f32) -> f32 {
  if (sd_cap(p, a, b, r) - length(sag) - amp > nearest) { return 1e5; }
  var dmin = 1e5;
  var prev = a;
  for (var i = 1; i <= 12; i = i + 1) {
    let s = f32(i) / 12.0;
    let curr = mix(a, b, s) + sag * (4.0 * s * (1.0 - s));
    let pa = p - prev;
    let ba = curr - prev;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    let st = (f32(i - 1) + h) / 12.0;
    let rib = select(0.0, sin(st * freq) * amp, amp > 0.0);
    dmin = min(dmin, length(pa - ba * h) - (r + rib));
    prev = curr;
  }
  return dmin;
}

fn map_head(p: vec3<f32>, po: Pose) -> Hit {
  let q = world_to_head(p, po);
  let bb = sd_box(q - vec3<f32>(0.06, 0.08, -0.04), vec3<f32>(0.50, 0.54, 0.44));
  if (bb > min(0.25, nearest)) { return Hit(bb + 0.08, MAT_CASING); }

  let taper = 1.0 + clamp((-q.z - 0.06) * 0.28, 0.0, 0.16);
  let qt = vec3<f32>(q.x * taper, q.y * taper, q.z);
  var shell = sd_rbox(qt, vec3<f32>(0.256, 0.196, 0.214), 0.018);

  // Recessed CRT screen opening.
  let cav = max(sd_box2(q.xy - vec2<f32>(0.0, 0.005), vec2<f32>(0.200, 0.138), 0.018), -(q.z - 0.156));
  shell = max(shell, -cav);

  // Deep machined panel seam channels & front brow vent slits.
  let seam_z = max(abs(q.z - 0.052) - 0.0042, -sd_box(q, vec3<f32>(0.246, 0.186, 0.24)));
  shell = max(shell, -seam_z);
  let seam_y = max(abs(q.y + 0.072) - 0.0036, max(-(q.x - 0.246), abs(q.z + 0.02) - 0.16));
  shell = max(shell, -seam_y);
  let top_vent = max(abs(fract((q.x + 0.15) / 0.024) - 0.5) * 0.024 - 0.0045, max(-(q.y - 0.186), max(abs(q.x) - 0.15, abs(q.z + 0.04) - 0.09)));
  shell = max(shell, -top_vent);

  let top_cap = sd_rbox(q - vec3<f32>(0.0, 0.212, -0.025), vec3<f32>(0.222, 0.024, 0.172), 0.007);
  let top_rig = sd_rbox(q - vec3<f32>(0.02, 0.244, -0.04), vec3<f32>(0.180, 0.026, 0.128), 0.006);
  let top_bar = sd_rbox(q - vec3<f32>(0.0, 0.270, -0.05), vec3<f32>(0.120, 0.014, 0.096), 0.004);
  let cheek_l = sd_rbox(q - vec3<f32>(-0.252, -0.01, 0.06), vec3<f32>(0.020, 0.126, 0.092), 0.006);
  let chin_bar = sd_rbox(q - vec3<f32>(0.0, -0.198, 0.075), vec3<f32>(0.196, 0.022, 0.088), 0.006);

  var res = Hit(min(shell, min(top_cap, min(cheek_l, chin_bar))), MAT_CASING);
  res = hmin(res, Hit(top_rig, MAT_GUNMETAL));
  res = hmin(res, Hit(top_bar, MAT_FRAME));

  // Right flank armored side plate with deep 6-slat recessed cooling louvers.
  var side_plate = sd_rbox(q - vec3<f32>(0.268, 0.012, -0.025), vec3<f32>(0.022, 0.152, 0.156), 0.005);
  let lv_y = q.y + 0.075;
  if (lv_y > -0.072 && lv_y < 0.072 && q.z < -0.01 && q.z > -0.155 && q.x > 0.24) {
    let slot_y = abs(fract((lv_y + 0.072) / 0.022) - 0.5) * 0.022 - 0.0062;
    side_plate = max(side_plate, -max(slot_y, -(q.x - 0.264)));
  }
  res = hmin(res, Hit(side_plate, MAT_CASING));

  // Optical side turret pod + brass objective ring + jaw gimbal hinge.
  let ear_pod = sd_rbox(q - vec3<f32>(0.316, 0.052, -0.055), vec3<f32>(0.044, 0.068, 0.074), 0.006);
  let ear_clamp = sd_rbox(q - vec3<f32>(0.289, 0.052, -0.055), vec3<f32>(0.018, 0.084, 0.088), 0.005);
  let ear_lens = sd_cyl_x(q - vec3<f32>(0.356, 0.052, -0.032), 0.022, 0.031);
  let ear_ring = sd_cyl_x(q - vec3<f32>(0.366, 0.052, -0.032), 0.008, 0.036);
  let side_box2 = sd_rbox(q - vec3<f32>(0.296, -0.095, -0.085), vec3<f32>(0.036, 0.052, 0.088), 0.006);
  let jaw_hinge = sd_cyl_x(q - vec3<f32>(0.246, -0.168, 0.015), 0.034, 0.030);
  res = hmin(res, Hit(min(ear_pod, min(ear_clamp, side_box2)), MAT_GUNMETAL));
  res = hmin(res, Hit(ear_lens, MAT_FRAME));
  res = hmin(res, Hit(min(ear_ring, jaw_hinge), MAT_BRASS));

  // Dark chamfered inner bezel collar surrounding thick convex CRT glass.
  let bz_o = sd_box2(q.xy - vec2<f32>(0.0, 0.005), vec2<f32>(0.208, 0.148), 0.022);
  let bz_i = sd_box2(q.xy - vec2<f32>(0.0, 0.005), vec2<f32>(0.184, 0.125), 0.016);
  res = hmin(res, Hit(max(max(bz_o, -bz_i), abs(q.z - 0.188) - 0.030), MAT_FRAME));

  // Pronounced curved thick optical CRT glass dome.
  let suv = (q.xy - vec2<f32>(0.0, 0.005)) / vec2<f32>(0.187, 0.128);
  let r2 = clamp(dot(suv, suv), 0.0, 2.0);
  let bulge = 0.044 * (1.0 - r2 * 0.44);
  let glass = max(sd_box2(q.xy - vec2<f32>(0.0, 0.005), vec2<f32>(0.188, 0.129), 0.018), abs(q.z - (0.165 + bulge)) - 0.018);
  res = hmin(res, Hit(glass, MAT_CRT_GLASS));

  // Status LEDs, brass trim screw & rotary dial on lower chin bevel.
  res = hmin(res, Hit(length(q - vec3<f32>(0.160, -0.168, 0.214)) - 0.0085, MAT_LED_AMBER));
  res = hmin(res, Hit(length(q - vec3<f32>(0.132, -0.168, 0.214)) - 0.006, MAT_OXBLOOD));
  res = hmin(res, Hit(sd_cyl_z(q - vec3<f32>(0.092, -0.168, 0.213), 0.009, 0.011), MAT_BRASS));

  // Overhead gantry steel struts & clamped arch hoses rising cleanly off-frame.
  let s_l = sd_cap(q, vec3<f32>(-0.115, 0.25, -0.02), vec3<f32>(-0.02, 0.88, -0.09), 0.016);
  let s_r = sd_cap(q, vec3<f32>(0.155, 0.25, -0.04), vec3<f32>(0.11, 0.88, -0.09), 0.018);
  let s_m = sd_cap(q, vec3<f32>(0.02, 0.26, -0.09), vec3<f32>(0.05, 0.88, -0.13), 0.012);
  let c_t1 = sd_hose(q, vec3<f32>(-0.08, 0.26, -0.03), vec3<f32>(0.10, 0.26, -0.11), vec3<f32>(-0.02, 0.22, -0.02), 0.012, 0.0, 0.0);
  let c_t2 = sd_hose(q, vec3<f32>(-0.03, 0.26, -0.08), vec3<f32>(0.14, 0.56, -0.12), vec3<f32>(-0.06, 0.09, -0.02), 0.010, 0.0, 0.0);
  res = hmin(res, Hit(min(s_l, min(s_r, s_m)), MAT_GUNMETAL));
  res = hmin(res, Hit(min(c_t1, c_t2), MAT_DARK_CABLE));

  // Hex corner bolts.
  let b1 = length(q - vec3<f32>(0.228, 0.164, 0.214)) - 0.008;
  let b2 = length(q - vec3<f32>(-0.228, 0.164, 0.214)) - 0.008;
  let b3 = length(q - vec3<f32>(0.228, -0.164, 0.214)) - 0.008;
  let b4 = length(q - vec3<f32>(-0.228, -0.164, 0.214)) - 0.008;
  let b5 = length(q - vec3<f32>(0.289, 0.140, 0.104)) - 0.0075;
  let b6 = length(q - vec3<f32>(0.289, -0.114, 0.104)) - 0.0075;
  res = hmin(res, Hit(min(min(min(b1, b2), min(b3, b4)), min(b5, b6)), MAT_BRASS));

  return res;
}

fn map_mech_finger(p: vec3<f32>, base: vec3<f32>, dir: vec3<f32>, tap: f32, r: f32, l1: f32, l2: f32) -> Hit {
  let d1 = bm_safe_norm(dir + vec3<f32>(0.0, -0.05 - tap * 0.85, 0.0));
  let j1 = base + d1 * l1;
  let d2 = bm_safe_norm(dir + vec3<f32>(0.0, -0.78 - tap * 1.45, 0.14));
  let j2 = j1 + d2 * l2;
  let seg = min(sd_tcap(p, base, j1, r, r * 0.86), sd_tcap(p, j1, j2, r * 0.82, r * 0.62));
  let pin = min(length(p - base) - r * 1.24, length(p - j1) - r * 1.05);
  return hmin(Hit(seg, MAT_CASING), Hit(pin, MAT_BRASS));
}

// The hands leave the keys by turning up about the ends of the arms.
const L_ARM_END: vec3<f32> = vec3<f32>(-0.318, 0.092, -0.056);
const R_ARM_END: vec3<f32> = vec3<f32>(0.272, 0.092, -0.004);

fn raised(end: vec3<f32>, lift: f32, po: Pose) -> vec3<f32> {
  return end + vec3<f32>(0.0, lift * (0.105 + 0.004 * po.breath), 0.0);
}

// A point near a raised hand, moved to where the hand lies on the keys.
fn to_rest(q: vec3<f32>, end: vec3<f32>, lift: f32, turn: f32, po: Pose) -> vec3<f32> {
  if (lift == 0.0) { return q; }
  let c = cos(turn * lift);
  let s = sin(turn * lift);
  let d = q - raised(end, lift, po);
  return end + vec3<f32>(c * d.x + s * d.y, c * d.y - s * d.x, d.z);
}

// How deep the key that nobody presses is down, for the key in this column and row. The space bar is one key.
fn own_press(gx: f32, gz: f32, po: Pose) -> f32 {
  let same = gz == po.own_key.y && (gx == po.own_key.x || (gz > 1.5 && abs(gx) < 2.2));
  return select(0.0, po.own_key.z, same);
}

fn kb_key_press(gx: f32, gz: f32, po: Pose) -> f32 {
  let t = po.t;
  // Rhythmic typing wave concentrated under left/right finger positions.
  let p_l = smoothstep(0.68, 0.99, sin(t * 5.8 + gx * 1.7 + gz * 2.5)) * step(abs(gx + 3.5), 2.2) * step(abs(gz + 0.3), 1.6);
  let p_r = smoothstep(0.68, 0.99, sin(t * 5.2 + 1.8 - gx * 1.9 + gz * 2.3)) * step(abs(gx - 2.5), 2.2) * step(abs(gz - 0.3), 1.6);
  return max(p_l * po.types_l, p_r * po.types_r);
}

fn map_keyboard_and_hands(p: vec3<f32>, po: Pose) -> Hit {
  let q = world_to_kb(p, po);
  let room = select(0.0, 0.035, po.lift_l + po.lift_r > 0.0);
  let bb = sd_box(q - vec3<f32>(0.0, 0.03 + room, 0.0), vec3<f32>(0.62, 0.24 + room, 0.34));
  if (bb > min(0.24, nearest)) { return Hit(bb + 0.08, MAT_CASING); }

  // Grounded wedge industrial mechanical keyboard deck with beveled metal frame & rubber feet!
  let body = sd_rbox(q, vec3<f32>(0.312, 0.034, 0.138), 0.008);
  let well = sd_box(q - vec3<f32>(0.0, 0.034, 0.002), vec3<f32>(0.278, 0.022, 0.106));
  let chassis = max(body, -well);
  let base_pl = sd_rbox(q - vec3<f32>(0.0, -0.030, -0.004), vec3<f32>(0.302, 0.022, 0.128), 0.006);
  var res = Hit(chassis, MAT_CASING);
  res = hmin(res, Hit(base_pl, MAT_GUNMETAL));

  // Rear riser wedge grounded straight into desk surface y = po.desk_y!
  let foot_l = sd_box(p - vec3<f32>(-0.28, -0.495, 0.52), vec3<f32>(0.04, 0.032, 0.08));
  let foot_r = sd_box(p - vec3<f32>(0.12, -0.495, 0.62), vec3<f32>(0.04, 0.032, 0.08));
  res = hmin(res, Hit(min(foot_l, foot_r), MAT_FRAME));

  let plate = sd_box(q - vec3<f32>(0.0, 0.015, 0.002), vec3<f32>(0.276, 0.006, 0.104));
  res = hmin(res, Hit(plate, MAT_KB_PLATE));

  // Sculpted 13 x 5 keycap grid with crisp rhythmic animated key travel!
  let kq = q - vec3<f32>(0.0, 0.033, 0.002);
  if (abs(kq.x) < 0.276 && abs(kq.z) < 0.106 && kq.y > -0.02 && kq.y < 0.06) {
    let cell_w = 0.0415;
    let cell_d = 0.0405;
    let gx = clamp(round(kq.x / cell_w), -6.0, 6.0);
    let gz = clamp(round(kq.z / cell_d), -2.0, 2.0);
    let own = own_press(gx, gz, po);
    let press = max(0.0145 * kb_key_press(gx, gz, po), 0.021 * own);
    var kw = 0.0168;
    var cx = gx * cell_w;
    if (gz > 1.5 && abs(gx) < 2.2) {
      kw = 0.095;
      cx = 0.0;
    }
    let kp = kq - vec3<f32>(cx, 0.004 - press, gz * cell_d);
    let kp_taper = vec3<f32>(kp.x * (1.0 + max(kp.y, 0.0) * 8.5), kp.y, kp.z * (1.0 + max(kp.y, 0.0) * 8.5));
    var cap = sd_rbox(kp_taper, vec3<f32>(kw, 0.014, 0.0164), 0.0026);
    // Over a deep key the walls of its neighbours are nearer than its top.
    if (own > 0.0) { cap = min(cap, 0.004 + max(min(kw + 0.004 - abs(kp.x), 0.0203 - abs(kp.z)), 0.0)); }
    res = hmin(res, Hit(cap, MAT_KEYCAP));
  }

  // Left articulated mechanical hand floating cleanly ABOVE the keycaps (zero bezel clipping!).
  let ql = to_rest(q, L_ARM_END, po.lift_l, 0.50, po);
  let lt0 = 0.34 * smoothstep(0.45, 0.98, sin(po.t * 5.8 + 0.0)) * po.types_l - 0.30 * po.lift_l;
  let lt1 = 0.36 * smoothstep(0.45, 0.98, sin(po.t * 5.8 + 1.9)) * po.types_l - 0.30 * po.lift_l;
  let lt2 = 0.32 * smoothstep(0.45, 0.98, sin(po.t * 5.8 + 3.6)) * po.types_l - 0.30 * po.lift_l;
  let l_palm = sd_rbox(ql - vec3<f32>(-0.242, 0.088, -0.048), vec3<f32>(0.044, 0.012, 0.036), 0.005);
  let l_knuck = sd_cyl_z(ql - vec3<f32>(-0.198, 0.088, -0.046), 0.036, 0.011);
  let l_wrist = sd_cyl_x(ql - vec3<f32>(-0.298, 0.092, -0.056), 0.022, 0.024);
  res = hmin(res, Hit(l_palm, MAT_CASING));
  res = hmin(res, Hit(min(l_knuck, l_wrist), MAT_GUNMETAL));
  res = hmin(res, map_mech_finger(ql, vec3<f32>(-0.196, 0.086, -0.072), vec3<f32>(0.86, 0.04, 0.30), lt0, 0.0085, 0.040, 0.034));
  res = hmin(res, map_mech_finger(ql, vec3<f32>(-0.192, 0.088, -0.044), vec3<f32>(0.90, 0.04, 0.22), lt1, 0.0088, 0.044, 0.036));
  res = hmin(res, map_mech_finger(ql, vec3<f32>(-0.196, 0.086, -0.016), vec3<f32>(0.88, 0.02, 0.14), lt2, 0.0085, 0.040, 0.034));
  res = hmin(res, map_mech_finger(ql, vec3<f32>(-0.226, 0.082, 0.002), vec3<f32>(0.72, -0.02, 0.68), lt1 * 0.6, 0.009, 0.034, 0.028));

  // Right articulated mechanical hand positioned cleanly ABOVE right keys (zero bezel collision!).
  let qr = to_rest(q, R_ARM_END, po.lift_r, -0.50, po);
  let rt0 = 0.36 * smoothstep(0.45, 0.98, sin(po.t * 5.2 + 1.2)) * po.types_r - 0.30 * po.lift_r;
  let rt1 = 0.34 * smoothstep(0.45, 0.98, sin(po.t * 5.2 + 3.1)) * po.types_r - 0.30 * po.lift_r;
  let rt2 = 0.34 * smoothstep(0.45, 0.98, sin(po.t * 5.2 + 4.8)) * po.types_r - 0.30 * po.lift_r;
  let r_palm = sd_rbox(qr - vec3<f32>(0.196, 0.088, -0.012), vec3<f32>(0.044, 0.012, 0.036), 0.005);
  let r_knuck = sd_cyl_z(qr - vec3<f32>(0.152, 0.088, -0.014), 0.036, 0.011);
  let r_wrist = sd_cyl_x(qr - vec3<f32>(0.252, 0.092, -0.004), 0.022, 0.024);
  res = hmin(res, Hit(r_palm, MAT_CASING));
  res = hmin(res, Hit(min(r_knuck, r_wrist), MAT_GUNMETAL));
  res = hmin(res, map_mech_finger(qr, vec3<f32>(0.150, 0.086, -0.040), vec3<f32>(-0.86, 0.04, 0.28), rt0, 0.0085, 0.040, 0.034));
  res = hmin(res, map_mech_finger(qr, vec3<f32>(0.146, 0.088, -0.012), vec3<f32>(-0.90, 0.04, 0.18), rt1, 0.0088, 0.044, 0.036));
  res = hmin(res, map_mech_finger(qr, vec3<f32>(0.150, 0.086, 0.016), vec3<f32>(-0.88, 0.02, 0.10), rt2, 0.0085, 0.040, 0.034));
  res = hmin(res, map_mech_finger(qr, vec3<f32>(0.182, 0.082, 0.034), vec3<f32>(-0.72, -0.02, 0.68), rt1 * 0.6, 0.009, 0.034, 0.028));

  return res;
}

fn map_cables(p: vec3<f32>, po: Pose, body: Hit) -> Hit {
  var res = body;
  // Grounded desk cables only — stray hanging tube across blue screen removed!
  let c2 = sd_hose(p, vec3<f32>(-0.60, 0.58, -1.19), vec3<f32>(-0.62, 0.14, -0.68), vec3<f32>(-0.04, -0.10, 0.08), 0.012, 0.0, 0.0);
  let c3 = sd_hose(p, vec3<f32>(-0.36, -0.49, 0.50), vec3<f32>(-0.62, -0.50, 0.06), vec3<f32>(-0.05, 0.01, -0.08), 0.011, 0.0, 0.0);
  let c4 = sd_hose(p, vec3<f32>(0.18, -0.49, 0.56), vec3<f32>(0.54, -0.50, 0.18), vec3<f32>(0.06, 0.01, 0.05), 0.012, 0.0, 0.0);
  let c5 = sd_hose(p, head_pt_to_world(vec3<f32>(0.26, -0.14, -0.04), po), vec3<f32>(0.24, 0.02, -0.04), vec3<f32>(0.06, -0.06, 0.05), 0.011, 0.0, 0.0);
  res = hmin(res, Hit(min(c2, c3), MAT_OCHRE_CABLE));
  res = hmin(res, Hit(min(c4, c5), MAT_DARK_CABLE));
  res = hmin(res, Hit(sd_rbox(p - vec3<f32>(-0.60, 0.58, -1.19), vec3<f32>(0.032, 0.026, 0.032), 0.005), MAT_GUNMETAL));

  return res;
}

fn map_body_and_cables(p: vec3<f32>, po: Pose) -> Hit {
  var res = Hit(1e5, MAT_ARMOR);
  if (beyond(p, vec3<f32>(-0.62, -0.62, -0.40), vec3<f32>(0.62, 0.32, 0.86))) { return map_cables(p, po, res); }

  // Exact world-space wrist gimbal centers so mechanical arms connect seamlessly with zero gaps!
  let lw = kb_pt_to_world(raised(L_ARM_END, po.lift_l, po), po);
  let rw = kb_pt_to_world(raised(R_ARM_END, po.lift_r, po), po);
  let l_elbow = vec3<f32>(-0.48, -0.18, 0.14);
  let r_elbow = vec3<f32>(0.42, -0.16, 0.16);
  let l_sh = vec3<f32>(-0.26, 0.02, -0.06);
  let r_sh = vec3<f32>(0.28, 0.04, -0.06);

  if (!beyond(p, vec3<f32>(-0.46, -0.60, -0.36), vec3<f32>(0.48, 0.26, 0.13))) {
  // Armored chest housing + beveled sternum plate + angled matte-gunmetal rib flanks & shoulder bevels.
  let chest = sd_rbox(p - vec3<f32>(0.01, -0.26, -0.15), vec3<f32>(0.21, 0.29, 0.16), 0.022);
  let chest_p = sd_rbox(p - vec3<f32>(0.01, -0.34, 0.03), vec3<f32>(0.165, 0.13, 0.022), 0.008);
  let flank_l = sd_orbox(p, vec3<f32>(-0.24, -0.05, -0.07), vec3<f32>(-0.18, -0.48, -0.01), 0.062, 0.076, 0.010);
  let flank_r = sd_orbox(p, vec3<f32>(0.26, -0.04, -0.07), vec3<f32>(0.20, -0.48, -0.01), 0.062, 0.076, 0.010);
  let rib_l1 = sd_orbox(p, vec3<f32>(-0.25, -0.18, 0.00), vec3<f32>(-0.15, -0.22, 0.045), 0.022, 0.014, 0.004);
  let rib_l2 = sd_orbox(p, vec3<f32>(-0.23, -0.29, 0.00), vec3<f32>(-0.14, -0.33, 0.045), 0.022, 0.014, 0.004);
  let rib_r1 = sd_orbox(p, vec3<f32>(0.27, -0.18, 0.00), vec3<f32>(0.17, -0.22, 0.045), 0.022, 0.014, 0.004);
  let rib_r2 = sd_orbox(p, vec3<f32>(0.25, -0.29, 0.00), vec3<f32>(0.16, -0.33, 0.045), 0.022, 0.014, 0.004);
  let strap_l = sd_orbox(p, vec3<f32>(-0.17, 0.04, 0.01), vec3<f32>(-0.10, -0.45, 0.052), 0.022, 0.011, 0.004);
  let strap_r = sd_orbox(p, vec3<f32>(0.19, 0.05, 0.01), vec3<f32>(0.12, -0.45, 0.052), 0.022, 0.011, 0.004);
  let cowl_l = sd_orbox(p, vec3<f32>(-0.22, 0.07, -0.07), vec3<f32>(-0.08, -0.11, 0.08), 0.064, 0.042, 0.014);
  let cowl_r = sd_orbox(p, vec3<f32>(0.24, 0.09, -0.07), vec3<f32>(0.11, -0.10, 0.08), 0.068, 0.044, 0.014);
  let cowl_b = sd_rbox(p - vec3<f32>(0.01, 0.11, -0.19), vec3<f32>(0.20, 0.11, 0.07), 0.020);
  let sh_plate_l = sd_orbox(p, vec3<f32>(-0.12, 0.07, -0.08), vec3<f32>(-0.34, -0.02, -0.02), 0.098, 0.032, 0.009);
  let sh_plate_r = sd_orbox(p, vec3<f32>(0.14, 0.09, -0.08), vec3<f32>(0.36, 0.01, -0.02), 0.102, 0.034, 0.009);
  var armor = min(chest, min(min(cowl_l, cowl_r), cowl_b));

  // Deep recessed circular machined chest collar ring (NO flat floating square!).
  let ring_p = p - vec3<f32>(0.01, -0.14, 0.03);
  armor = max(armor, -sd_cyl_z(ring_p - vec3<f32>(0.0, 0.0, 0.02), 0.08, 0.094));
  res = hmin(res, Hit(armor, MAT_ARMOR));
  let gm_armor = min(min(min(chest_p, min(flank_l, flank_r)), min(min(rib_l1, rib_l2), min(rib_r1, rib_r2))), min(min(strap_l, strap_r), min(sh_plate_l, sh_plate_r)));
  res = hmin(res, Hit(gm_armor, MAT_GUNMETAL));
  let rb_y = -0.34;
  let r_bl = min(length(p - vec3<f32>(-0.14, rb_y + 0.09, 0.055)), length(p - vec3<f32>(-0.14, rb_y - 0.09, 0.055))) - 0.008;
  let r_br = min(length(p - vec3<f32>(0.16, rb_y + 0.09, 0.055)), length(p - vec3<f32>(0.16, rb_y - 0.09, 0.055))) - 0.008;
  res = hmin(res, Hit(min(r_bl, r_br), MAT_BRASS));

  // Subtle tight oxblood fabric gasket ring tucked cleanly inside the dark collar seam.
  let gasket = max(sd_cyl_z(p - vec3<f32>(0.01, 0.075, -0.02), 0.055, 0.105), -sd_cyl_z(p - vec3<f32>(0.01, 0.075, 0.01), 0.075, 0.078));
  res = hmin(res, Hit(gasket, MAT_OXBLOOD));

  // Machined circular chest conduit flange + deep interior dark cavity + 6 brass bolts.
  let flg_out = sd_cyl_z(ring_p, 0.024, 0.112);
  let flg_in = sd_cyl_z(ring_p - vec3<f32>(0.0, 0.0, 0.012), 0.038, 0.076);
  res = hmin(res, Hit(max(flg_out, -flg_in), MAT_GUNMETAL));
  res = hmin(res, Hit(sd_cyl_z(ring_p - vec3<f32>(0.0, 0.0, -0.012), 0.020, 0.074), MAT_FRAME));
  for (var bi = 0; bi < 6; bi = bi + 1) {
    let ang = f32(bi) * 1.0471975;
    let bp = ring_p - vec3<f32>(cos(ang) * 0.094, sin(ang) * 0.094, 0.026);
    res = hmin(res, Hit(length(bp) - 0.008, MAT_BRASS));
  }

  nearest = min(nearest, res.d);
  }

  // Jointed HARD-SURFACE MATTE-GUNMETAL MECHANICAL SERVO ARMS (dual struts + hydraulic pistons + brass hinge drums!).
  // Left arm: shoulder drum -> dual upper struts -> elbow drum -> tapered forearm chassis -> piston -> wrist gimbal.
  let pad = vec3<f32>(0.075);
  if (!beyond(p, min(min(l_sh, l_elbow), lw) - pad, max(max(l_sh, l_elbow), lw) + pad)) {
    let drums = min(sd_cyl_z(p - l_sh, 0.048, 0.058), sd_cyl_z(p - l_elbow, 0.046, 0.048));
    let strut = sd_orbox(p, l_sh + vec3<f32>(0.0, 0.025, 0.02), l_elbow + vec3<f32>(0.0, 0.02, 0.015), 0.024, 0.024, 0.005);
    let rod = sd_cap(p, l_sh + vec3<f32>(0.01, -0.025, -0.02), l_elbow + vec3<f32>(0.01, -0.02, -0.015), 0.018);
    let fore = sd_orbox(p, l_elbow, lw, 0.032, 0.026, 0.006);
    let piston = sd_cap(p, l_elbow + vec3<f32>(0.015, 0.042, 0.015), lw + vec3<f32>(0.01, 0.030, 0.01), 0.010);
    let shield = sd_orbox(p, mix(l_elbow, lw, 0.16), mix(l_elbow, lw, 0.72), 0.038, 0.014, 0.004);
    res = hmin(res, Hit(min(drums, min(strut, fore)), MAT_GUNMETAL));
    res = hmin(res, Hit(min(rod, piston), MAT_BRASS));
    res = hmin(res, Hit(shield, MAT_CASING));
    nearest = min(nearest, res.d);
  }
  if (!beyond(p, min(min(r_sh, r_elbow), rw) - pad, max(max(r_sh, r_elbow), rw) + pad)) {
    let drums = min(sd_cyl_z(p - r_sh, 0.048, 0.060), sd_cyl_z(p - r_elbow, 0.046, 0.050));
    let strut = sd_orbox(p, r_sh + vec3<f32>(0.0, 0.025, 0.02), r_elbow + vec3<f32>(0.0, 0.02, 0.015), 0.026, 0.024, 0.005);
    let rod = sd_cap(p, r_sh + vec3<f32>(-0.01, -0.025, -0.02), r_elbow + vec3<f32>(-0.01, -0.02, -0.015), 0.018);
    let fore = sd_orbox(p, r_elbow, rw, 0.032, 0.026, 0.006);
    let piston = sd_cap(p, r_elbow + vec3<f32>(-0.015, 0.042, 0.015), rw + vec3<f32>(-0.01, 0.030, 0.01), 0.010);
    let shield = sd_orbox(p, mix(r_elbow, rw, 0.16), mix(r_elbow, rw, 0.72), 0.038, 0.014, 0.004);
    res = hmin(res, Hit(min(drums, min(strut, fore)), MAT_GUNMETAL));
    res = hmin(res, Hit(min(rod, piston), MAT_BRASS));
    res = hmin(res, Hit(shield, MAT_CASING));
    nearest = min(nearest, res.d);
  }

  // Mechanical neck servo spine & twin piston rods under chin.
  let spine = sd_cap(p, vec3<f32>(0.01, 0.25, -0.01), vec3<f32>(0.01, -0.02, -0.01), 0.044);
  let p_l = sd_cap(p, head_pt_to_world(vec3<f32>(-0.10, -0.18, 0.01), po), vec3<f32>(-0.09, 0.02, -0.01), 0.013);
  let p_r = sd_cap(p, head_pt_to_world(vec3<f32>(0.10, -0.18, 0.01), po), vec3<f32>(0.10, 0.02, -0.01), 0.013);
  res = hmin(res, Hit(min(spine, min(p_l, p_r)), MAT_GUNMETAL));

  // Dark braided rubber + tarnished copper/ochre umbilical conduits (NO bright white vacuum hoses!).
  let sx = 0.015 * po.sway;
  let sz = 0.010 * po.breath;
  let ht1 = head_pt_to_world(vec3<f32>(-0.09, -0.20, 0.06), po);
  let ht2 = head_pt_to_world(vec3<f32>(0.00, -0.20, 0.08), po);
  let ht3 = head_pt_to_world(vec3<f32>(0.09, -0.19, 0.05), po);
  let h1 = sd_hose(p, ht1, vec3<f32>(-0.03, -0.14, 0.03), vec3<f32>(-0.05 + sx, -0.08, 0.13 + sz), 0.015, 130.0, 0.0026);
  let h2 = sd_hose(p, ht2, vec3<f32>(0.01, -0.14, 0.035), vec3<f32>(0.01 + sx, -0.07, 0.16 + sz), 0.018, 118.0, 0.0030);
  let h3 = sd_hose(p, ht3, vec3<f32>(0.05, -0.14, 0.03), vec3<f32>(0.05 + sx, -0.09, 0.12 + sz), 0.014, 136.0, 0.0023);
  res = hmin(res, Hit(h2, MAT_COPPER_HOSE));
  res = hmin(res, Hit(min(h1, h3), MAT_DARK_HOSE));

  return map_cables(p, po, res);
}

fn map_env(p: vec3<f32>, po: Pose) -> Hit {
  var res = Hit(p.z + 1.35, MAT_WALL);

  // Solid foreground brushed-slate industrial desk grounding the keyboard & cables!
  let desk_main = sd_rbox(p - vec3<f32>(0.0, po.desk_y - 0.12, 0.20), vec3<f32>(1.15, 0.12, 0.96), 0.012);
  res = hmin(res, Hit(desk_main, MAT_DESK));

  // Recessed backlit furnace-amber observation bank broken by 3 gunmetal mullions!
  let pf = sd_rbox(p - vec3<f32>(-0.06, 0.90, -1.27), vec3<f32>(0.72, 0.36, 0.085), 0.014);
  let pc = sd_box(p - vec3<f32>(-0.06, 0.90, -1.18), vec3<f32>(0.66, 0.30, 0.08));
  res = hmin(res, Hit(max(pf, -pc), MAT_FRAME));
  res = hmin(res, Hit(sd_box(p - vec3<f32>(-0.06, 0.90, -1.26), vec3<f32>(0.655, 0.295, 0.015)), MAT_BIG_PANEL));
  let m1 = sd_box(p - vec3<f32>(-0.32, 0.90, -1.22), vec3<f32>(0.020, 0.30, 0.035));
  let m2 = sd_box(p - vec3<f32>(0.20, 0.90, -1.22), vec3<f32>(0.020, 0.30, 0.035));
  let mh = sd_box(p - vec3<f32>(-0.06, 0.88, -1.22), vec3<f32>(0.66, 0.016, 0.035));
  res = hmin(res, Hit(min(min(m1, m2), mh), MAT_FRAME));

  // Secondary lower-left desk CRT diagnostic monitor.
  let sm_p = p - vec3<f32>(-0.37, -0.02, -0.68);
  let sm_box = sd_rbox(sm_p, vec3<f32>(0.21, 0.16, 0.10), 0.010);
  let sm_cut = sd_box(sm_p - vec3<f32>(0.0, 0.0, 0.086), vec3<f32>(0.176, 0.126, 0.04));
  res = hmin(res, Hit(max(sm_box, -sm_cut), MAT_GUNMETAL));
  res = hmin(res, Hit(sd_box(sm_p - vec3<f32>(0.0, 0.0, 0.072), vec3<f32>(0.173, 0.123, 0.010)), MAT_SUB_SCREEN));

  // Industrial rack & vertical conduit pipes running continuously behind the desk (zero blunt ends!).
  let pipe_r1 = sd_cap(p, vec3<f32>(0.58, 1.45, -1.30), vec3<f32>(0.58, -1.60, -1.30), 0.020);
  let pipe_r2 = sd_cap(p, vec3<f32>(0.66, 1.45, -1.30), vec3<f32>(0.66, -1.60, -1.30), 0.012);
  let rack = sd_rbox(p - vec3<f32>(-0.74, -0.02, -0.64), vec3<f32>(0.18, 0.34, 0.22), 0.010);
  res = hmin(res, Hit(min(min(pipe_r1, pipe_r2), rack), MAT_GUNMETAL));

  return res;
}

fn map_within(p: vec3<f32>, po: Pose, limit: f32) -> Hit {
  // The room is cheapest, so it sets the first bound.
  let room = map_env(p, po);
  nearest = min(limit, room.d);
  let head = map_head(p, po);
  nearest = min(nearest, head.d);
  let keys = map_keyboard_and_hands(p, po);
  nearest = min(nearest, keys.d);
  return hmin(hmin(hmin(head, keys), map_body_and_cables(p, po)), room);
}

fn calc_normal(p: vec3<f32>, po: Pose) -> vec3<f32> {
  let e = vec2<f32>(0.0011, -0.0011);
  return bm_safe_norm(
    e.xyy * map_within(p + e.xyy, po, 0.012).d +
    e.yyx * map_within(p + e.yyx, po, 0.012).d +
    e.yxy * map_within(p + e.yxy, po, 0.012).d +
    e.xxx * map_within(p + e.xxx, po, 0.012).d
  );
}

fn calc_ao(p: vec3<f32>, n: vec3<f32>, po: Pose) -> f32 {
  var occ = 0.0;
  var sca = 1.0;
  for (var i = 1; i <= 4; i = i + 1) {
    let h = 0.020 + 0.044 * f32(i);
    let d = map_within(p + h * n, po, h * 1.1 + 0.01).d;
    occ = occ + (h - d) * sca;
    sca = sca * 0.62;
  }
  return clamp(1.0 - 2.5 * occ, 0.08, 1.0);
}

fn calc_shadow(ro: vec3<f32>, rd: vec3<f32>, tmax: f32, po: Pose) -> f32 {
  var res = 1.0;
  var t = 0.028;
  var limit = 0.06;
  for (var i = 0; i < 16; i = i + 1) {
    let h = map_within(ro + rd * t, po, limit).d;
    res = min(res, 9.0 * h / t);
    let hop = clamp(h, 0.022, 0.16);
    t = t + hop;
    limit = (max(h, 0.0) + hop) * 1.1 + 0.09;
    if (res < 0.04 || t > tmax) { break; }
  }
  return clamp(res, 0.08, 1.0);
}

struct MdSample {
  h: f32,
  ao: f32,
  curv: f32,
  rough: f32,
  n_pert: vec3<f32>,
  grain: f32,
};

fn sample_md(p: vec3<f32>, n: vec3<f32>, scale: f32, bump: f32) -> MdSample {
  let w0 = abs(n);
  let w = w0 / max(w0.x + w0.y + w0.z, 1e-4);
  let m0 = textureSampleLevel(md_map0, md_samp, p.zy * scale, 0.0) * w.x
         + textureSampleLevel(md_map0, md_samp, p.xz * scale, 0.0) * w.y
         + textureSampleLevel(md_map0, md_samp, p.xy * scale, 0.0) * w.z;
  let m1 = textureSampleLevel(md_map1, md_samp, p.zy * scale, 0.0) * w.x
         + textureSampleLevel(md_map1, md_samp, p.xz * scale, 0.0) * w.y
         + textureSampleLevel(md_map1, md_samp, p.xy * scale, 0.0) * w.z;
  let tn = vec2<f32>(m1.r * 2.0 - 1.0, m1.g * 2.0 - 1.0) * bump;
  let up_ref = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(n.y) > 0.85);
  let tng = bm_safe_norm(cross(up_ref, n));
  let btg = cross(n, tng);
  return MdSample(m0.r, m0.g, m0.b, m0.a, bm_safe_norm(n + tng * tn.x + btg * tn.y), m1.a);
}

// 15-bit 3x5 bitmap font glyphs for crisp HORIZONTAL amber terminal lines!
fn glyph_3x5(gid: u32, cf: vec2<f32>) -> f32 {
  let px = u32(clamp(floor(cf.x * 4.0), 0.0, 3.0));
  let py = u32(clamp(floor(cf.y * 5.0), 0.0, 4.0));
  if (px >= 3u) { return 0.0; }
  var mask: u32 = 0x7b6fu; // '0'
  let k = gid % 16u;
  if (k == 1u) { mask = 0x2492u; }      // 'I' / '1'
  else if (k == 2u) { mask = 0x73e7u; } // '2'
  else if (k == 3u) { mask = 0x79e7u; } // '3'
  else if (k == 4u) { mask = 0x49edu; } // '4'
  else if (k == 5u) { mask = 0x79cfu; } // '5'
  else if (k == 6u) { mask = 0x7bcfu; } // '6'
  else if (k == 7u) { mask = 0x4927u; } // '7'
  else if (k == 8u) { mask = 0x7befu; } // '8'
  else if (k == 9u) { mask = 0x79efu; } // '9'
  else if (k == 10u) { mask = 0x5beau; }// 'A'
  else if (k == 11u) { mask = 0x724fu; }// 'C'
  else if (k == 12u) { mask = 0x73cfu; }// 'E'
  else if (k == 13u) { mask = 0x13cfu; }// 'F'
  else if (k == 14u) { mask = 0x5bedu; }// 'H'
  else if (k == 15u) { mask = 0x01c0u; }// '-'
  let bit_idx = (4u - py) * 3u + px;
  return select(0.0, 1.0, ((mask >> bit_idx) & 1u) == 1u);
}

// Rows the log has moved up. It stops with the hands and moves once more when a line ends by itself.
const LOG_ROWS: f32 = 22.0;

fn log_moved(t: f32) -> f32 {
  let run = min(t, 11.563) * 0.16 * 11.0;
  let left = clamp((12.3 - t) / 0.737, 0.0, 1.0);
  return run + 0.6486 * (1.0 - left * left) + smoothstep(LINE_END, LINE_END + 0.16, t);
}

// How far the command row is written: by the robot at first, later one sign for every key.
fn typed(t: f32) -> f32 {
  if (t < OWN_KEYS[0].z) { return 6.0 + floor(min(t * 2.5, 9.0)); }
  var n = select(15.0, 2.0, t >= LINE_END);
  for (var i = 0; i < 11; i = i + 1) {
    let at = OWN_KEYS[i].z;
    if (at != LINE_END && t >= at && (at > LINE_END) == (t >= LINE_END)) { n += 1.0; }
  }
  return n;
}

// One sign of the command row. The second key is the space bar.
fn command_sign(col: f32, cf: vec2<f32>) -> f32 {
  if (col == 16.0) { return 0.0; }
  return glyph_3x5(u32(floor(bm_hash21(vec2<f32>(col * 2.1, 41.3)) * 16.0)), cf);
}

fn sample_amber_terminal(uv: vec2<f32>, t: f32) -> vec3<f32> {
  // uv in [0, 1]^2, x = left->right, y = bottom->top (horizontal lines scroll UP!).
  let base_phosphor = vec3<f32>(0.014, 0.008, 0.004);
  var glyph = 0.0;

  // Scrolling log strictly above active command prompt line (y in 0.37..0.94).
  if (uv.y > 0.37 && uv.y < 0.94 && uv.x > 0.05 && uv.x < 0.94) {
    let rows = 11.0;
    let cols = 26.0;
    let ry = (uv.y - 0.37) / 0.57 * rows - log_moved(t);
    let row_n = floor(ry);
    let row_i = select(row_n, row_n - LOG_ROWS, row_n >= 0.0);
    let row_f = fract(ry);
    let cx = (uv.x - 0.05) / 0.89 * cols;
    let col_i = floor(cx);
    let col_f = fract(cx);
    // The line that was written without hands goes up into the log.
    let own_line = row_i == -LOG_ROWS;
    let row_on = max(step(0.14, bm_hash21(vec2<f32>(row_i, 7.1))), f32(own_line));
    let line_len = 8.0 + floor(16.0 * bm_hash21(vec2<f32>(row_i, 19.3)));
    let word_gap = step(0.18, bm_hash21(vec2<f32>(floor(col_i * 0.25), row_i + 3.1)));
    if (row_f > 0.22 && row_f < 0.84 && col_f > 0.08 && col_f < 0.92) {
      let cf = vec2<f32>((col_f - 0.08) / 0.84, (row_f - 0.22) / 0.62);
      if (col_i == 0.0) {
        let chev = step(abs(cf.y - 0.50), 0.22) * step(abs(cf.x - 0.38 - abs(cf.y - 0.5) * 0.8), 0.16);
        glyph = chev * row_on;
      } else if (own_line) {
        if (col_i >= 2.0 && col_i < 21.0) { glyph = command_sign(col_i, cf); }
      } else if (col_i >= 2.0 && col_i < line_len) {
        let gid = u32(floor(bm_hash21(vec2<f32>(col_i * 1.7, row_i * 2.3)) * 16.0));
        glyph = glyph_3x5(gid, cf) * row_on * word_gap;
      }
    }
  }

  // Dedicated bottom live command row with steady end-of-line blinking block cursor (never over glyphs!).
  var cursor = 0.0;
  let cmd_len = typed(t);
  if (uv.y > 0.305 && uv.y < 0.362 && uv.x > 0.05 && uv.x < 0.94) {
    let rf = (uv.y - 0.305) / 0.057;
    let cx = (uv.x - 0.05) / 0.89 * 26.0;
    let ci = floor(cx);
    let col_f = fract(cx);
    if (rf > 0.16 && rf < 0.84 && col_f > 0.08 && col_f < 0.92) {
      let cf = vec2<f32>((col_f - 0.08) / 0.84, (rf - 0.16) / 0.68);
      if (ci == 0.0) {
        glyph = step(abs(cf.y - 0.50), 0.22) * step(abs(cf.x - 0.38 - abs(cf.y - 0.5) * 0.8), 0.16);
      } else if (ci >= 2.0 && ci < cmd_len) {
        glyph = command_sign(ci, cf);
      } else if (ci == cmd_len) {
        // ON at 0.2s (0.26), OFF at 1.5s (0.92), ON at 2.8s (0.58) -> unmistakable blink!
        cursor = step(fract(turned(t, 1.28 * TURN) / TURN), 0.65);
      }
    }
  }

  // Crisp horizontal divider separating terminal log from live oscilloscope.
  let divider = exp(-abs(uv.y - 0.285) * 140.0) * smoothstep(0.04, 0.10, uv.x) * smoothstep(0.96, 0.90, uv.x) * 0.45;

  // Live horizontal amber oscilloscope waveform in lower band (y around 0.17).
  let wave_y = 0.175 + 0.056 * sin(uv.x * 22.0 - t * 6.8) * sin(uv.x * 5.8 + t * 2.2)
             + 0.018 * sin(uv.x * 44.0 + turned(t, 10.5));
  let wave = exp(-abs(uv.y - wave_y) * 115.0) * smoothstep(0.04, 0.10, uv.x) * smoothstep(0.96, 0.90, uv.x);

  let sweep_pos = fract(1.0 - turned(t, 0.46 * TURN) / TURN);
  let sweep = exp(-abs(uv.y - sweep_pos) * 16.0) * 0.34 + exp(-abs(uv.y - sweep_pos) * 4.5) * 0.10;
  let scan = 0.66 + 0.34 * bm_aa_box_periodic(uv.y * 62.0, 0.34, 0.56);
  let graticule = (step(0.972, fract(uv.x * 8.0)) + step(0.972, fract(uv.y * 6.0))) * 0.035;

  let amber_main = vec3<f32>(1.28, 0.70, 0.15);
  let amber_hot = vec3<f32>(1.78, 1.04, 0.36);
  let vig = 1.0 - 0.56 * smoothstep(0.32, 0.94, length((uv - 0.5) * vec2<f32>(1.52, 1.72)));

  var em = base_phosphor;
  em = em + amber_main * (glyph * 1.42 + wave * 1.65 + divider + graticule);
  em = em + amber_hot * cursor * 1.25;
  em = em + vec3<f32>(0.92, 0.48, 0.10) * sweep;
  return em * scan * vig;
}

fn eval_crt_glass(q_head: vec3<f32>, rd: vec3<f32>, po: Pose) -> vec4<f32> {
  let suv = clamp((q_head.xy - vec2<f32>(0.0, 0.005)) / vec2<f32>(0.376, 0.258) + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));

  // Keep full rectangular tube inside env_u.dome_optics.z (zero circular seam!).
  let scale_d = env_u.dome_optics.z * 0.66;
  let d_uv = (suv - vec2<f32>(0.5)) * scale_d + vec2<f32>(0.5);
  let dome = bm_optical_dome_refract(d_uv, env_u.dome_optics.z, env_u.dome_optics.w, env_u.dome_optics.x, env_u.dome_optics.y);
  let inv_s = 1.0 / max(scale_d, 0.1);
  let uv_r = clamp((dome.refract_r_uv - vec2<f32>(0.5)) * inv_s + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let uv_g = clamp((dome.refract_g_uv - vec2<f32>(0.5)) * inv_s + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let uv_b = clamp((dome.refract_b_uv - vec2<f32>(0.5)) * inv_s + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));

  let phosphor = vec3<f32>(
    sample_amber_terminal(uv_r, po.t).r,
    sample_amber_terminal(uv_g, po.t).g,
    sample_amber_terminal(uv_b, po.t).b,
  );

  // Rich thick Beer-Lambert smoked espresso-amber edge glass absorption!
  let edge_r = length((suv - vec2<f32>(0.5)) * vec2<f32>(1.78, 1.56));
  let glass_depth = 0.22 + dome.optical_depth * 0.68 + edge_r * edge_r * 1.05;
  let transmittance = bm_beer_lambert_absorb(glass_depth, env_u.extinction_preset.xyz, env_u.base_albedo_pad.xyz);
  let inner_col = phosphor * (0.34 + 0.72 * transmittance) * po.flicker;

  // Crisp curved glass specular rim restricted to upper-left/top bevel (zero hazy glare over text!).
  let n_curv = bm_safe_norm(vec3<f32>(dome.normal.xy * 1.85, dome.normal.z));
  let n_world = head_dir_to_world(n_curv, po);
  let refl_d = reflect(rd, n_world);
  let env_r = bm_eval_studio_env(refl_d, 0.06, env_u);
  let ndv = clamp(dot(n_world, -rd), 0.0, 1.0);
  let edge_r2 = smoothstep(0.22, 0.49, max(abs(suv.x - 0.5), abs(suv.y - 0.5)));
  let fres = clamp(dome.fresnel * 0.65 + bm_pow_safe(1.0 - ndv, 3.6) * 0.35, 0.03, 0.85);
  let arc_d = length((suv - vec2<f32>(0.22, 0.90)) * vec2<f32>(1.15, 3.8));
  let strip_glint = exp(-arc_d * arc_d * 10.0) * smoothstep(0.72, 0.96, suv.y) * smoothstep(0.78, 0.16, suv.x) * 0.26;

  let rim_edge = smoothstep(0.32, 0.50, max(abs(suv.x - 0.5), abs(suv.y - 0.5)));
  let col = inner_col * (1.0 - rim_edge * 0.64) + env_r * (fres * (0.10 + 0.34 * edge_r2)) + vec3<f32>(1.0, 0.90, 0.72) * strip_glint;

  let lum = dot(inner_col, vec3<f32>(0.299, 0.587, 0.114));
  let bloom_a = clamp(smoothstep(0.42, 1.25, lum) * 0.88 + strip_glint * 0.25, 0.0, 0.95);
  return vec4<f32>(col, bloom_a);
}

fn shade_sub_screen(p: vec3<f32>, t: f32) -> vec3<f32> {
  let sp = p - vec3<f32>(-0.37, -0.02, -0.68);
  let uv = clamp((sp.xy / vec2<f32>(0.346, 0.246)) + vec2<f32>(0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let scan = 0.68 + 0.32 * bm_aa_box_periodic(uv.y * 54.0, 0.34, 0.56);
  let ry = (uv.y + t * 0.08) * 14.0 - 0.1858 * smoothstep(23.0, 31.0, t);
  var ri = floor(ry);
  if (ri >= 35.0) { ri -= 35.0; }

  let rf = fract(ry);
  let ci = floor(uv.x * 20.0);
  let line = step(0.24, rf) * step(rf, 0.78) * step(ci, 5.0 + floor(11.0 * bm_hash21(vec2<f32>(ri, 4.1)))) * step(0.22, bm_hash21(vec2<f32>(ci, ri)));
  let hx = abs(uv.x - 0.52);
  let hy = abs(uv.y - 0.54);
  let h_glyph = clamp(step(abs(hx - 0.075), 0.024) * step(hy, 0.18) + step(hx, 0.075) * step(hy, 0.028), 0.0, 1.0);
  let base = vec3<f32>(0.055, 0.125, 0.130) + vec3<f32>(0.12, 0.22, 0.21) * line * 0.55;
  let vig = 1.0 - 0.52 * smoothstep(0.28, 0.85, length(uv - 0.5));
  return (base + vec3<f32>(0.95, 0.16, 0.05) * h_glyph * (0.82 + 0.18 * sin(t * 2.8))) * scan * vig;
}

struct Eye { ro: vec3<f32>, fwd: vec3<f32>, right: vec3<f32>, up: vec3<f32> };

fn eye_at(po: Pose) -> Eye {
  let ro = vec3<f32>(-0.16 + 0.026 * po.sway, 0.14 + 0.012 * po.breath, 2.42);
  let ta = vec3<f32>(0.0, 0.02, -0.04);
  let fwd = bm_safe_norm(ta - ro);
  let right = bm_safe_norm(cross(fwd, vec3<f32>(0.0, 1.0, 0.0)));
  let up = cross(right, fwd);
  return Eye(ro, fwd, right, up);
}

fn ray_at(eye: Eye, uv: vec2<f32>) -> vec3<f32> {
  let aspect = max(u.u0.y, 1.0) / max(u.u0.z, 1.0);
  let sp = vec2<f32>((uv.x - 0.5) * aspect, 0.5 - uv.y);
  return bm_safe_norm(eye.fwd * 1.48 + eye.right * sp.x + eye.up * sp.y);
}

struct Found { t: f32, hit: Hit, yes: bool };

fn march(ro: vec3<f32>, rd: vec3<f32>, from_t: f32, first: f32, po: Pose) -> Found {
  var f = Found(from_t, Hit(1e5, 0.0), false);
  var limit = first;
  for (var i = 0; i < 88; i = i + 1) {
    f.hit = map_within(ro + rd * f.t, po, limit);
    if (f.hit.d < 0.0013) { f.yes = true; break; }
    f.t = f.t + f.hit.d * 0.96;
    limit = f.hit.d * 2.2 + 0.09;
    if (f.t > 6.5) { break; }
  }
  return f;
}

fn screen_shadow(p: vec3<f32>, n: vec3<f32>, po: Pose) -> f32 {
  let to = head_pt_to_world(vec3<f32>(0.0, 0.0, 0.23), po) - p;
  let d = length(to);
  return calc_shadow(p + n * 0.01, to / max(d, 1e-4), min(d, 1.6), po);
}

fn key_shadow(p: vec3<f32>, n: vec3<f32>, po: Pose) -> f32 {
  return calc_shadow(p + n * 0.008, bm_safe_norm(env_u.key_dir_radius.xyz), 2.2, po);
}

const DUST_MOVED: vec3<f32> = vec3<f32>(11.0, -8.0, 6.0);

fn on_desk(mat: f32) -> bool { return mat == MAT_DESK || mat == MAT_KEYCAP; }

// A third of the size: how far the surface is, and the light that changes slowly across it.
@fragment
fn fs_soft(in: VsOut) -> @location(0) vec4<f32> {
  let po = make_pose(u.u0.x * max(u.u1.x, 0.0));
  set_turns(po);
  let eye = eye_at(po);
  let rd = ray_at(eye, in.uv);
  let f = march(eye.ro, rd, 0.2, 1e5, po);
  if (!f.yes) { return vec4<f32>(100.0, 1.0, 1.0, 1.0); }
  let p = eye.ro + rd * f.t;
  let n = calc_normal(p, po);
  var key = 0.08;
  if (dot(n, env_u.key_dir_radius.xyz) > -0.25 * length(env_u.key_dir_radius.xyz)) { key = key_shadow(p, n, po); }
  var scr = 1.0;
  if (on_desk(f.hit.m)) { scr = screen_shadow(p, n, po); }
  return vec4<f32>(f.t, calc_ao(p, n, po), key, scr);
}

// The nearest of the small pass's distances round a pixel: a safe place to start from.
fn start_at(uv: vec2<f32>) -> f32 {
  let size = vec2<i32>(textureDimensions(soft));
  let c = vec2<i32>(floor(uv * vec2<f32>(size)));
  var t = 100.0;
  for (var y = -1; y <= 1; y = y + 1) {
    for (var x = -1; x <= 1; x = x + 1) {
      t = min(t, textureLoad(soft, clamp(c + vec2<i32>(x, y), vec2<i32>(0), size - 1), 0).x);
    }
  }
  return clamp(t - 0.05, 0.2, 6.4);
}

// Occlusion and shadows from the four samples of the small pass that lie on the same surface; w is how
// much of them did. Where none did, the caller works them out.
fn soft_at(uv: vec2<f32>, p: vec3<f32>, n: vec3<f32>, eye: Eye) -> vec4<f32> {
  let size = vec2<f32>(textureDimensions(soft));
  let at = uv * size - 0.5;
  let base = floor(at);
  let f = at - base;
  var sum = vec3<f32>(0.0);
  var all = 0.0;
  for (var k = 0; k < 4; k = k + 1) {
    let o = vec2<f32>(f32(k & 1), f32(k >> 1u));
    let c = clamp(base + o, vec2<f32>(0.0), size - 1.0);
    let s = textureLoad(soft, vec2<i32>(c), 0);
    let q = eye.ro + ray_at(eye, (c + 0.5) / size) * s.x;
    let b = mix(1.0 - f, f, o);
    let w = b.x * b.y * smoothstep(0.012, 0.005, abs(dot(n, q - p)));
    sum += s.yzw * w;
    all += w;
  }
  return vec4<f32>(sum / max(all, 1e-4), all);
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let res = max(u.u0.yz, vec2<f32>(1.0));
  let po = make_pose(u.u0.x * max(u.u1.x, 0.0));
  set_turns(po);
  let intensity = clamp(u.u1.y, 0.2, 2.5);

  let eye = eye_at(po);
  let ro = eye.ro;
  let rd = ray_at(eye, in.uv);
  let from_t = start_at(in.uv);
  let f = march(ro, rd, from_t, 1e5, po);
  let t_hit = f.t;
  let hit = f.hit;
  let found = f.yes;

  var col = vec3<f32>(0.004, 0.003, 0.003);
  var bloom_a = 0.0;

  if (found) {
    let p = ro + rd * t_hit;
    let n_geo = calc_normal(p, po);
    let mat = hit.m;
    var light = soft_at(in.uv, p, n_geo, eye);
    let shared_light = light.w > 0.12;
    if (!shared_light) { light.x = calc_ao(p, n_geo, po); }
    let ao = light.x;

    if (mat == MAT_CRT_GLASS) {
      let crt = eval_crt_glass(world_to_head(p, po), rd, po);
      col = crt.rgb;
      bloom_a = crt.a;
    } else if (mat == MAT_BIG_PANEL) {
      // Moody recessed furnace-amber louver bank with vertical gradient falloff (NO flat neon box!).
      let pp = (p.xy - vec2<f32>(-0.06, 0.90)) / vec2<f32>(0.655, 0.295);
      let v_fall = smoothstep(-0.98, 0.45, pp.y);
      let h_fall = 1.0 - 0.58 * smoothstep(0.30, 1.02, abs(pp.x));
      let blinds = 0.42 + 0.58 * bm_aa_box_periodic(p.y * 28.0, 0.28, 0.58);
      let drift = 0.94 + 0.06 * sin(po.t * 1.4 + pp.x * 2.2);
      col = mix(vec3<f32>(0.16, 0.032, 0.006), vec3<f32>(0.88, 0.20, 0.022), v_fall * h_fall) * blinds * drift;
      bloom_a = 0.08 * v_fall * h_fall;
    } else if (mat == MAT_SUB_SCREEN) {
      col = shade_sub_screen(p, po.t);
      bloom_a = 0.14;
    } else if (mat == MAT_LED_AMBER) {
      let pulse = 0.65 + 0.35 * sin(turned(po.t, 6.5));
      col = vec3<f32>(2.1, 0.92, 0.16) * pulse;
      bloom_a = 0.88;
    } else {
      var md_scale = 8.0;
      var md_bump = 0.18;
      var albedo = vec3<f32>(0.16, 0.15, 0.13);
      var rough = 0.55;
      var metal = 0.15;

      if (mat == MAT_CASING) {
        // Weathered matte olive-beige / aged industrial enamel with dark crevice grime & chipped edges.
        let scuff = bm_fbm4(p.xy * 19.0 + p.z * 11.0);
        let grime = smoothstep(0.28, 0.72, bm_fbm4(p.xy * 9.0 + vec2<f32>(3.1, 7.4)));
        let hatch = smoothstep(0.65, 0.96, sin((p.x + p.y) * 195.0)) * (1.0 - ao) * 0.28;
        albedo = vec3<f32>(0.49, 0.44, 0.34) * mix(0.76, 1.06, scuff) * mix(0.78, 1.0, grime) * (1.0 - hatch);
        rough = 0.56;
        metal = 0.12;
        md_scale = 9.0;
        md_bump = 0.20;
      } else if (mat == MAT_KEYCAP) {
        let qk = world_to_kb(p, po);
        let lc = fract(qk.xz / vec2<f32>(0.0415, 0.0405) + 0.5);
        let top_m = smoothstep(0.55, 0.84, abs(n_geo.y + n_geo.z * 0.4) * 0.95);
        let leg = step(0.20, lc.x) * step(lc.x, 0.58) * step(0.54, lc.y) * step(lc.y, 0.74) * top_m * step(0.20, bm_hash21(floor(qk.xz * 24.0)));
        albedo = vec3<f32>(0.54, 0.48, 0.37) * (1.0 - 0.72 * leg);
        rough = 0.44;
        metal = 0.05;
        md_scale = 12.0;
        md_bump = 0.10;
      } else if (mat == MAT_COPPER_HOSE) {
        let ring_dk = 0.65 + 0.35 * smoothstep(0.18, 0.78, ao);
        albedo = vec3<f32>(0.42, 0.22, 0.085) * ring_dk;
        rough = 0.36;
        metal = 0.78;
        md_scale = 11.0;
        md_bump = 0.24;
      } else if (mat == MAT_DARK_HOSE) {
        let ring_dk = 0.62 + 0.38 * smoothstep(0.18, 0.78, ao);
        albedo = vec3<f32>(0.052, 0.048, 0.044) * ring_dk;
        rough = 0.40;
        metal = 0.18;
        md_scale = 10.5;
        md_bump = 0.22;
      } else if (mat == MAT_OCHRE_CABLE) {
        let braid = 0.78 + 0.22 * sin((p.x + p.y + p.z) * 190.0) * sin((p.y - p.z) * 190.0);
        albedo = vec3<f32>(0.38, 0.25, 0.10) * braid;
        rough = 0.44;
        metal = 0.05;
        md_scale = 9.0;
        md_bump = 0.18;
      } else if (mat == MAT_DARK_CABLE) {
        let braid = 0.76 + 0.24 * sin((p.x + p.y + p.z) * 185.0);
        albedo = vec3<f32>(0.042, 0.040, 0.039) * braid;
        rough = 0.38;
        metal = 0.12;
        md_scale = 9.0;
        md_bump = 0.18;
      } else if (mat == MAT_GUNMETAL) {
        albedo = vec3<f32>(0.145, 0.150, 0.148);
        rough = 0.32;
        metal = 0.80;
        md_scale = 8.5;
        md_bump = 0.26;
      } else if (mat == MAT_BRASS) {
        albedo = vec3<f32>(0.62, 0.44, 0.17);
        rough = 0.26;
        metal = 0.88;
        md_scale = 9.0;
        md_bump = 0.16;
      } else if (mat == MAT_FRAME || mat == MAT_KB_PLATE) {
        albedo = vec3<f32>(0.038, 0.036, 0.034);
        rough = 0.40;
        metal = 0.48;
        md_scale = 8.5;
        md_bump = 0.20;
      } else if (mat == MAT_ARMOR) {
        let twill = 0.82 + 0.18 * (bm_aa_box_periodic(p.x * 165.0 + p.y * 120.0, 0.45, 0.5) * 0.6 + bm_aa_box_periodic(p.y * 165.0 - p.z * 110.0, 0.45, 0.5) * 0.4);
        albedo = vec3<f32>(0.044, 0.046, 0.050) * twill;
        rough = 0.82;
        metal = 0.08;
        md_scale = 11.5;
        md_bump = 0.24;
      } else if (mat == MAT_OXBLOOD) {
        albedo = vec3<f32>(0.26, 0.048, 0.028);
        rough = 0.78;
        metal = 0.04;
        md_scale = 10.0;
        md_bump = 0.20;
      } else if (mat == MAT_DESK) {
        // Dark brushed-slate industrial desk slab reflecting warm CRT amber pool!
        let panel = smoothstep(0.014, 0.002, abs(fract(p.x * 2.2) - 0.5));
        let scuff = bm_fbm4(p.xz * 10.0);
        albedo = vec3<f32>(0.075, 0.078, 0.074) * mix(0.80, 1.15, scuff) * (1.0 - 0.55 * panel);
        rough = 0.34;
        metal = 0.55;
        md_scale = 6.5;
        md_bump = 0.20;
      } else if (mat == MAT_WALL) {
        let vseam = smoothstep(0.016, 0.002, abs(fract(p.x * 1.65) - 0.5));
        let hseam = smoothstep(0.014, 0.002, abs(fract(p.y * 1.40) - 0.5));
        let rivet = smoothstep(0.028, 0.008, length(vec2<f32>(fract(p.x * 1.65) - 0.5, fract(p.y * 8.0) - 0.5) - vec2<f32>(0.03, 0.0)));
        let mott = bm_fbm4(p.xy * 6.5);
        albedo = vec3<f32>(0.095, 0.105, 0.078) * mix(0.75, 1.12, mott) * (1.0 - 0.66 * max(vseam, hseam) - 0.38 * rivet);
        rough = 0.80;
        metal = 0.06;
        md_scale = 4.2;
        md_bump = 0.26;
      }

      let md = sample_md(p, n_geo, md_scale, md_bump);
      let n = md.n_pert;
      let v = -rd;
      let r_eff = clamp(rough * 0.70 + md.rough * 0.30, 0.08, 0.98);
      let ao_eff = ao * mix(0.58, 1.0, md.ao);
      let wear = mix(0.84, 1.18, md.curv);
      let base_col = albedo * wear * mix(0.90, 1.08, md.grain);

      // HERO LIGHT SOURCE: Warm amber CRT screen casting dramatic pools onto keyboard, slate desk, hoses & brass!
      let scr_world = head_pt_to_world(vec3<f32>(0.0, 0.0, 0.23), po);
      let to_scr = scr_world - p;
      let d_scr = length(to_scr);
      let l_scr = to_scr / max(d_scr, 1e-4);
      let scr_fwd = head_dir_to_world(vec3<f32>(0.0, -0.32, 0.95), po);
      let cone = smoothstep(0.05, 0.74, dot(-l_scr, scr_fwd));
      let att_scr = cone / (0.24 + d_scr * d_scr * 2.1);
      let ndl_scr = max(dot(n, l_scr), 0.0);
      var sh_scr = 1.0;
      if (on_desk(mat)) { if (shared_light) { sh_scr = light.z; } else { sh_scr = screen_shadow(p, n_geo, po); } }
      let crt_bounce = vec3<f32>(1.45, 0.78, 0.20) * (ndl_scr * att_scr * 1.18 * sh_scr * po.flicker);

      let l_key = bm_safe_norm(env_u.key_dir_radius.xyz);
      let ndl_key = max(dot(n, l_key), 0.0);
      var sh_key = 1.0;
      if (ndl_key > 0.02) { if (shared_light) { sh_key = light.y; } else { sh_key = key_shadow(p, n_geo, po); } }
      let key_col = env_u.key_col_intensity.xyz * (env_u.key_col_intensity.w * 0.14);
      let h_key = bm_safe_norm(l_key + v);
      let f0 = mix(vec3<f32>(0.04), base_col, metal);
      let spec_p = mix(160.0, 12.0, r_eff * r_eff);
      let spec_key = bm_fresnel_schlick(max(dot(h_key, v), 0.0), f0) * bm_pow_safe(max(dot(n, h_key), 0.0), spec_p) * (spec_p + 8.0) * 0.036;

      let l_fill = bm_safe_norm(vec3<f32>(-0.78, 0.18, 0.56));
      let ndl_fill = max(dot(n, l_fill), 0.0);
      let fill_col = env_u.fill_col_intensity.xyz * (env_u.fill_col_intensity.w * 0.13);

      let l_rim = bm_safe_norm(vec3<f32>(-0.10, 0.42, -0.90));
      let fres = bm_fresnel_schlick(max(dot(n, v), 0.0), f0);
      let rim_band = bm_pow_safe(1.0 - max(dot(n, v), 0.0), 3.4) * smoothstep(-0.25, 0.72, n.y);
      let rim_col = vec3<f32>(1.10, 0.30, 0.06) * (rim_band * select(0.50, 0.25, mat == MAT_ARMOR) + max(dot(n, l_rim), 0.0) * 0.08);

      let refl_d = reflect(rd, n);
      let env_rad = bm_eval_studio_env(refl_d, r_eff, env_u);
      let spec_env = env_rad * (fres * select(mix(0.28, 0.72, metal), 0.08, mat == MAT_ARMOR));

      // Tight amber switch-backlight flare strictly between active typed keys!
      var kb_bleed = vec3<f32>(0.0);
      if (mat == MAT_KB_PLATE) {
        let qk = world_to_kb(p, po);
        let gx = clamp(round(qk.x / 0.0415), -6.0, 6.0);
        let gz = clamp(round(qk.z / 0.0405), -2.0, 2.0);
        let seam_k = step(0.41, max(abs(fract(qk.x / 0.0415) - 0.5), abs(fract(qk.z / 0.0405) - 0.5)));
        let flare = 0.22 + max(0.95 * kb_key_press(gx, gz, po), 1.9 * own_press(gx, gz, po));
        kb_bleed = vec3<f32>(1.05, 0.46, 0.09) * (flare * seam_k * po.flicker);
      }

      // The light under the keys comes up round the one that is down by itself.
      if (mat == MAT_KEYCAP && po.own_key.z > 0.0) {
        let qk = world_to_kb(p, po);
        let bar = select(0.0, 0.083, po.own_key.y > 1.5);
        let off = vec2<f32>(max(abs(qk.x - po.own_key.x * 0.0415) - bar, 0.0), qk.z - 0.002 - po.own_key.y * 0.0405);
        let reach = smoothstep(0.036, 0.014, length(off)) * smoothstep(0.0515, 0.040, qk.y);
        kb_bleed = vec3<f32>(1.05, 0.46, 0.09) * (select(0.28, 0.14, po.own_key.y > 1.5) * po.own_key.z * reach * po.flicker);
      }

      let diff_k = 1.0 - metal * 0.76;
      let lit_diff = base_col * diff_k * (key_col * ndl_key * sh_key + fill_col * ndl_fill + crt_bounce + vec3<f32>(0.036, 0.032, 0.026) * ao_eff);
      let lit_spec = (spec_key * key_col * ndl_key * sh_key + spec_env + crt_bounce * fres * 0.6) * ao_eff;
      col = lit_diff * mix(0.36, 1.0, ao_eff) + lit_spec + rim_col * (0.30 + 0.70 * ao_eff) + kb_bleed;

      let fog_f = smoothstep(2.6, 5.0, t_hit);
      col = mix(col, vec3<f32>(0.024, 0.015, 0.010), fog_f * 0.50);

      let edge_ao = smoothstep(0.18, 0.48, ao) * smoothstep(0.0, 0.16, abs(dot(n_geo, v)));
      col = col * mix(0.28, 1.0, edge_ao);
    }
  }

  // Soft volumetric amber light cone & sparse floating dust motes catching ONLY the CRT beam!
  let scr_o = head_pt_to_world(vec3<f32>(0.0, -0.02, 0.20), po);
  let scr_dir = head_dir_to_world(vec3<f32>(0.0, -0.34, 0.94), po);
  let t_max_v = select(3.6, min(t_hit, 3.6), found);
  var dust = 0.0;
  var haze = 0.0;
  for (var s = 0; s < 10; s = s + 1) {
    let tv = 0.95 + (f32(s) + 0.5) * (t_max_v - 0.95) * 0.1;
    if (tv <= 0.95) { continue; }
    let pv = ro + rd * tv;
    let rel = pv - scr_o;
    let along = dot(rel, scr_dir);
    if (along > 0.0 && along < 1.38) {
      let perp = length(rel - scr_dir * along);
      let rad_c = 0.15 + along * 0.36;
      let cone_m = smoothstep(rad_c, rad_c * 0.22, perp) * exp(-along * 1.45);
      haze = haze + cone_m * 0.015;
      let near_end = smoothstep(23.0, 31.0, po.t);
      let g = pv * 14.0 + vec3<f32>(po.t * 0.36, -po.t * 0.24, po.t * 0.18) + (DUST_MOVED - ROUND * vec3<f32>(0.36, -0.24, 0.18)) * near_end;
      let gf = fract(g) - 0.5;
      // Late in the round the motes give way to those that it begins with.
      for (var k = 0; k < 2; k = k + 1) {
        let weight = select(near_end, 1.0 - near_end, k == 0);
        if (weight <= 0.0) { continue; }
        let gi = floor(g) - DUST_MOVED * f32(k);
        let h = bm_hash21(gi.xy + gi.z * 17.3);
        if (h > 0.89) {
          let mote_d = length(gf - vec3<f32>(sin(po.t + h * 19.0) * 0.18, cos(po.t * 0.8 + h * 13.0) * 0.18, 0.0));
          dust = dust + smoothstep(0.10, 0.01, mote_d) * cone_m * 0.62 * weight;
        }
      }
    }
  }
  col = col + vec3<f32>(1.08, 0.58, 0.15) * (haze + dust) * po.flicker;
  bloom_a = max(bloom_a, clamp(dust * 0.72, 0.0, 0.75));

  let vig = 1.0 - 0.44 * smoothstep(0.42, 1.02, length((in.uv - vec2<f32>(0.48, 0.44)) * vec2<f32>(1.38, 1.18)));
  col = max(col * vig * intensity, vec3<f32>(0.0));
  return vec4<f32>(col, bloom_a);
}
