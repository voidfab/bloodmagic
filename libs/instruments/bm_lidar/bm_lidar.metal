#include <metal_stdlib>
using namespace metal;

#ifndef BM_LIDAR_MSL_INCLUDED
#define BM_LIDAR_MSL_INCLUDED

struct LidarPoint {
    packed_float3 pos;
    float age;
    float intensity;
    float surface_class; // 0=concrete/wall, 1=metal/pipe, 2=biological/anomaly, 3=beacon/artifact
    float normal_z;
    float pad;
};

struct LidarUniforms {
    float width;
    float height;
    float time_s;
    float dt;

    float cam_x;
    float cam_y;
    float cam_z;
    float cam_yaw;

    float cam_pitch;
    float fov_rad;
    float sweep_mode;       // 0=HorizontalFan, 1=VerticalSlice, 2=RadialPing, 3=SpiralBurst
    float palette_mode;     // 0=DepthCyan, 1=ThermalDanger, 2=PhosphorGreen, 3=AnomalyCrimson

    float scene_preset;     // 0=Room, 1=Corridor, 2=PillarHall, 3=AnomalyChamber
    float sweep_angle;
    float ping_radius;
    float ping_active;

    float decay_half_life;
    float ring_head;
    float rays_per_frame;
    float point_budget;

    float scanner_x;
    float scanner_y;
    float scanner_z;
    float clear_flag;

    float anomaly_x;
    float anomaly_y;
    float anomaly_z;
    float anomaly_pose;

    float anomaly_pulse;
    float anomaly_active;
    float burst_energy;
    float focus_dist;
};

static inline float bl_clamp01(float x) {
    return clamp(x, 0.0f, 1.0f);
}

static inline float bl_hash11(uint n) {
    n = (n ^ 61u) ^ (n >> 16u);
    n *= 9u;
    n = n ^ (n >> 4u);
    n *= 0x27d4eb2du;
    n = n ^ (n >> 15u);
    return float(n & 0x00FFFFFFu) * (1.0f / 16777216.0f);
}

static inline float bl_sd_box(float3 p, float3 b) {
    float3 q = abs(p) - b;
    return length(max(q, 0.0f)) + min(max(q.x, max(q.y, q.z)), 0.0f);
}

static inline float bl_sd_capsule(float3 p, float3 a, float3 b, float r) {
    float3 pa = p - a;
    float3 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5f), 0.0f, 1.0f);
    return length(pa - ba * h) - r;
}

static inline float bl_sd_cylinder_y(float3 p, float r, float half_h) {
    float2 d = abs(float2(length(p.xz), p.y)) - float2(r, half_h);
    return min(max(d.x, d.y), 0.0f) + length(max(d, 0.0f));
}

static inline float bl_sd_cylinder_z(float3 p, float r, float half_len) {
    float2 d = abs(float2(length(p.xy), p.z)) - float2(r, half_len);
    return min(max(d.x, d.y), 0.0f) + length(max(d, 0.0f));
}

static inline float bl_sd_cylinder_x(float3 p, float r, float half_len) {
    float2 d = abs(float2(length(p.yz), p.x)) - float2(r, half_len);
    return min(max(d.x, d.y), 0.0f) + length(max(d, 0.0f));
}

static inline float bl_sd_torus_xz(float3 p, float R, float r) {
    float2 q = float2(length(p.xz) - R, p.y);
    return length(q) - r;
}

static inline float bl_smin(float a, float b, float k) {
    float h = clamp(0.5f + 0.5f * (b - a) / k, 0.0f, 1.0f);
    return mix(b, a, h) - k * h * (1.0f - h);
}

