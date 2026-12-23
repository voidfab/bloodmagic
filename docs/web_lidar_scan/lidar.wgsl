// ============================================================================
// BLOODMAGIC // VOLUMETRIC 905NM LIDAR SCANNER — WEBGPU COMPUTE + RENDER WGSL
// Ported 1:1 from bm_lidar.metal (65,536-point GPU ring buffer + 3D SDF chamber
// + invisible 3D SCP humanoid Entity 09-E + HDR Gaussian splat + ACES resolve)
// ============================================================================

struct LidarPoint {
    pos_age: vec4f,   // xyz = world position, w = age (seconds)
    attrib: vec4f,    // x = intensity, y = surface_class (0=concrete,1=metal,2=anomaly,3=beacon), z = normal_y, w = hit_dist
};

struct LidarUniforms {
    width: f32,
    height: f32,
    time_s: f32,
    dt: f32,

    cam_x: f32,
    cam_y: f32,
    cam_z: f32,
    cam_yaw: f32,

    cam_pitch: f32,
    fov_rad: f32,
    sweep_mode: f32,       // 0=HorizontalFan, 1=VerticalSlice, 2=RadialPing, 3=SpiralBurst
    palette_mode: f32,     // 0=DepthCyan, 1=PhosphorGreen, 2=ThermalDanger, 3=AnomalyCrimson

    scene_preset: f32,     // 2=PillarHall
    sweep_angle: f32,
    ping_radius: f32,
    ping_active: f32,

    decay_half_life: f32,
    ring_head: f32,
    rays_per_frame: f32,
    point_budget: f32,

    scanner_x: f32,
    scanner_y: f32,
    scanner_z: f32,
    clear_flag: f32,

    anomaly_x: f32,
    anomaly_y: f32,
    anomaly_z: f32,
    anomaly_pose: f32,

    anomaly_pulse: f32,
    anomaly_active: f32,
    burst_energy: f32,
    focus_dist: f32,

    // Extra Blood WASM telemetry (indices 32..47)
    anom_dist: f32,
    anom_bearing: f32,
    anom_rel_deg: f32,
    anom_alert: f32,

    anom_critical: f32,
    active_points: f32,
    ping_events: f32,
    overdrive: f32,

    ui_mode: f32,
    galvo_pan: f32,
    galvo_active: f32,
    ping_triggered: f32,

    heartbeat: f32,
    anom_in_fov: f32,
    stalk_stage: f32,
    breach_mix: f32,
};

@group(0) @binding(0) var<uniform> u: LidarUniforms;
@group(0) @binding(1) var<storage, read_write> points_rw: array<LidarPoint>;

fn bl_clamp01(x: f32) -> f32 {
    return clamp(x, 0.0, 1.0);
}

fn bl_hash11(n_in: u32) -> f32 {
    var n = (n_in ^ 61u) ^ (n_in >> 16u);
    n = n * 9u;
    n = n ^ (n >> 4u);
    n = n * 0x27d4eb2du;
    n = n ^ (n >> 15u);
    return f32(n & 0x00FFFFFFu) * (1.0 / 16777216.0);
}

fn bl_sd_box(p: vec3f, b: vec3f) -> f32 {
    let q = abs(p) - b;
    return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

fn bl_sd_capsule(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 {
    let pa = p - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h) - r;
}

fn bl_sd_cylinder_y(p: vec3f, r: f32, half_h: f32) -> f32 {
    let d = abs(vec2f(length(p.xz), p.y)) - vec2f(r, half_h);
    return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0)));
}

fn bl_sd_cylinder_z(p: vec3f, r: f32, half_len: f32) -> f32 {
    let d = abs(vec2f(length(p.xy), p.z)) - vec2f(r, half_len);
    return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0)));
}

fn bl_sd_torus_xz(p: vec3f, R: f32, r: f32) -> f32 {
    let q = vec2f(length(p.xz) - R, p.y);
    return length(q) - r;
}

fn bl_smin(a: f32, b: f32, k: f32) -> f32 {
    let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
}