// Sculptural 3D subterranean SCP anomaly entity (only revealed when laser rays strike it!)
static inline float bl_sd_anomaly(float3 p, float3 origin, float pose, float pulse, float time_s) {
    float3 q = p - origin;
    // Slight ominous sway and breathing pulse
    float sway = sin(time_s * 1.15f) * 0.045f * (0.4f + 0.6f * pose);
    float breath = 1.0f + 0.035f * sin(time_s * 3.8f) * (0.5f + 0.5f * pulse);
    q.x -= sway * clamp(q.y / 2.4f, 0.0f, 1.0f);

    // Quick bounding sphere reject for fast raymarching
    float bound = length(q - float3(0.0f, 1.38f, 0.0f)) - 2.15f;
    if (bound > 0.35f) return bound;

    // Towering elongated humanoid silhouette (~2.72m tall)
    float lean_z = -0.18f * pose;
    // Pelvis & elongated spine/ribcage
    float d_torso = bl_sd_capsule(q, float3(0.0f, 1.18f, 0.0f), float3(0.0f, 2.02f, lean_z * 0.6f), 0.21f * breath);
    float d_chest = bl_sd_capsule(q, float3(-0.28f, 1.94f, lean_z * 0.65f), float3(0.28f, 1.94f, lean_z * 0.65f), 0.16f);
    d_torso = bl_smin(d_torso, d_chest, 0.12f);

    // Elongated tilted cranium & slender neck
    float head_tilt = 0.08f * sin(time_s * 0.9f) + 0.10f * pose;
    float3 neck_top = float3(head_tilt * 0.35f, 2.34f, lean_z - 0.04f);
    float d_neck = bl_sd_capsule(q, float3(0.0f, 2.04f, lean_z * 0.65f), neck_top, 0.085f);
    float d_head = bl_sd_capsule(q, neck_top + float3(0.0f, 0.02f, -0.02f), neck_top + float3(head_tilt * 0.4f, 0.30f, -0.06f), 0.155f);
    float d_body = bl_smin(d_torso, bl_smin(d_neck, d_head, 0.06f), 0.08f);

    // Unnaturally long articulated gaunt arms (hanging low at pose=0, reaching forward & splayed at pose=1)
    float reach = clamp(pose, 0.0f, 1.0f);
    float3 sh_l = float3(-0.36f, 1.96f, lean_z * 0.55f);
    float3 sh_r = float3( 0.36f, 1.96f, lean_z * 0.55f);
    float3 elb_l = float3(-0.52f - 0.14f * reach, 1.38f + 0.28f * reach, lean_z - 0.36f * reach);
    float3 elb_r = float3( 0.52f + 0.14f * reach, 1.38f + 0.28f * reach, lean_z - 0.36f * reach);
    float3 hand_l = float3(-0.46f - 0.18f * reach, 0.78f + 0.84f * reach, lean_z - 0.84f * reach);
    float3 hand_r = float3( 0.46f + 0.18f * reach, 0.78f + 0.84f * reach, lean_z - 0.84f * reach);

    float d_al = min(bl_sd_capsule(q, sh_l, elb_l, 0.068f), bl_sd_capsule(q, elb_l, hand_l, 0.052f));
    float d_ar = min(bl_sd_capsule(q, sh_r, elb_r, 0.068f), bl_sd_capsule(q, elb_r, hand_r, 0.052f));
    d_body = bl_smin(d_body, min(d_al, d_ar), 0.065f);

    // Tall slender legs firmly planted on chamber floor (subtle stalking stride)
    float stride = 0.22f * reach;
    float3 hip_l = float3(-0.16f, 1.15f, 0.0f);
    float3 hip_r = float3( 0.16f, 1.15f, 0.0f);
    float3 knee_l = float3(-0.18f, 0.58f, -stride * 0.60f);
    float3 knee_r = float3( 0.18f, 0.58f,  stride * 0.45f);
    float3 foot_l = float3(-0.19f, 0.04f, -stride * 0.85f);
    float3 foot_r = float3( 0.19f, 0.04f,  stride * 0.65f);

    float d_ll = min(bl_sd_capsule(q, hip_l, knee_l, 0.095f), bl_sd_capsule(q, knee_l, foot_l, 0.075f));
    float d_lr = min(bl_sd_capsule(q, hip_r, knee_r, 0.095f), bl_sd_capsule(q, knee_r, foot_r, 0.075f));
    d_body = bl_smin(d_body, min(d_ll, d_lr), 0.06f);

    // Subtle organic dorsal rib/tendril ripple along torso
    float rib = sin(q.y * 22.0f + time_s * 2.5f) * 0.012f * pulse;
    return d_body + rib;
}

// Evaluate programmable 3D subterranean architecture + invisible anomaly entity.
// Returns float2(signed_distance, surface_class):
//   0 = concrete/wall, 1 = metal/pipe, 2 = biological/anomaly, 3 = beacon/artifact
static inline float2 bl_map_scene(float3 p, constant LidarUniforms &u) {
    int preset = int(u.scene_preset + 0.5f);
    float d_wall = 1e5f;
    float d_metal = 1e5f;
    float d_beacon = 1e5f;

    if (preset == 0) {
        // 0: Containment Room
        float d_shell = -bl_sd_box(p - float3(0.0f, 2.75f, 0.0f), float3(6.8f, 2.75f, 8.2f));
        float rib_z = fmod(abs(p.z) + 1.5f, 3.0f) - 1.5f;
        float d_rib = bl_sd_box(float3(abs(p.x) - 6.55f, p.y - 2.75f, rib_z), float3(0.32f, 2.75f, 0.24f));
        float d_bench = bl_sd_box(p - float3(0.0f, 0.55f, 4.8f), float3(1.8f, 0.55f, 0.9f));
        d_wall = min(min(d_shell, d_rib), d_bench);

        float d_pipe1 = bl_sd_cylinder_z(p - float3(-5.8f, 4.9f, 0.0f), 0.18f, 8.2f);
        float d_pipe2 = bl_sd_cylinder_z(p - float3( 5.8f, 4.9f, 0.0f), 0.18f, 8.2f);
        d_metal = min(d_pipe1, d_pipe2);
        d_beacon = length(p - float3(0.0f, 1.35f, 4.8f)) - 0.24f;
    } else if (preset == 1) {
        // 1: Subterranean Corridor
        float d_shell = -bl_sd_box(p - float3(0.0f, 2.4f, 0.0f), float3(3.4f, 2.4f, 18.0f));
        float arch_z = fmod(abs(p.z) + 2.0f, 4.0f) - 2.0f;
        float d_arch_side = bl_sd_box(float3(abs(p.x) - 3.15f, p.y - 2.4f, arch_z), float3(0.35f, 2.4f, 0.28f));
        float d_arch_top = bl_sd_box(float3(p.x, p.y - 4.55f, arch_z), float3(3.4f, 0.30f, 0.28f));
        d_wall = min(d_shell, min(d_arch_side, d_arch_top));

        float d_p1 = bl_sd_cylinder_z(p - float3(-2.65f, 4.25f, 0.0f), 0.16f, 18.0f);
        float d_p2 = bl_sd_cylinder_z(p - float3(-2.15f, 4.35f, 0.0f), 0.11f, 18.0f);
        float d_p3 = bl_sd_cylinder_z(p - float3( 2.65f, 4.25f, 0.0f), 0.16f, 18.0f);
        d_metal = min(d_p1, min(d_p2, d_p3));
        d_beacon = length(p - float3(0.0f, 1.4f, 9.5f)) - 0.28f;
    } else if (preset == 2) {
        // 2: Brutalist Concrete Pillar Hall (Hero SCP Sub-Level 04)
        float d_shell = -bl_sd_box(p - float3(0.0f, 3.2f, 0.0f), float3(10.5f, 3.2f, 13.5f));
        // Wall buttresses along left & right walls
        float bw_z = fmod(abs(p.z) + 2.25f, 4.5f) - 2.25f;
        float d_buttress = bl_sd_box(float3(abs(p.x) - 10.15f, p.y - 3.2f, bw_z), float3(0.45f, 3.2f, 0.38f));
        // Floor drainage trench steps + perimeter walkway curb
        float d_curb = bl_sd_box(float3(abs(p.x) - 8.6f, p.y - 0.12f, p.z), float3(1.9f, 0.12f, 13.5f));
        // 8 Monumental fluted concrete pillars (2 rows of 4 at x = +/-3.2, z = -7.5, -2.5, +2.5, +7.5)
        float3 pq = float3(abs(p.x) - 3.25f, p.y - 3.2f, fmod(abs(p.z) + 2.5f, 5.0f) - 2.5f);
        // Limit columns to |z| < 10.2
        float col_clip = max(abs(p.z) - 9.8f, 0.0f);
        float col_body = bl_sd_box(pq, float3(0.62f, 3.2f, 0.62f)) - 0.06f;
        // Fluted vertical architectural grooves on each pillar
        float flute = 0.035f * (sin(pq.x * 16.0f) * sin(pq.z * 16.0f));
        float col_base = bl_sd_box(float3(pq.x, p.y - 0.30f, pq.z), float3(0.84f, 0.30f, 0.84f));
        float col_cap = bl_sd_box(float3(pq.x, p.y - 6.08f, pq.z), float3(0.86f, 0.32f, 0.86f));
        float d_pillars = max(min(min(col_body + flute, col_base), col_cap), col_clip);

        // Far containment blast door recess at z = +13.1
        float d_door_frame = bl_sd_box(p - float3(0.0f, 2.2f, 13.15f), float3(2.8f, 2.2f, 0.40f));
        float d_door_cut = bl_sd_box(p - float3(0.0f, 2.0f, 12.95f), float3(2.1f, 2.0f, 0.55f));
        float d_door = max(d_door_frame, -d_door_cut);

        // Central subterranean instrumentation plinth
        float d_plinth = bl_sd_cylinder_y(p - float3(0.0f, 0.24f, 3.2f), 1.35f, 0.24f);

        d_wall = min(min(d_shell, d_buttress), min(min(d_curb, d_pillars), min(d_door, d_plinth)));

        // Overhead steel I-beam cross-trusses & twin coolant conduits
        float beam_z = fmod(abs(p.z) + 2.5f, 5.0f) - 2.5f;
        float d_truss = bl_sd_box(float3(p.x, p.y - 5.95f, beam_z), float3(10.4f, 0.22f, 0.18f));
        float d_p_l1 = bl_sd_cylinder_z(p - float3(-6.2f, 5.45f, 0.0f), 0.20f, 13.4f);
        float d_p_l2 = bl_sd_cylinder_z(p - float3(-5.55f, 5.55f, 0.0f), 0.13f, 13.4f);
        float d_p_r1 = bl_sd_cylinder_z(p - float3( 6.2f, 5.45f, 0.0f), 0.20f, 13.4f);
        float d_p_r2 = bl_sd_cylinder_z(p - float3( 5.55f, 5.55f, 0.0f), 0.13f, 13.4f);
        // Hanging overhead containment ring above central plinth
        float d_ring = bl_sd_torus_xz(p - float3(0.0f, 4.95f, 3.2f), 2.1f, 0.14f);
        d_metal = min(min(d_truss, d_ring), min(min(d_p_l1, d_p_l2), min(d_p_r1, d_p_r2)));

        // Calibration beacons on plinth and pillar brackets
        float d_b0 = length(p - float3(0.0f, 0.72f, 3.2f)) - 0.20f;
        float d_b1 = length(p - float3(-2.55f, 2.25f, 2.5f)) - 0.14f;
        float d_b2 = length(p - float3( 2.55f, 2.25f, 2.5f)) - 0.14f;
        d_beacon = min(d_b0, min(d_b1, d_b2));
    } else {
        // 3: Anomaly Rotunda Chamber
        float d_rot = -bl_sd_cylinder_y(p - float3(0.0f, 3.4f, 0.0f), 10.6f, 3.4f);
        // 6 radial monolithic columns at radius 5.4m
        float ang = atan2(p.z, p.x);
        float sector = 6.2831853f / 6.0f;
        float a_loc = fmod(ang + 3.14159265f + 0.5f * sector, sector) - 0.5f * sector;
        float r_xz = length(p.xz);
        float3 rp = float3(cos(a_loc) * r_xz - 5.4f, p.y - 3.4f, sin(a_loc) * r_xz);
        float d_col = bl_sd_box(rp, float3(0.58f, 3.4f, 0.58f)) - 0.05f;
        float d_step = bl_sd_cylinder_y(p - float3(0.0f, 0.22f, 0.0f), 2.6f, 0.22f);
        d_wall = min(d_rot, min(d_col, d_step));

        float d_ring1 = bl_sd_torus_xz(p - float3(0.0f, 5.2f, 0.0f), 3.6f, 0.16f);
        float d_ring2 = bl_sd_torus_xz(p - float3(0.0f, 5.8f, 0.0f), 6.2f, 0.18f);
        float d_conduit = bl_sd_cylinder_x(p - float3(0.0f, 6.1f, 0.0f), 0.16f, 10.4f);
        d_metal = min(min(d_ring1, d_ring2), d_conduit);
        d_beacon = length(p - float3(0.0f, 0.65f, 0.0f)) - 0.24f;
    }

    float best_d = d_wall;
    float best_cls = 0.0f;
    if (d_metal < best_d) {
        best_d = d_metal;
        best_cls = 1.0f;
    }
    if (d_beacon < best_d) {
        best_d = d_beacon;
        best_cls = 3.0f;
    }

    if (u.anomaly_active > 0.5f) {
        float d_anom = bl_sd_anomaly(p, float3(u.anomaly_x, u.anomaly_y, u.anomaly_z), u.anomaly_pose, u.anomaly_pulse, u.time_s);
        if (d_anom < best_d) {
            best_d = d_anom;
            best_cls = 2.0f;
        }
    }

    return float2(best_d, best_cls);
}