// Sculptural 3D subterranean SCP anomaly Entity 09-E (invisible optically; revealed only by 905nm LIDAR)
fn bl_sd_anomaly(p: vec3f, origin: vec3f, pose: f32, pulse: f32, time_s: f32) -> f32 {
    var q = p - origin;
    let sway = sin(time_s * 1.15) * 0.045 * (0.4 + 0.6 * pose);
    let breath = 1.0 + 0.035 * sin(time_s * 3.8) * (0.5 + 0.5 * pulse);
    q.x -= sway * clamp(q.y / 2.4, 0.0, 1.0);

    let bound = length(q - vec3f(0.0, 1.38, 0.0)) - 2.15;
    if (bound > 0.35) {
        return bound;
    }

    let lean_z = -0.18 * pose;
    var d_torso = bl_sd_capsule(q, vec3f(0.0, 1.18, 0.0), vec3f(0.0, 2.02, lean_z * 0.6), 0.21 * breath);
    let d_chest = bl_sd_capsule(q, vec3f(-0.28, 1.94, lean_z * 0.65), vec3f(0.28, 1.94, lean_z * 0.65), 0.16);
    d_torso = bl_smin(d_torso, d_chest, 0.12);

    let head_tilt = 0.08 * sin(time_s * 0.9) + 0.10 * pose;
    let neck_top = vec3f(head_tilt * 0.35, 2.34, lean_z - 0.04);
    let d_neck = bl_sd_capsule(q, vec3f(0.0, 2.04, lean_z * 0.65), neck_top, 0.085);
    let d_head = bl_sd_capsule(
        q,
        neck_top + vec3f(0.0, 0.02, -0.02),
        neck_top + vec3f(head_tilt * 0.4, 0.30, -0.06),
        0.155
    );
    var d_body = bl_smin(d_torso, bl_smin(d_neck, d_head, 0.06), 0.08);

    // Unnaturally long articulated gaunt arms (hanging low at pose=0, reaching forward & splayed at pose=1)
    let reach = clamp(pose, 0.0, 1.0);
    let sh_l = vec3f(-0.36, 1.96, lean_z * 0.55);
    let sh_r = vec3f( 0.36, 1.96, lean_z * 0.55);
    let elb_l = vec3f(-0.52 - 0.14 * reach, 1.38 + 0.28 * reach, lean_z - 0.36 * reach);
    let elb_r = vec3f( 0.52 + 0.14 * reach, 1.38 + 0.28 * reach, lean_z - 0.36 * reach);
    let hand_l = vec3f(-0.46 - 0.18 * reach, 0.78 + 0.84 * reach, lean_z - 0.84 * reach);
    let hand_r = vec3f( 0.46 + 0.18 * reach, 0.78 + 0.84 * reach, lean_z - 0.84 * reach);

    let d_al = min(bl_sd_capsule(q, sh_l, elb_l, 0.068), bl_sd_capsule(q, elb_l, hand_l, 0.052));
    let d_ar = min(bl_sd_capsule(q, sh_r, elb_r, 0.068), bl_sd_capsule(q, elb_r, hand_r, 0.052));
    d_body = bl_smin(d_body, min(d_al, d_ar), 0.065);

    // Tall slender legs firmly planted on chamber floor with stalking stride
    let stride = 0.22 * reach;
    let hip_l = vec3f(-0.16, 1.15, 0.0);
    let hip_r = vec3f( 0.16, 1.15, 0.0);
    let knee_l = vec3f(-0.18, 0.58, -stride * 0.60);
    let knee_r = vec3f( 0.18, 0.58,  stride * 0.45);
    let foot_l = vec3f(-0.19, 0.04, -stride * 0.85);
    let foot_r = vec3f( 0.19, 0.04,  stride * 0.65);

    let d_ll = min(bl_sd_capsule(q, hip_l, knee_l, 0.095), bl_sd_capsule(q, knee_l, foot_l, 0.075));
    let d_lr = min(bl_sd_capsule(q, hip_r, knee_r, 0.095), bl_sd_capsule(q, knee_r, foot_r, 0.075));
    d_body = bl_smin(d_body, min(d_ll, d_lr), 0.06);

    let rib = sin(q.y * 22.0 + time_s * 2.5) * 0.012 * pulse;
    return d_body + rib;
}