static inline float3 bl_calc_normal(float3 p, constant LidarUniforms &u) {
    const float e = 0.012f;
    float dx = bl_map_scene(p + float3(e, 0.0f, 0.0f), u).x - bl_map_scene(p - float3(e, 0.0f, 0.0f), u).x;
    float dy = bl_map_scene(p + float3(0.0f, e, 0.0f), u).x - bl_map_scene(p - float3(0.0f, e, 0.0f), u).x;
    float dz = bl_map_scene(p + float3(0.0f, 0.0f, e), u).x - bl_map_scene(p - float3(0.0f, 0.0f, e), u).x;
    return normalize(float3(dx, dy, dz) + float3(1e-6f));
}

// ============================================================================
// PASS 1: CLEAR ATOMIC SPLAT BUFFER (2D: width x height)
// ============================================================================
kernel void lidar_clear_splat(
    constant LidarUniforms &u [[buffer(0)]],
    device uint4 *splat_buf [[buffer(1)]],
    uint2 gid [[thread_position_in_grid]]
) {
    uint w = uint(u.width);
    uint h = uint(u.height);
    if (gid.x >= w || gid.y >= h) return;
    splat_buf[gid.y * w + gid.x] = uint4(0u, 0u, 0u, 0x00FFFFFFu);
}

// ============================================================================
// PASS 2: AGE EXISTING RING BUFFER POINTS (1D: 65536)
// ============================================================================
kernel void lidar_age_points(
    constant LidarUniforms &u [[buffer(0)]],
    device LidarPoint *points [[buffer(1)]],
    uint gid [[thread_position_in_grid]]
) {
    uint budget = min(uint(u.point_budget), 65536u);
    if (gid >= budget) return;

    if (u.clear_flag > 0.5f) {
        points[gid].intensity = 0.0f;
        points[gid].age = 999.0f;
        return;
    }

    float inten = points[gid].intensity;
    if (inten <= 0.0005f) return;

    float next_age = points[gid].age + max(u.dt, 0.0f);
    points[gid].age = next_age;
    // Retire ancient points past 6 half-lives
    if (next_age > max(u.decay_half_life, 1.0f) * 6.5f) {
        points[gid].intensity = 0.0f;
    }
}

// ============================================================================
// PASS 3: VOLUMETRIC LIDAR LASER SWEEP / PING RAYMARCHER (1D: rays_per_frame)
// ============================================================================
kernel void lidar_scan_sweep(
    constant LidarUniforms &u [[buffer(0)]],
    device LidarPoint *points [[buffer(1)]],
    uint gid [[thread_position_in_grid]]
) {
    uint n_rays = uint(u.rays_per_frame);
    if (gid >= n_rays) return;

    uint budget = max(min(uint(u.point_budget), 65536u), 1u);
    uint frame_salt = uint(u.ring_head) + gid * 131u + uint(u.time_s * 997.0f);
    float r0 = bl_hash11(frame_salt);
    float r1 = bl_hash11(frame_salt ^ 0xA53C9E17u);

    float frac = (float(gid) + r0) / max(float(n_rays), 1.0f);
    int mode = int(u.sweep_mode + 0.5f);

    float3 ro = float3(u.scanner_x, u.scanner_y, u.scanner_z);
    float3 rd;

    if (mode == 0) {
        // HorizontalFan: sweeping vertical laser fan oscillating smoothly across the chamber
        float yaw_center = u.cam_yaw + sin(u.sweep_angle) * 0.88f;
        float yaw_jit = (r0 - 0.5f) * 0.065f;
        float pitch_fan = mix(-0.58f, 0.54f, frac) + (r1 - 0.5f) * 0.014f;
        float cy = cos(yaw_center + yaw_jit);
        float sy = sin(yaw_center + yaw_jit);
        float cp = cos(pitch_fan);
        float sp = sin(pitch_fan);
        rd = normalize(float3(sy * cp, sp, cy * cp));
    } else if (mode == 1) {
        // VerticalSlice: sweeping horizontal sheet tilting up & down
        float pitch_center = sin(u.sweep_angle * 1.15f) * 0.56f;
        float pitch_jit = (r0 - 0.5f) * 0.045f;
        float yaw_fan = u.cam_yaw + mix(-0.98f, 0.98f, frac) + (r1 - 0.5f) * 0.015f;
        float cy = cos(yaw_fan);
        float sy = sin(yaw_fan);
        float cp = cos(pitch_center + pitch_jit);
        float sp = sin(pitch_center + pitch_jit);
        rd = normalize(float3(sy * cp, sp, cy * cp));
    } else if (mode == 2) {
        // RadialPing: 360-degree omnidirectional acoustic/LIDAR pulse wave
        float golden = 2.39996323f;
        float y_dir = mix(-0.55f, 0.62f, frac);
        float r_hor = sqrt(max(0.0f, 1.0f - y_dir * y_dir));
        float theta = float(gid) * golden + u.sweep_angle * 3.1f + r0 * 0.35f;
        rd = normalize(float3(cos(theta) * r_hor, y_dir, sin(theta) * r_hor));
    } else {
        // SpiralBurst: dense high-coverage chamber saturation burst (biased toward forward hemisphere)
        float golden = 2.39996323f;
        float y_dir = mix(-0.62f, 0.66f, frac);
        float r_hor = sqrt(max(0.0f, 1.0f - y_dir * y_dir));
        float theta = float(gid) * golden + u.sweep_angle * 5.3f + r1 * 0.18f;
        float3 sphere_dir = float3(cos(theta) * r_hor, y_dir, sin(theta) * r_hor);
        float3 cam_fwd = float3(sin(u.cam_yaw), 0.0f, cos(u.cam_yaw));
        // 65% forward hemisphere density, 35% full 360 chamber fill
        if ((gid & 3u) != 0u && dot(sphere_dir, cam_fwd) < -0.15f) {
            sphere_dir.xz = -sphere_dir.xz;
        }
        rd = normalize(sphere_dir);
    }

    // Raymarch SDF environment + invisible anomaly entity
    float t = 0.25f;
    float max_t = 28.0f;
    float hit_cls = -1.0f;
    float3 hit_p = ro;

    for (int step = 0; step < 68; step++) {
        float3 p = ro + rd * t;
        float2 res = bl_map_scene(p, u);
        if (res.x < 0.018f) {
            hit_p = p;
            hit_cls = res.y;
            break;
        }
        t += max(res.x * 0.85f, 0.025f);
        if (t > max_t) break;
    }

    uint slot = (uint(u.ring_head) + gid) % budget;
    if (hit_cls < 0.0f) {
        return;
    }

    float3 nrm = bl_calc_normal(hit_p, u);
    float ndotl = abs(dot(nrm, -rd));
    float dist_atten = 1.0f / (1.0f + 0.018f * t * t);
    float base_inten = clamp((0.42f + 0.68f * ndotl) * (0.45f + 0.55f * dist_atten), 0.18f, 1.35f);
    if (hit_cls > 1.5f && hit_cls < 2.5f) {
        // Biological/anomaly returns burn intensely into the phosphor buffer
        base_inten = clamp(base_inten * 1.48f, 0.72f, 1.65f);
    } else if (hit_cls > 2.5f) {
        // Calibration beacon retro-reflector return
        base_inten = 1.55f;
    }

    LidarPoint pt;
    pt.pos = hit_p;
    pt.age = 0.0f;
    pt.intensity = base_inten;
    pt.surface_class = hit_cls;
    pt.normal_z = nrm.y;
    pt.pad = t;
    points[slot] = pt;
}