// Subterranean Brutalist Fluted-Pillar Chamber + Overhead Turbine Ring + Beacons + Entity 09-E
fn bl_map_scene(p: vec3f) -> vec2f {
    let d_shell = -bl_sd_box(p - vec3f(0.0, 3.2, 0.0), vec3f(10.5, 3.2, 13.5));

    let bw_z = ((abs(p.z) + 2.25) % 4.5) - 2.25;
    let d_buttress = bl_sd_box(vec3f(abs(p.x) - 10.15, p.y - 3.2, bw_z), vec3f(0.45, 3.2, 0.38));

    let d_curb = bl_sd_box(vec3f(abs(p.x) - 8.6, p.y - 0.12, p.z), vec3f(1.9, 0.12, 13.5));

    // 8 Monumental fluted concrete pillars (2 rows of 4 at x = +/-3.25, z = -7.5, -2.5, +2.5, +7.5)
    let pz_rep = ((abs(p.z) + 2.5) % 5.0) - 2.5;
    let pq = vec3f(abs(p.x) - 3.25, p.y - 3.2, pz_rep);
    let col_clip = max(abs(p.z) - 9.8, 0.0);
    let col_body = bl_sd_box(pq, vec3f(0.62, 3.2, 0.62)) - 0.06;
    let flute = 0.035 * (sin(pq.x * 16.0) * sin(pq.z * 16.0));
    let col_base = bl_sd_box(vec3f(pq.x, p.y - 0.30, pq.z), vec3f(0.84, 0.30, 0.84));
    let col_cap = bl_sd_box(vec3f(pq.x, p.y - 6.08, pq.z), vec3f(0.86, 0.32, 0.86));
    let d_pillars = max(min(min(col_body + flute, col_base), col_cap), col_clip);

    // Far containment blast door recess at z = +13.15
    let d_door_frame = bl_sd_box(p - vec3f(0.0, 2.2, 13.15), vec3f(2.8, 2.2, 0.40));
    let d_door_cut = bl_sd_box(p - vec3f(0.0, 2.0, 12.95), vec3f(2.1, 2.0, 0.55));
    let d_door = max(d_door_frame, -d_door_cut);

    // Central subterranean instrumentation plinth
    let d_plinth = bl_sd_cylinder_y(p - vec3f(0.0, 0.24, 3.2), 1.35, 0.24);

    let d_wall = min(min(d_shell, d_buttress), min(min(d_curb, d_pillars), min(d_door, d_plinth)));

    // Overhead steel I-beam cross-trusses, twin coolant conduits & turbine containment ring
    let beam_z = ((abs(p.z) + 2.5) % 5.0) - 2.5;
    let d_truss = bl_sd_box(vec3f(p.x, p.y - 5.95, beam_z), vec3f(10.4, 0.22, 0.18));
    let d_p_l1 = bl_sd_cylinder_z(p - vec3f(-6.2, 5.45, 0.0), 0.20, 13.4);
    let d_p_l2 = bl_sd_cylinder_z(p - vec3f(-5.55, 5.55, 0.0), 0.13, 13.4);
    let d_p_r1 = bl_sd_cylinder_z(p - vec3f( 6.2, 5.45, 0.0), 0.20, 13.4);
    let d_p_r2 = bl_sd_cylinder_z(p - vec3f( 5.55, 5.55, 0.0), 0.13, 13.4);
    let d_ring = bl_sd_torus_xz(p - vec3f(0.0, 4.95, 3.2), 2.15, 0.15);
    let d_ring_inner = bl_sd_torus_xz(p - vec3f(0.0, 5.25, 3.2), 1.25, 0.09);
    let d_metal = min(min(d_truss, min(d_ring, d_ring_inner)), min(min(d_p_l1, d_p_l2), min(d_p_r1, d_p_r2)));

    // Calibration beacons on plinth and pillar brackets
    let d_b0 = length(p - vec3f(0.0, 0.72, 3.2)) - 0.20;
    let d_b1 = length(p - vec3f(-2.55, 2.25, 2.5)) - 0.14;
    let d_b2 = length(p - vec3f( 2.55, 2.25, 2.5)) - 0.14;
    let d_beacon = min(d_b0, min(d_b1, d_b2));

    var best_d = d_wall;
    var best_cls = 0.0;
    if (d_metal < best_d) {
        best_d = d_metal;
        best_cls = 1.0;
    }
    if (d_beacon < best_d) {
        best_d = d_beacon;
        best_cls = 3.0;
    }

    if (u.anomaly_active > 0.5) {
        let d_anom = bl_sd_anomaly(
            p,
            vec3f(u.anomaly_x, u.anomaly_y, u.anomaly_z),
            u.anomaly_pose,
            u.anomaly_pulse,
            u.time_s
        );
        if (d_anom < best_d) {
            best_d = d_anom;
            best_cls = 2.0;
        }
    }

    return vec2f(best_d, best_cls);
}

fn bl_calc_normal(p: vec3f) -> vec3f {
    let e = 0.014;
    let dx = bl_map_scene(p + vec3f(e, 0.0, 0.0)).x - bl_map_scene(p - vec3f(e, 0.0, 0.0)).x;
    let dy = bl_map_scene(p + vec3f(0.0, e, 0.0)).x - bl_map_scene(p - vec3f(0.0, e, 0.0)).x;
    let dz = bl_map_scene(p + vec3f(0.0, 0.0, e)).x - bl_map_scene(p - vec3f(0.0, 0.0, e)).x;
    return normalize(vec3f(dx, dy, dz) + vec3f(1e-6));
}

// ============================================================================
// COMPUTE PASS 1: AGE EXISTING RING BUFFER POINTS (65,536 points)
// ============================================================================
@compute @workgroup_size(256)
fn lidar_age_points(@builtin(global_invocation_id) gid: vec3u) {
    let idx = gid.x;
    let budget = min(u32(u.point_budget), 65536u);
    if (idx >= budget) {
        return;
    }

    if (u.clear_flag > 0.5) {
        points_rw[idx].pos_age.w = 999.0;
        points_rw[idx].attrib.x = 0.0;
        return;
    }

    let inten = points_rw[idx].attrib.x;
    if (inten <= 0.0005) {
        return;
    }

    let next_age = points_rw[idx].pos_age.w + max(u.dt, 0.0);
    points_rw[idx].pos_age.w = next_age;
    if (next_age > max(u.decay_half_life, 1.0) * 6.5) {
        points_rw[idx].attrib.x = 0.0;
    }
}