static inline float3 bl_palette_color(float dist_norm, float surface_class, int palette_id, float pulse, float time_s, float normal_y) {
    int cls = int(surface_class + 0.5f);

    // Surface class 2: Invisible SCP Anomaly -> unmistakable eerie pulsing crimson/magenta in ALL palettes!
    if (cls == 2) {
        float beat = 0.82f + 0.18f * sin(time_s * 6.5f + dist_norm * 8.0f);
        float3 crimson = float3(1.00f, 0.05f, 0.16f);
        float3 magenta = float3(0.96f, 0.12f, 0.44f);
        return mix(crimson, magenta, 0.22f + 0.36f * pulse) * (1.05f * beat);
    }

    // Surface class 3: Calibration Beacon / Artifact -> crisp warm amber-gold glint
    if (cls == 3) {
        float blink = 0.85f + 0.15f * sin(time_s * 4.5f);
        return float3(1.00f, 0.76f, 0.24f) * (1.35f * blink);
    }

    // Surface class 1: Metal conduits & overhead rings -> cool silver-cyan / specular highlight
    if (cls == 1) {
        if (palette_id == 1) return float3(0.95f, 0.86f, 0.68f) * 1.05f;
        if (palette_id == 2) return float3(0.62f, 1.00f, 0.82f) * 1.02f;
        if (palette_id == 3) return float3(1.00f, 0.68f, 0.42f) * 1.02f;
        return float3(0.72f, 0.94f, 1.00f) * 1.08f;
    }

    // Surface class 0: Concrete walls, fluted pillars, floors (distance-graded phosphor ramp)
    float d = bl_clamp01(dist_norm);
    float3 col;
    if (palette_id == 0) {
        // DepthCyan: Near = luminous phosphor emerald, Mid = crisp cyan-teal, Far = deep electric cobalt
        float3 near_c = float3(0.16f, 0.96f, 0.72f);
        float3 mid_c  = float3(0.05f, 0.68f, 0.94f);
        float3 far_c  = float3(0.09f, 0.24f, 0.82f);
        col = (d < 0.42f) ? mix(near_c, mid_c, d / 0.42f) : mix(mid_c, far_c, (d - 0.42f) / 0.58f);
    } else if (palette_id == 1) {
        // ThermalDanger: Near = hot ivory-amber, Mid = fiery orange, Far = deep plum-violet
        float3 near_c = float3(1.00f, 0.90f, 0.42f);
        float3 mid_c  = float3(1.00f, 0.36f, 0.10f);
        float3 far_c  = float3(0.42f, 0.10f, 0.58f);
        col = (d < 0.48f) ? mix(near_c, mid_c, d / 0.48f) : mix(mid_c, far_c, (d - 0.48f) / 0.52f);
    } else if (palette_id == 2) {
        // PhosphorGreen: Military P31 LIDAR phosphor emerald -> pine -> deep jade
        float3 near_c = float3(0.46f, 1.00f, 0.64f);
        float3 mid_c  = float3(0.10f, 0.86f, 0.44f);
        float3 far_c  = float3(0.04f, 0.34f, 0.22f);
        col = (d < 0.50f) ? mix(near_c, mid_c, d / 0.50f) : mix(mid_c, far_c, (d - 0.50f) / 0.50f);
    } else {
        // AnomalyCrimson: High-alert crimson/amber subterranean telemetry
        float3 near_c = float3(1.00f, 0.54f, 0.22f);
        float3 mid_c  = float3(0.86f, 0.14f, 0.20f);
        float3 far_c  = float3(0.32f, 0.05f, 0.16f);
        col = (d < 0.45f) ? mix(near_c, mid_c, d / 0.45f) : mix(mid_c, far_c, (d - 0.45f) / 0.55f);
    }

    // Subtle architectural floor/ceiling shading cue from surface normal Y
    float arch_shade = (abs(normal_y) > 0.7f) ? 0.78f : 1.08f;
    return col * arch_shade;
}