// ============================================================================
// COMPUTE PASS 2: VOLUMETRIC LIDAR LASER SWEEP / PING RAYMARCHER
// ============================================================================
@compute @workgroup_size(64)
fn lidar_scan_sweep(@builtin(global_invocation_id) gid: vec3u) {
    let idx = gid.x;
    let n_rays = u32(u.rays_per_frame);
    if (idx >= n_rays) {
        return;
    }

    let budget = max(min(u32(u.point_budget), 65536u), 1u);
    let frame_salt = u32(u.ring_head) + idx * 131u + u32(u.time_s * 997.0);
    let r0 = bl_hash11(frame_salt);
    let r1 = bl_hash11(frame_salt ^ 0xA53C9E17u);

    let frac = (f32(idx) + r0) / max(f32(n_rays), 1.0);
    let mode = i32(u.sweep_mode + 0.5);

    let ro = vec3f(u.scanner_x, u.scanner_y, u.scanner_z);
    var rd: vec3f;

    if (mode == 0) {
        // HorizontalFan: sweeping vertical 905nm laser fan oscillating across the chamber
        let yaw_center = u.cam_yaw + sin(u.sweep_angle) * 0.92;
        let yaw_jit = (r0 - 0.5) * 0.072;
        let pitch_fan = mix(-0.58, 0.54, frac) + (r1 - 0.5) * 0.014;
        let cy = cos(yaw_center + yaw_jit);
        let sy = sin(yaw_center + yaw_jit);
        let cp = cos(pitch_fan);
        let sp = sin(pitch_fan);
        rd = normalize(vec3f(sy * cp, sp, cy * cp));
    } else if (mode == 1) {
        // VerticalSlice: sweeping horizontal sheet tilting up & down
        let pitch_center = sin(u.sweep_angle * 1.15) * 0.56;
        let pitch_jit = (r0 - 0.5) * 0.045;
        let yaw_fan = u.cam_yaw + mix(-0.98, 0.98, frac) + (r1 - 0.5) * 0.015;
        let cy = cos(yaw_fan);
        let sy = sin(yaw_fan);
        let cp = cos(pitch_center + pitch_jit);
        let sp = sin(pitch_center + pitch_jit);
        rd = normalize(vec3f(sy * cp, sp, cy * cp));
    } else if (mode == 2) {
        // RadialPing: 360-degree omnidirectional acoustic/LIDAR sonar pulse
        let golden = 2.39996323;
        let y_dir = mix(-0.55, 0.62, frac);
        let r_hor = sqrt(max(0.0, 1.0 - y_dir * y_dir));
        let theta = f32(idx) * golden + u.sweep_angle * 3.1 + r0 * 0.35;
        rd = normalize(vec3f(cos(theta) * r_hor, y_dir, sin(theta) * r_hor));
    } else {
        // SpiralBurst: dense high-coverage chamber saturation burst (65% forward hemisphere)
        let golden = 2.39996323;
        let y_dir = mix(-0.62, 0.66, frac);
        let r_hor = sqrt(max(0.0, 1.0 - y_dir * y_dir));
        let theta = f32(idx) * golden + u.sweep_angle * 5.3 + r1 * 0.18;
        var sphere_dir = vec3f(cos(theta) * r_hor, y_dir, sin(theta) * r_hor);
        let cam_fwd = vec3f(sin(u.cam_yaw), 0.0, cos(u.cam_yaw));
        if ((idx & 3u) != 0u && dot(sphere_dir, cam_fwd) < -0.15) {
            sphere_dir = vec3f(-sphere_dir.x, sphere_dir.y, -sphere_dir.z);
        }
        rd = normalize(sphere_dir);
    }

    var t = 0.25;
    let max_t = 28.0;
    var hit_cls = -1.0;
    var hit_p = ro;

    for (var step = 0; step < 68; step = step + 1) {
        let p = ro + rd * t;
        let res = bl_map_scene(p);
        if (res.x < 0.018) {
            hit_p = p;
            hit_cls = res.y;
            break;
        }
        t += max(res.x * 0.85, 0.025);
        if (t > max_t) {
            break;
        }
    }

    if (hit_cls < 0.0) {
        return;
    }

    let nrm = bl_calc_normal(hit_p);
    let ndotl = abs(dot(nrm, -rd));
    let dist_atten = 1.0 / (1.0 + 0.018 * t * t);
    var base_inten = clamp((0.44 + 0.68 * ndotl) * (0.48 + 0.52 * dist_atten), 0.20, 1.38);
    if (hit_cls > 1.5 && hit_cls < 2.5) {
        // Entity 09-E anomaly returns burn intensely into the phosphor ring buffer
        base_inten = clamp(base_inten * 1.55, 0.78, 1.75);
    } else if (hit_cls > 2.5) {
        // Calibration beacon retro-reflector return
        base_inten = 1.62;
    }

    let slot = (u32(u.ring_head) + idx) % budget;
    points_rw[slot] = LidarPoint(
        vec4f(hit_p, 0.0),
        vec4f(base_inten, hit_cls, nrm.y, t)
    );
}

// ============================================================================
// SHARED PALETTE LOGIC (0=DEPTH CYAN, 1=PHOSPHOR, 2=THERMAL, 3=CRIMSON ALERT)
// ============================================================================
fn bl_palette_color(dist_norm: f32, surface_class: f32, palette_id: i32, pulse: f32, time_s: f32, normal_y: f32) -> vec3f {
    let cls = i32(surface_class + 0.5);

    // Surface class 2: Invisible SCP Entity 09-E -> pulsing crimson/magenta in ALL palettes
    if (cls == 2) {
        let beat = 0.84 + 0.16 * sin(time_s * 6.5 + dist_norm * 8.0);
        let crimson = vec3f(1.00, 0.05, 0.18);
        let magenta = vec3f(0.98, 0.14, 0.48);
        return mix(crimson, magenta, 0.24 + 0.38 * pulse) * (1.18 * beat);
    }

    // Surface class 3: Calibration Beacon -> warm amber-gold glint
    if (cls == 3) {
        let blink = 0.86 + 0.14 * sin(time_s * 4.5);
        return vec3f(1.00, 0.78, 0.24) * (1.42 * blink);
    }

    // Surface class 1: Overhead metal conduits & turbine containment ring
    if (cls == 1) {
        if (palette_id == 1) { return vec3f(0.64, 1.00, 0.82) * 1.05; }
        if (palette_id == 2) { return vec3f(0.96, 0.88, 0.68) * 1.06; }
        if (palette_id == 3) { return vec3f(1.00, 0.68, 0.42) * 1.04; }
        return vec3f(0.74, 0.95, 1.00) * 1.12;
    }

    // Surface class 0: Brutalist fluted pillars, walls, floors
    let d = bl_clamp01(dist_norm);
    var col: vec3f;
    if (palette_id == 0) {
        // DEPTH CYAN
        let near_c = vec3f(0.16, 0.98, 0.74);
        let mid_c  = vec3f(0.05, 0.70, 0.96);
        let far_c  = vec3f(0.09, 0.24, 0.84);
        col = select(mix(mid_c, far_c, (d - 0.42) / 0.58), mix(near_c, mid_c, d / 0.42), d < 0.42);
    } else if (palette_id == 1) {
        // PHOSPHOR P31
        let near_c = vec3f(0.46, 1.00, 0.64);
        let mid_c  = vec3f(0.10, 0.88, 0.44);
        let far_c  = vec3f(0.04, 0.34, 0.22);
        col = select(mix(mid_c, far_c, (d - 0.50) / 0.50), mix(near_c, mid_c, d / 0.50), d < 0.50);
    } else if (palette_id == 2) {
        // THERMAL
        let near_c = vec3f(1.00, 0.92, 0.42);
        let mid_c  = vec3f(1.00, 0.36, 0.10);
        let far_c  = vec3f(0.44, 0.10, 0.60);
        col = select(mix(mid_c, far_c, (d - 0.48) / 0.52), mix(near_c, mid_c, d / 0.48), d < 0.48);
    } else {
        // CRIMSON ALERT
        let near_c = vec3f(1.00, 0.54, 0.22);
        let mid_c  = vec3f(0.88, 0.14, 0.20);
        let far_c  = vec3f(0.34, 0.05, 0.16);
        col = select(mix(mid_c, far_c, (d - 0.45) / 0.55), mix(near_c, mid_c, d / 0.45), d < 0.45);
    }

    let arch_shade = select(1.08, 0.78, abs(normal_y) > 0.7);
    return col * arch_shade;
}

// ============================================================================
// RENDER PASS 1: 65,536-POINT INSTANCED 3D PERSPECTIVE GAUSSIAN SPLATTER
// ============================================================================
@group(0) @binding(1) var<storage, read> points_ro: array<LidarPoint>;

struct SplatOut {
    @builtin(position) pos: vec4f,
    @location(0) local_px: vec2f,
    @location(1) col: vec3f,
    @location(2) inv_2sig2: f32,
    @location(3) dof_fringe: f32,
};