// ============================================================================
// PASS 4: 3D PERSPECTIVE PROJECTION & GAUSSIAN CHROMATIC SPLATTER (1D: 65536)
// ============================================================================
kernel void lidar_project_splat(
    constant LidarUniforms &u [[buffer(0)]],
    device const LidarPoint *points [[buffer(1)]],
    device atomic_uint *splat_atomic [[buffer(2)]],
    uint gid [[thread_position_in_grid]]
) {
    uint budget = min(uint(u.point_budget), 65536u);
    if (gid >= budget) return;

    LidarPoint pt = points[gid];
    if (pt.intensity <= 0.001f) return;

    float half_life = max(u.decay_half_life, 0.5f);
    float decay = exp(-pt.age * 0.693147f / half_life);
    if (decay <= 0.015f) return;

    // Build orthonormal 3D camera basis (yaw, pitch)
    float cy = cos(u.cam_yaw);
    float sy = sin(u.cam_yaw);
    float cp = cos(u.cam_pitch);
    float sp = sin(u.cam_pitch);

    float3 cam_pos = float3(u.cam_x, u.cam_y, u.cam_z);
    float3 fwd = float3(sy * cp, sp, cy * cp);
    float3 right = normalize(cross(float3(0.0f, 1.0f, 0.0f), fwd));
    float3 up = cross(fwd, right);

    float3 p3 = float3(pt.pos);
    float3 rel = p3 - cam_pos;
    float depth = dot(rel, fwd);
    if (depth < 0.25f || depth > 34.0f) return;

    float w = u.width;
    float h = u.height;
    float aspect = w / max(h, 1.0f);
    float tan_half = tan(clamp(u.fov_rad, 0.35f, 2.2f) * 0.5f);

    float ndc_x = dot(rel, right) / (depth * tan_half * aspect);
    float ndc_y = dot(rel, up) / (depth * tan_half);
    if (abs(ndc_x) > 1.05f || abs(ndc_y) > 1.05f) return;

    float sx = (0.5f + 0.5f * ndc_x) * w;
    float sy_px = (0.5f - 0.5f * ndc_y) * h;

    // Compute color by palette, surface class, fresh laser strike flash, and sonar ping ring!
    int pal_id = int(u.palette_mode + 0.5f);
    float dist_norm = clamp((depth - 1.2f) / 17.0f, 0.0f, 1.0f);
    float3 col = bl_palette_color(dist_norm, pt.surface_class, pal_id, u.anomaly_pulse, u.time_s, pt.normal_z);

    // Fresh strike incandescent phosphor bloom (first 0.30s after laser hit)
    float fresh = exp(-pt.age * 8.5f);
    col = mix(col, col * 1.42f + float3(0.12f, 0.14f, 0.16f), fresh * 0.48f);

    // Sweeping 3D radial sonar ping-ring highlight!
    if (u.ping_active > 0.01f) {
        float d_scan = length(p3 - float3(u.scanner_x, u.scanner_y, u.scanner_z));
        float ring_diff = d_scan - u.ping_radius;
        float ring_glow = exp(-(ring_diff * ring_diff) * 2.6f) * u.ping_active;
        float3 ring_col = (int(pt.surface_class + 0.5f) == 2)
            ? float3(1.00f, 0.08f, 0.28f)
            : float3(0.26f, 1.00f, 0.90f);
        col += ring_col * ring_glow * 1.15f;
    }

    // Distance-attenuated brightness + decay
    float dist_vis = 1.0f / (0.85f + 0.065f * depth);
    float energy = pt.intensity * decay * dist_vis * (0.72f + 0.22f * u.burst_energy);
    col *= energy;

    // Perspective Gaussian splat radius (crisp Scanner-Sombre pinpoint dots with clean negative space)
    float base_r = clamp(5.2f / max(depth, 1.5f), 0.95f, 2.25f);
    if (int(pt.surface_class + 0.5f) == 2) {
        base_r = clamp(base_r * 1.18f, 1.25f, 2.65f);
    }
    int rad = int(ceil(base_r));
    int cx = int(floor(sx));
    int cy_i = int(floor(sy_px));
    int wi = int(w);
    int hi = int(h);

    // Subtle chromatic depth-of-field fringe offset in X
    float dof_fringe = clamp((depth - u.focus_dist) * 0.14f, -1.1f, 1.1f);
    uint depth_q = uint(clamp(depth * 4096.0f, 1.0f, 16777214.0f));
    float inv_2sig2 = 1.0f / max(2.0f * (base_r * 0.42f) * (base_r * 0.42f), 0.14f);

    for (int dy = -rad; dy <= rad; dy++) {
        int py = cy_i + dy;
        if (py < 0 || py >= hi) continue;
        float fy = (float(py) + 0.5f) - sy_px;
        for (int dx = -rad; dx <= rad; dx++) {
            int px = cx + dx;
            if (px < 0 || px >= wi) continue;
            float fx = (float(px) + 0.5f) - sx;

            float g_g = exp(-(fx * fx + fy * fy) * inv_2sig2);
            if (g_g < 0.025f) continue;

            // Chromatic R/B slight horizontal shift for optical DoF telemetry feel
            float fx_r = fx - dof_fringe;
            float fx_b = fx + dof_fringe;
            float g_r = exp(-(fx_r * fx_r + fy * fy) * inv_2sig2);
            float g_b = exp(-(fx_b * fx_b + fy * fy) * inv_2sig2);

            uint idx4 = uint(py * wi + px) * 4u;
            uint ir = uint(clamp(col.r * g_r * 512.0f, 0.0f, 65535.0f));
            uint ig = uint(clamp(col.g * g_g * 512.0f, 0.0f, 65535.0f));
            uint ib = uint(clamp(col.b * g_b * 512.0f, 0.0f, 65535.0f));

            if (ir > 0u) atomic_fetch_add_explicit(&splat_atomic[idx4 + 0u], ir, memory_order_relaxed);
            if (ig > 0u) atomic_fetch_add_explicit(&splat_atomic[idx4 + 1u], ig, memory_order_relaxed);
            if (ib > 0u) atomic_fetch_add_explicit(&splat_atomic[idx4 + 2u], ib, memory_order_relaxed);
            if (g_g > 0.35f) {
                atomic_fetch_min_explicit(&splat_atomic[idx4 + 3u], depth_q, memory_order_relaxed);
            }
        }
    }
}

// ============================================================================
// PASS 5: VOLUMETRIC LASER CONE + ACES RESOLVE TO BGRA (2D: width x height)
// ============================================================================
kernel void lidar_resolve_frame(
    constant LidarUniforms &u [[buffer(0)]],
    device const uint4 *splat_buf [[buffer(1)]],
    device uchar4 *out_bgra [[buffer(2)]],
    uint2 gid [[thread_position_in_grid]]
) {
    uint w = uint(u.width);
    uint h = uint(u.height);
    if (gid.x >= w || gid.y >= h) return;

    uint idx = gid.y * w + gid.x;
    uint4 acc = splat_buf[idx];

    // Reconstruct HDR point-cloud radiance with hue-preserving soft highlight compression
    // so dense clusters stay richly saturated crimson/emerald/cyan instead of clipping white!
    float3 raw_cloud = float3(float(acc.x), float(acc.y), float(acc.z)) * (1.0f / 512.0f);
    float raw_max = max(raw_cloud.r, max(raw_cloud.g, raw_cloud.b));
    float comp_scale = (raw_max > 1e-4f) ? ((raw_max / (1.0f + raw_max * 0.55f)) / raw_max) : 1.0f;
    float3 cloud = raw_cloud * comp_scale;

    float3 halo = float3(0.0f);
    if (gid.x > 0u && gid.x + 1u < w && gid.y > 0u && gid.y + 1u < h) {
        uint4 l = splat_buf[idx - 1u];
        uint4 r = splat_buf[idx + 1u];
        uint4 t = splat_buf[idx - w];
        uint4 b = splat_buf[idx + w];
        float3 nsum = float3(
            float(l.x + r.x + t.x + b.x),
            float(l.y + r.y + t.y + b.y),
            float(l.z + r.z + t.z + b.z)
        ) * (0.25f / 512.0f);
        float nmax = max(nsum.r, max(nsum.g, nsum.b));
        float nsc = (nmax > 1e-4f) ? ((nmax / (1.0f + nmax * 0.75f)) / nmax) : 1.0f;
        halo = nsum * nsc * 0.22f;
    }

    // Subterranean obsidian abyss backdrop with subtle radial optical falloff
    float2 uv = (float2(gid) + 0.5f) / float2(u.width, u.height);
    float2 centered = (uv - 0.5f) * float2(u.width / max(u.height, 1.0f), 1.0f);
    float r2 = dot(centered, centered);
    float3 bg = mix(float3(0.008f, 0.014f, 0.018f), float3(0.002f, 0.003f, 0.005f), bl_clamp01(r2 * 1.4f));

    // Volumetric 3D laser-origin scan beam cone & sweeping fan curtain!
    float cy = cos(u.cam_yaw);
    float sy = sin(u.cam_yaw);
    float cp = cos(u.cam_pitch);
    float sp = sin(u.cam_pitch);
    float3 fwd = float3(sy * cp, sp, cy * cp);
    float3 right = normalize(cross(float3(0.0f, 1.0f, 0.0f), fwd));
    float3 up = cross(fwd, right);

    float aspect = u.width / max(u.height, 1.0f);
    float tan_half = tan(clamp(u.fov_rad, 0.35f, 2.2f) * 0.5f);
    float2 ndc = float2(uv.x * 2.0f - 1.0f, 1.0f - uv.y * 2.0f);
    float3 view_dir = normalize(fwd + right * (ndc.x * tan_half * aspect) + up * (ndc.y * tan_half));

    int mode = int(u.sweep_mode + 0.5f);
    int pal_id = int(u.palette_mode + 0.5f);
    float3 beam_col = (pal_id == 1) ? float3(1.00f, 0.45f, 0.16f)
                    : (pal_id == 2) ? float3(0.20f, 1.00f, 0.52f)
                    : (pal_id == 3) ? float3(1.00f, 0.22f, 0.30f)
                    : float3(0.18f, 0.96f, 0.92f);

    float3 beam = float3(0.0f);
    if (mode == 0) {
        // Vertical sweeping laser fan plane aligned to active yaw angle
        float fan_yaw = u.cam_yaw + sin(u.sweep_angle) * 0.88f;
        float3 fan_normal = float3(cos(fan_yaw), 0.0f, -sin(fan_yaw));
        float plane_dist = abs(dot(view_dir, fan_normal));
        float fan_sheet = exp(-plane_dist * plane_dist * 420.0f) * 0.16f
                        + exp(-plane_dist * plane_dist * 4200.0f) * 0.42f;
        // Soft dust cone attenuation toward top/bottom edges
        float v_env = exp(-ndc.y * ndc.y * 1.4f);
        beam += beam_col * fan_sheet * v_env;
    } else if (mode == 1) {
        // Horizontal sweeping slice plane aligned to active pitch angle
        float slice_pitch = sin(u.sweep_angle * 1.15f) * 0.56f;
        float3 slice_dir = float3(sin(u.cam_yaw) * cos(slice_pitch), sin(slice_pitch), cos(u.cam_yaw) * cos(slice_pitch));
        float3 slice_nrm = normalize(cross(right, slice_dir));
        float plane_dist = abs(dot(view_dir, slice_nrm));
        float slice_sheet = exp(-plane_dist * plane_dist * 450.0f) * 0.16f
                          + exp(-plane_dist * plane_dist * 4400.0f) * 0.42f;
        beam += beam_col * slice_sheet * exp(-ndc.x * ndc.x * 1.1f);
    } else if (mode == 2 && u.ping_active > 0.02f) {
        // Expanding radial sonar wave atmospheric shimmer
        float ring_uv = length(centered) - clamp(u.ping_radius * 0.055f, 0.02f, 0.95f);
        float wave = exp(-ring_uv * ring_uv * 280.0f) * u.ping_active * 0.28f;
        beam += beam_col * wave;
    } else if (mode == 3) {
        // Spiral burst subtle volumetric scatter cone
        float cone = exp(-r2 * 4.5f) * (0.06f + 0.12f * u.burst_energy);
        beam += beam_col * cone;
    }

    // Subtle 905nm optical scanline micro-texture
    float scanline = 0.96f + 0.04f * sin(float(gid.y) * 3.14159265f);
    float3 hdr = (bg + beam + cloud * 1.28f + halo) * scanline;

    // Filmic ACES tone mapping so glowing anomaly cores & bright laser hits bloom without ugly clipping
    hdr = max(hdr, 0.0f);
    float3 a = hdr * (2.51f * hdr + 0.03f);
    float3 b = hdr * (2.43f * hdr + 0.59f) + 0.14f;
    float3 ldr = clamp(a / b, 0.0f, 1.0f);
    ldr = pow(ldr, float3(1.0f / 2.2f));

    uchar cr = uchar(ldr.r * 255.0f + 0.5f);
    uchar cg = uchar(ldr.g * 255.0f + 0.5f);
    uchar cb = uchar(ldr.b * 255.0f + 0.5f);
    out_bgra[idx] = uchar4(cb, cg, cr, 255u);
}

#endif // BM_LIDAR_MSL_INCLUDED