@vertex
fn vs_splat(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> SplatOut {
    var out: SplatOut;
    out.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    out.local_px = vec2f(0.0);
    out.col = vec3f(0.0);
    out.inv_2sig2 = 1.0;
    out.dof_fringe = 0.0;

    let budget = min(u32(u.point_budget), 65536u);
    if (iid >= budget) {
        return out;
    }

    let pt = points_ro[iid];
    let inten = pt.attrib.x;
    if (inten <= 0.001) {
        return out;
    }

    let age = pt.pos_age.w;
    let half_life = max(u.decay_half_life, 0.5);
    let decay = exp(-age * 0.693147 / half_life);
    if (decay <= 0.015) {
        return out;
    }

    // Orthonormal 3D camera basis
    let cy = cos(u.cam_yaw);
    let sy = sin(u.cam_yaw);
    let cp = cos(u.cam_pitch);
    let sp = sin(u.cam_pitch);

    let cam_pos = vec3f(u.cam_x, u.cam_y, u.cam_z);
    let fwd = vec3f(sy * cp, sp, cy * cp);
    let right = normalize(cross(vec3f(0.0, 1.0, 0.0), fwd));
    let up = cross(fwd, right);

    let p3 = pt.pos_age.xyz;
    let rel = p3 - cam_pos;
    let depth = dot(rel, fwd);
    if (depth < 0.25 || depth > 34.0) {
        return out;
    }

    let w = max(u.width, 1.0);
    let h = max(u.height, 1.0);
    let aspect = w / h;
    let tan_half = tan(clamp(u.fov_rad, 0.35, 2.2) * 0.5);

    let ndc_x = dot(rel, right) / (depth * tan_half * aspect);
    let ndc_y = dot(rel, up) / (depth * tan_half);
    if (abs(ndc_x) > 1.08 || abs(ndc_y) > 1.08) {
        return out;
    }

    let pal_id = i32(u.palette_mode + 0.5);
    let dist_norm = clamp((depth - 1.2) / 17.0, 0.0, 1.0);
    let surf_cls = pt.attrib.y;
    let cls_i = i32(surf_cls + 0.5);
    var col = bl_palette_color(dist_norm, surf_cls, pal_id, u.anomaly_pulse, u.time_s, pt.attrib.z);

    // Fresh laser-strike incandescent phosphor flash
    let fresh = exp(-age * 8.5);
    col = mix(col, col * 1.45 + vec3f(0.14, 0.16, 0.18), fresh * 0.50);

    // Expanding 360-deg sonar ping ring illumination!
    if (u.ping_active > 0.01) {
        let d_scan = length(p3 - vec3f(u.scanner_x, u.scanner_y, u.scanner_z));
        let ring_diff = d_scan - u.ping_radius;
        let ring_glow = exp(-(ring_diff * ring_diff) * 2.6) * u.ping_active;
        let ring_col = select(vec3f(0.26, 1.00, 0.90), vec3f(1.00, 0.08, 0.30), cls_i == 2);
        col += ring_col * ring_glow * 1.25;
    }

    let dist_vis = 1.0 / (0.82 + 0.062 * depth);
    let energy = inten * decay * dist_vis * (0.78 + 0.24 * u.burst_energy);
    col *= energy;

    // Perspective pinpoint Gaussian radius (Scanner-Sombre crisp dots + luminous anomaly points)
    var base_r = clamp(5.8 / max(depth, 1.4), 1.15, 2.55);
    if (cls_i == 2) {
        base_r = clamp(base_r * 1.24, 1.45, 3.10);
    } else if (cls_i == 3) {
        base_r = clamp(base_r * 1.32, 1.55, 3.20);
    }

    let dof_fringe = clamp((depth - u.focus_dist) * 0.14, -1.15, 1.15);
    let sigma = max(base_r * 0.44, 0.36);
    let inv_2sig2 = 1.0 / (2.0 * sigma * sigma);
    let quad_half_px = base_r * 2.25 + abs(dof_fringe) + 1.0;

    var corners = array<vec2f, 6>(
        vec2f(-1.0, -1.0),
        vec2f( 1.0, -1.0),
        vec2f( 1.0,  1.0),
        vec2f(-1.0, -1.0),
        vec2f( 1.0,  1.0),
        vec2f(-1.0,  1.0)
    );
    let c = corners[vid % 6u];
    let offset_ndc = vec2f(c.x * quad_half_px * (2.0 / w), c.y * quad_half_px * (2.0 / h));

    out.pos = vec4f(ndc_x + offset_ndc.x, ndc_y + offset_ndc.y, 0.0, 1.0);
    out.local_px = vec2f(c.x * quad_half_px, -c.y * quad_half_px);
    out.col = col;
    out.inv_2sig2 = inv_2sig2;
    out.dof_fringe = dof_fringe;
    return out;
}

@fragment
fn fs_splat(in: SplatOut) -> @location(0) vec4f {
    let fx = in.local_px.x;
    let fy = in.local_px.y;
    let g_g = exp(-(fx * fx + fy * fy) * in.inv_2sig2);
    if (g_g < 0.015) {
        discard;
    }
    let fx_r = fx - in.dof_fringe;
    let fx_b = fx + in.dof_fringe;
    let g_r = exp(-(fx_r * fx_r + fy * fy) * in.inv_2sig2);
    let g_b = exp(-(fx_b * fx_b + fy * fy) * in.inv_2sig2);
    return vec4f(in.col.r * g_r, in.col.g * g_g, in.col.b * g_b, 1.0);
}

// ============================================================================
// RENDER PASS 2: VOLUMETRIC 905NM LASER CONE + HALO + ACES RESOLVE
// ============================================================================
@group(0) @binding(1) var hdr_tex: texture_2d<f32>;

struct ResolveOut {
    @builtin(position) pos: vec4f,
    @location(0) uv: vec2f,
};

@vertex
fn vs_resolve(@builtin(vertex_index) vid: u32) -> ResolveOut {
    var pos = array<vec2f, 3>(
        vec2f(-1.0, -1.0),
        vec2f( 3.0, -1.0),
        vec2f(-1.0,  3.0)
    );
    let p = pos[vid % 3u];
    var out: ResolveOut;
    out.pos = vec4f(p, 0.0, 1.0);
    out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
    return out;
}

fn load_hdr_clamped(px: i32, py: i32, wi: i32, hi: i32) -> vec3f {
    let cx = clamp(px, 0, wi - 1);
    let cy = clamp(py, 0, hi - 1);
    return textureLoad(hdr_tex, vec2<i32>(cx, cy), 0).rgb;
}

@fragment
fn fs_resolve(in: ResolveOut) -> @location(0) vec4f {
    let dims = textureDimensions(hdr_tex);
    let wi = i32(dims.x);
    let hi = i32(dims.y);
    let px = clamp(i32(in.pos.x), 0, wi - 1);
    let py = clamp(i32(in.pos.y), 0, hi - 1);

    // Hue-preserving highlight compression so dense clusters stay saturated cyan/crimson
    let raw_cloud = load_hdr_clamped(px, py, wi, hi);
    let raw_max = max(raw_cloud.r, max(raw_cloud.g, raw_cloud.b));
    let comp_scale = select(1.0, (raw_max / (1.0 + raw_max * 0.55)) / raw_max, raw_max > 1e-4);
    let cloud = raw_cloud * comp_scale;

    // 4-neighbor optical phosphor halo bloom
    let nsum = (
        load_hdr_clamped(px - 1, py, wi, hi) +
        load_hdr_clamped(px + 1, py, wi, hi) +
        load_hdr_clamped(px, py - 1, wi, hi) +
        load_hdr_clamped(px, py + 1, wi, hi)
    ) * 0.25;
    let nmax = max(nsum.r, max(nsum.g, nsum.b));
    let nsc = select(1.0, (nmax / (1.0 + nmax * 0.72)) / nmax, nmax > 1e-4);
    let halo = nsum * nsc * 0.26;

    // Subterranean obsidian abyss backdrop
    let w = max(f32(wi), 1.0);
    let h = max(f32(hi), 1.0);
    let uv = in.uv;
    let aspect = w / h;
    let centered = (uv - 0.5) * vec2f(aspect, 1.0);
    let r2 = dot(centered, centered);
    var bg = mix(vec3f(0.008, 0.015, 0.020), vec3f(0.002, 0.003, 0.005), bl_clamp01(r2 * 1.4));

    // Reconstruct 3D camera ray for volumetric 905nm laser fan curtain & sonar shimmer
    let cy = cos(u.cam_yaw);
    let sy = sin(u.cam_yaw);
    let cp = cos(u.cam_pitch);
    let sp = sin(u.cam_pitch);
    let fwd = vec3f(sy * cp, sp, cy * cp);
    let right = normalize(cross(vec3f(0.0, 1.0, 0.0), fwd));
    let up = cross(fwd, right);

    let tan_half = tan(clamp(u.fov_rad, 0.35, 2.2) * 0.5);
    let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    let view_dir = normalize(fwd + right * (ndc.x * tan_half * aspect) + up * (ndc.y * tan_half));

    let mode = i32(u.sweep_mode + 0.5);
    let pal_id = i32(u.palette_mode + 0.5);
    var beam_col = vec3f(0.18, 0.96, 0.92);
    if (pal_id == 1) {
        beam_col = vec3f(0.20, 1.00, 0.52);
    } else if (pal_id == 2) {
        beam_col = vec3f(1.00, 0.48, 0.16);
    } else if (pal_id == 3) {
        beam_col = vec3f(1.00, 0.22, 0.30);
    }

    var beam = vec3f(0.0);
    if (mode == 0) {
        // Sweeping vertical 905nm laser fan plane
        let fan_yaw = u.cam_yaw + sin(u.sweep_angle) * 0.92;
        let fan_normal = vec3f(cos(fan_yaw), 0.0, -sin(fan_yaw));
        let plane_dist = abs(dot(view_dir, fan_normal));
        let fan_sheet = exp(-plane_dist * plane_dist * 400.0) * 0.18
                      + exp(-plane_dist * plane_dist * 4200.0) * 0.46;
        let v_env = exp(-ndc.y * ndc.y * 1.35);
        beam += beam_col * fan_sheet * v_env;
    } else if (mode == 2 && u.ping_active > 0.02) {
        // Expanding radial 360-deg sonar wave atmospheric shimmer
        let ring_uv = length(centered) - clamp(u.ping_radius * 0.055, 0.02, 0.95);
        let wave = exp(-ring_uv * ring_uv * 260.0) * u.ping_active * 0.34;
        beam += beam_col * wave;
    } else if (mode == 3) {
        // Spiral burst subtle volumetric scatter cone
        let cone = exp(-r2 * 4.2) * (0.07 + 0.14 * u.burst_energy);
        beam += beam_col * cone;
        if (u.ping_active > 0.02) {
            let ring_uv = length(centered) - clamp(u.ping_radius * 0.055, 0.02, 0.95);
            let wave = exp(-ring_uv * ring_uv * 260.0) * u.ping_active * 0.26;
            beam += beam_col * wave;
        }
    }

    // Subtle 3D projected target lock-on diamond around Entity 09-E when pinged or close
    var hud = vec3f(0.0);
    if (u.anomaly_active > 0.5 && (u.ping_active > 0.06 || u.anom_alert > 0.42 || u.breach_mix > 0.1)) {
        let anom_center = vec3f(u.anomaly_x, u.anomaly_y + 1.48, u.anomaly_z);
        let rel_a = anom_center - vec3f(u.cam_x, u.cam_y, u.cam_z);
        let depth_a = dot(rel_a, fwd);
        if (depth_a > 0.8 && depth_a < 22.0) {
            let ax = dot(rel_a, right) / (depth_a * tan_half * aspect);
            let ay = dot(rel_a, up) / (depth_a * tan_half);
            if (abs(ax) < 0.95 && abs(ay) < 0.95) {
                let d_scr = vec2f((ndc.x - ax) * aspect, ndc.y - ay);
                let l1 = abs(d_scr.x) + abs(d_scr.y);
                let rad_d = clamp(0.42 / max(depth_a, 1.8), 0.045, 0.14);
                let diamond = exp(-pow((l1 - rad_d) * 145.0, 2.0));
                let ping_aura = exp(-dot(d_scr, d_scr) / max(rad_d * rad_d * 2.2, 0.002)) * u.ping_active * 0.34;
                let lock_strength = clamp(max(u.ping_active * 0.9, u.anom_alert * 0.65), 0.0, 1.0);
                let lock_col = mix(vec3f(0.24, 0.98, 0.88), vec3f(1.00, 0.18, 0.34), clamp(u.anom_critical * 0.8 + u.breach_mix, 0.0, 1.0));
                hud += lock_col * (diamond * 0.55 * lock_strength + ping_aura);
            }
        }
    }

    // Center optical crosshair (ultra-subtle 905nm alignment ticks)
    let c_abs = abs(centered);
    let ch_h = select(0.0, 1.0, c_abs.y < 0.0014 && c_abs.x > 0.012 && c_abs.x < 0.026);
    let ch_v = select(0.0, 1.0, c_abs.x < 0.0014 && c_abs.y > 0.012 && c_abs.y < 0.026);
    hud += beam_col * max(ch_h, ch_v) * 0.16;

    // Crimson breach edge pulse vignette during Overdrive / Critical proximity
    let edge = clamp(max(abs(ndc.x), abs(ndc.y)) - 0.78, 0.0, 0.22) / 0.22;
    let breach_glow = edge * edge * (0.28 * u.breach_mix + 0.14 * u.anom_critical) * (0.75 + 0.25 * sin(u.time_s * 7.5));
    bg += vec3f(0.85, 0.04, 0.12) * breach_glow;

    // Subtle 905nm optical scanline micro-texture
    let scanline = 0.965 + 0.035 * sin(in.pos.y * 3.14159265);
    var hdr = (bg + beam + cloud * 1.32 + halo + hud) * scanline;
    hdr = max(hdr, vec3f(0.0));

    // Filmic ACES tone mapping + gamma
    let a = hdr * (2.51 * hdr + 0.03);
    let b = hdr * (2.43 * hdr + 0.59) + 0.14;
    var ldr = clamp(a / b, vec3f(0.0), vec3f(1.0));
    ldr = pow(ldr, vec3f(1.0 / 2.2));

    return vec4f(ldr, 1.0);
}
