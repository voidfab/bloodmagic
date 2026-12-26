// SPDX-License-Identifier: MIT
export const FULL_VS = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const SCENE_FS = `#version 300 es
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform int   uStage;
uniform vec2  uSculpt;
uniform vec3  uCamPos;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform vec3  uCamFwd;
uniform float uFov;

uniform vec4 uIpmPath[16];
uniform vec4 uIpmWall[4];
uniform vec4 uConeGeom[4];
uniform vec4 uConeTraj[16];
uniform vec4 uMipVerts[4];
uniform vec4 uMipPlanes[8];
uniform vec4 uMipLattice[27];
uniform vec4 uFlowNodes[8];
uniform vec4 uFlowEdges[14];
uniform vec4 uFlowAssign[4];

out vec4 fragColor;

const float PI = 3.14159265359;

vec3 iridescence(float t) {
  return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.00, 0.28, 0.62)));
}

// Closest point on segment ab to ray (ro, rd): returns vec3(dist, rayT, segT)
vec3 raySegDist(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 u = rd;
  vec3 v = b - a;
  vec3 w = ro - a;
  float a0 = dot(u, u);
  float b0 = dot(u, v);
  float c0 = dot(v, v);
  float d0 = dot(u, w);
  float e0 = dot(v, w);
  float D = max(a0 * c0 - b0 * b0, 1e-6);
  float sc = max(0.0, (b0 * e0 - c0 * d0) / D);
  float tc = clamp((a0 * e0 - b0 * d0) / D, 0.0, 1.0);
  // Re-project sc onto clamped segment point for exact distance
  vec3 q = a + v * tc;
  sc = max(0.0, dot(q - ro, rd));
  float dist = length((ro + rd * sc) - q);
  return vec3(dist, sc, tc);
}

vec2 segDist(vec3 p, vec3 a, vec3 b) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdOcta(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float sdLorentzShell(vec3 p, float height, float wall) {
  vec3 q = p - vec3(0.0, -0.58, 0.0);
  float r = length(q.xz);
  float dSurf = abs((r - q.y) * 0.70710678) - wall;
  float dLim = max(q.y - height, -q.y - 0.008);
  return max(dSurf, dLim);
}

vec3 studioEnv(vec3 rd, int stage) {
  float y = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(vec3(0.015, 0.020, 0.032), vec3(0.028, 0.039, 0.064), smoothstep(0.0, 0.88, y));
  vec3 tint = stage == 0 ? vec3(0.13, 0.07, 0.22)
            : stage == 1 ? vec3(0.03, 0.13, 0.22)
            : stage == 2 ? vec3(0.12, 0.06, 0.22)
                         : vec3(0.03, 0.14, 0.14);
  float horizon = exp(-abs(rd.y + 0.06) * 5.0);
  vec3 keyDir = normalize(vec3(0.52, 0.72, 0.44));
  vec3 rimDir = normalize(vec3(-0.74, 0.34, -0.56));
  float keyHalo = pow(max(dot(rd, keyDir), 0.0), 12.0) * 0.12;
  float rimHalo = pow(max(dot(rd, rimDir), 0.0), 9.0) * 0.10;
  return base + tint * horizon * 0.40 + vec3(0.95, 0.78, 0.55) * keyHalo + vec3(0.36, 0.78, 1.0) * rimHalo;
}

// =========================================================================
// STAGE SDFs (solid & crystal bodies; glass planes are layered analytically!)
// =========================================================================
vec2 mapStage0(vec3 p) {
  // Sculpted translucent quadratic energy bowl (open top chalice of iso-energy contours)
  vec3 c = uIpmWall[2].xyz;
  vec3 d = p - c;
  float qVal = 0.5 * (2.2 * d.x * d.x + 1.45 * d.y * d.y + 2.55 * d.z * d.z);
  float dBowl = (sqrt(qVal + 0.001) - 1.18) * 0.62;
  dBowl = max(abs(dBowl) - 0.014, p.y - 0.58);

  // Inner harmonic contour shell (smaller nested bowl)
  float dBowlIn = (sqrt(qVal + 0.001) - 0.68) * 0.62;
  dBowlIn = max(abs(dBowlIn) - 0.010, p.y - 0.42);

  // Optimal singularity pearl pressed flush on hyperplane
  vec3 optP = uIpmPath[15].xyz;
  float dOpt = length(p - optP) - 0.075;

  // Path iterate beads (every 2nd iterate along Mehrotra trajectory)
  float dBeads = 1e5;
  for (int i = 0; i < 14; i += 2) {
    float r = mix(0.044, 0.026, float(i) / 14.0);
    dBeads = min(dBeads, length(p - uIpmPath[i].xyz) - r);
  }

  vec2 res = vec2(dBowl, 3.0);
  if (dBowlIn < res.x) res = vec2(dBowlIn, 3.5);
  if (dBeads < res.x) res = vec2(dBeads, 4.5);
  if (dOpt < res.x) res = vec2(dOpt, 4.0);
  return res;
}

vec2 mapStage1(vec3 p) {
  float dCone = sdLorentzShell(p, 1.62, 0.015);
  vec3 qm = vec3(p.x, -p.y - 1.16, p.z);
  float dPolar = sdLorentzShell(qm, 0.72, 0.011);

  vec3 apex = vec3(0.0, -0.58, 0.0);
  vec3 qPos = uConeGeom[0].xyz + apex;
  float dQuery = length(p - qPos) - 0.105;

  vec3 pPos = uConeGeom[1].xyz + apex;
  float dProj = length(p - pPos) - 0.062;

  vec3 rPos = uConeGeom[2].xyz + apex;
  float dPolP = length(p - rPos) - 0.056;

  vec3 aPos = uConeGeom[3].xyz + apex;
  float dAdmm = sdOcta(p - aPos, 0.095);

  vec2 res = vec2(dCone, 10.0);
  if (dPolar < res.x) res = vec2(dPolar, 11.0);
  if (dQuery < res.x) res = vec2(dQuery, 12.0);
  if (dProj < res.x) res = vec2(dProj, 13.0);
  if (dPolP < res.x) res = vec2(dPolP, 14.0);
  if (dAdmm < res.x) res = vec2(dAdmm, 15.0);
  return res;
}

float sdPolytope(vec3 p) {
  float d = sdBox(p, vec3(1.01));
  for (int i = 0; i < 4; i++) {
    vec4 pl = uMipPlanes[i];
    d = max(d, dot(p, pl.xyz) - pl.w);
  }
  return d - 0.012;
}

vec2 mapStage2(vec3 p) {
  float dPoly = sdPolytope(p);
  vec3 ipPos = uMipVerts[1].xyz;
  float dIp = sdOcta(p - ipPos, 0.145);

  vec3 lpPos = uMipVerts[0].xyz;
  float dLp = length(p - lpPos) - 0.076;

  float dLat = 1e5;
  for (int i = 0; i < 27; i++) {
    vec4 lp = uMipLattice[i];
    if (lp.w > 0.5 && lp.w < 2.5) {
      dLat = min(dLat, length(p - lp.xyz) - 0.052);
    }
  }

  vec2 res = vec2(dPoly, 20.0);
  if (dIp < res.x) res = vec2(dIp, 22.0);
  if (dLp < res.x) res = vec2(dLp, 23.0);
  if (dLat < res.x) res = vec2(dLat, 24.0);
  return res;
}

vec2 mapStage3(vec3 p) {
  float dNode = 1e5;
  float matN = 30.0;
  for (int i = 0; i < 8; i++) {
    vec4 nd = uFlowNodes[i];
    float rad = (i == 0 || i == 7) ? 0.155 : 0.118;
    float dn = length(p - nd.xyz) - rad;
    if (dn < dNode) {
      dNode = dn;
      matN = 30.0 + nd.w;
    }
  }
  float dTube = 1e5;
  float satMax = 0.0;
  for (int e = 0; e < 14; e++) {
    vec4 ed = uFlowEdges[e];
    int u = int(ed.x + 0.5);
    int v = int(ed.y + 0.5);
    vec2 sd = segDist(p, uFlowNodes[u].xyz, uFlowNodes[v].xyz);
    float rad = mix(0.010, 0.032, ed.z);
    float dt = sd.x - rad;
    if (dt < dTube) {
      dTube = dt;
      satMax = ed.z;
    }
  }
  if (dTube < dNode) return vec2(dTube, 35.0 + satMax);
  return vec2(dNode, matN);
}

vec2 mapScene(vec3 p) {
  if (uStage == 0) return mapStage0(p);
  if (uStage == 1) return mapStage1(p);
  if (uStage == 2) return mapStage2(p);
  return mapStage3(p);
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.0020, -0.0020);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

// =========================================================================
// ANALYTICAL HOLOGRAPHIC GLASS PLANES (true see-through optical slabs!)
// =========================================================================
vec4 evalGlassPlane(vec3 ro, vec3 rd, vec3 n, float h, vec3 centerHint, vec2 halfExt, vec3 tint, vec3 accent, vec3 causticPt, float maxT) {
  float denom = dot(rd, n);
  if (abs(denom) < 1e-4) return vec4(0.0);
  float t = (h - dot(ro, n)) / denom;
  if (t <= 0.05 || t >= maxT) return vec4(0.0);
  vec3 p = ro + rd * t;
  // Center the finite crystal pane near centerHint projected onto plane
  vec3 cOnPlane = centerHint - n * (dot(centerHint, n) - h);
  vec3 q = p - cOnPlane;
  vec3 tan1 = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  vec3 tan2 = cross(n, tan1);
  vec2 uv = vec2(dot(q, tan1), dot(q, tan2));
  vec2 boxD = abs(uv) - halfExt;
  float outside = max(boxD.x, boxD.y);
  if (outside > 0.025) return vec4(0.0);

  float edgeMask = smoothstep(0.025, 0.0, outside);
  float frame = smoothstep(0.048, 0.004, abs(outside)) * edgeMask;
  vec2 g = abs(fract(uv * 3.2 + 0.5) - 0.5);
  float grid = smoothstep(0.026, 0.004, min(g.x, g.y)) * edgeMask;

  float ndv = abs(denom);
  float fres = pow(1.0 - ndv, 2.8);
  vec3 irid = iridescence(fres * 1.2 + uv.x * 0.28 + uTime * 0.05);

  // Subtle translucent glass body + razor-sharp crystal frame + micro-grid
  vec3 col = tint * (0.12 + 0.34 * fres) + irid * fres * 0.28;
  col += accent * (frame * 1.15 + grid * 0.16);

  // Optional golden caustic ripple where optimum touches the hyperplane
  float dC = length(p - causticPt);
  float caustic = exp(-dC * 4.2) * (0.55 + 0.45 * sin(dC * 32.0 - uTime * 3.2));
  col += vec3(1.0, 0.78, 0.32) * caustic * 0.85 * edgeMask;

  // Stage 2: luminous intersection seam right where cut plane slices the crystal polytope!
  if (uStage == 2) {
    float dp = sdPolytope(p);
    float seam = smoothstep(0.05, 0.004, abs(dp)) * edgeMask;
    float insidePoly = smoothstep(0.04, -0.02, dp) * edgeMask;
    col += accent * (seam * 1.45 + insidePoly * 0.22);
  }

  float alpha = clamp((0.11 + 0.24 * fres + frame * 0.72 + grid * 0.12) * edgeMask, 0.0, 0.88);
  return vec4(col, alpha);
}

// =========================================================================
// VOLUMETRIC OPTICAL FILAMENT GLOW (exact ray-segment distance!)
// =========================================================================
vec3 evalVolumetricGlow(vec3 ro, vec3 rd, float maxT) {
  vec3 acc = vec3(0.0);

  if (uStage == 0) {
    // Blazing molten-gold Mehrotra central path spline (exact ray-segment distance!)
    float pulse = fract(uTime * 0.38);
    for (int i = 0; i < 15; i++) {
      vec3 a = uIpmPath[i].xyz;
      vec3 b = uIpmPath[i + 1].xyz;
      if (length(b - a) < 1e-4) continue;
      vec3 rs = raySegDist(ro, rd, a, b);
      if (rs.y > maxT) continue;
      float segT = (float(i) + rs.z) / 15.0;
      float wave = exp(-pow(fract(segT - pulse + 1.0) - 0.5, 2.0) * 28.0);
      vec3 col = mix(vec3(0.24, 0.76, 1.0), vec3(1.0, 0.72, 0.22), smoothstep(0.0, 0.85, segT));
      // Crisp luminous golden-cyan filament core + warm amber aura
      float core = 0.00095 / (rs.x * rs.x + 0.00032);
      float halo = 0.0036 / (rs.x * rs.x + 0.0085);
      acc += col * (core * (0.72 + 0.78 * wave) + halo * 0.52);
    }
    // Radiant golden singularity star at x*
    vec3 optP = uIpmPath[15].xyz;
    float tOpt = clamp(dot(optP - ro, rd), 0.0, maxT);
    float dOpt = length((ro + rd * tOpt) - optP);
    acc += vec3(1.0, 0.80, 0.36) * (0.011 / (dOpt * dOpt + 0.0045));
    // Subtle violet beacon at unconstrained bowl minimum
    vec3 uc = uIpmWall[2].xyz;
    float tUc = clamp(dot(uc - ro, rd), 0.0, maxT);
    float dUc = length((ro + rd * tUc) - uc);
    acc += vec3(0.58, 0.38, 1.0) * (0.0035 / (dUc * dUc + 0.006));
  } else if (uStage == 1) {
    vec3 apex = vec3(0.0, -0.58, 0.0);
    vec3 qP = uConeGeom[0].xyz + apex;
    vec3 pP = uConeGeom[1].xyz + apex;
    vec3 rP = uConeGeom[2].xyz + apex;
    vec3 aP = uConeGeom[3].xyz + apex;

    // 1. Razor-sharp electric-cyan primal projection beam (apex -> proj_K(x))
    vec3 rsP = raySegDist(ro, rd, apex, pP);
    if (rsP.y < maxT) {
      acc += vec3(0.14, 0.90, 1.0) * (0.0014 / (rsP.x * rsP.x + 0.00045) + 0.0042 / (rsP.x * rsP.x + 0.012));
    }
    // 2. Razor-sharp magenta-coral polar beam (apex -> proj_{-K}(x))
    vec3 rsR = raySegDist(ro, rd, apex, rP);
    if (rsR.y < maxT) {
      acc += vec3(1.0, 0.34, 0.56) * (0.0013 / (rsR.x * rsR.x + 0.00045) + 0.0038 / (rsR.x * rsR.x + 0.012));
    }
    // 3. Dashed orthogonal projection tether (q -> proj_K(x))
    vec3 rsQ = raySegDist(ro, rd, qP, pP);
    if (rsQ.y < maxT) {
      float dash = smoothstep(0.15, 0.65, sin(rsQ.z * 26.0 - uTime * 3.2) * 0.5 + 0.5);
      acc += vec3(0.82, 0.92, 1.0) * dash * (0.0007 / (rsQ.x * rsQ.x + 0.00035));
    }
    // 4. Crisp golden 90-degree Moreau right-angle square bracket at apex!
    float pLen = length(pP - apex);
    float rLen = length(rP - apex);
    if (pLen > 0.14 && rLen > 0.14) {
      vec3 ep = normalize(pP - apex) * 0.28;
      vec3 er = normalize(rP - apex) * 0.28;
      vec3 c1 = apex + ep, c2 = apex + ep + er, c3 = apex + er;
      vec3 b1 = raySegDist(ro, rd, c1, c2);
      vec3 b2 = raySegDist(ro, rd, c2, c3);
      acc += vec3(1.0, 0.86, 0.40) * (0.00075 / (b1.x * b1.x + 0.00025) + 0.00075 / (b2.x * b2.x + 0.00025));
    }
    // 5. Over-relaxed ADMM emerald-mint spiral trajectory
    for (int i = 0; i < 15; i++) {
      vec3 a = uConeTraj[i].xyz + apex;
      vec3 b = uConeTraj[i + 1].xyz + apex;
      if (length(b - a) < 1e-4) continue;
      vec3 rs = raySegDist(ro, rd, a, b);
      if (rs.y < maxT) {
        acc += vec3(0.20, 0.98, 0.68) * (0.00055 / (rs.x * rs.x + 0.00045));
      }
    }
    // Warm query orb & ADMM jewel halos
    float tQ = clamp(dot(qP - ro, rd), 0.0, maxT);
    float dQ = length((ro + rd * tQ) - qP);
    acc += vec3(1.0, 0.48, 0.24) * (0.012 / (dQ * dQ + 0.007));

    float tA = clamp(dot(aP - ro, rd), 0.0, maxT);
    float dA = length((ro + rd * tA) - aP);
    acc += vec3(0.22, 1.0, 0.70) * (0.0075 / (dA * dA + 0.005));
  } else if (uStage == 2) {
    // Emerald-gold optimal integer incumbent halo
    vec3 ipP = uMipVerts[1].xyz;
    float tIp = clamp(dot(ipP - ro, rd), 0.0, maxT);
    float dIp = length((ro + rd * tIp) - ipP);
    acc += vec3(0.22, 1.0, 0.62) * (0.015 / (dIp * dIp + 0.007));

    // Crimson-coral fractional LP vertex halo
    vec3 lpP = uMipVerts[0].xyz;
    float tLp = clamp(dot(lpP - ro, rd), 0.0, maxT);
    float dLp = length((ro + rd * tLp) - lpP);
    acc += vec3(1.0, 0.30, 0.46) * (0.011 / (dLp * dLp + 0.006));

    // Integrality gap tether connecting fractional LP vertex -> integer optimum
    vec3 rsG = raySegDist(ro, rd, lpP, ipP);
    if (rsG.y < maxT) {
      float dash = smoothstep(0.15, 0.7, sin(rsG.z * 24.0 - uTime * 3.0) * 0.5 + 0.5);
      acc += vec3(1.0, 0.68, 0.34) * dash * (0.00095 / (rsG.x * rsG.x + 0.0004));
    }

    // Feasible aquamarine & infeasible subtle lattice constellation
    for (int i = 0; i < 27; i++) {
      vec4 lt = uMipLattice[i];
      float tL = clamp(dot(lt.xyz - ro, rd), 0.0, maxT);
      float dL = length((ro + rd * tL) - lt.xyz);
      if (lt.w > 0.5 && lt.w < 2.5) {
        acc += vec3(0.32, 0.84, 1.0) * (0.0014 / (dL * dL + 0.0025));
      } else if (lt.w < 0.5) {
        acc += vec3(0.45, 0.50, 0.72) * (0.00024 / (dL * dL + 0.0018));
      }
    }
  } else {
    // Stage 3: 14 volumetric conduits + crisp traveling photon gems + potential rings
    for (int e = 0; e < 14; e++) {
      vec4 ed = uFlowEdges[e];
      int u = int(ed.x + 0.5);
      int v = int(ed.y + 0.5);
      float sat = ed.z;
      vec3 a = uFlowNodes[u].xyz;
      vec3 b = uFlowNodes[v].xyz;
      vec3 rs = raySegDist(ro, rd, a, b);
      if (rs.y < maxT) {
        vec3 col = mix(vec3(0.16, 0.48, 0.96), mix(vec3(0.14, 0.95, 0.76), vec3(1.0, 0.52, 0.18), smoothstep(0.55, 1.0, sat)), smoothstep(0.05, 0.6, sat));
        float gStr = mix(0.00022, 0.0016, sat);
        acc += col * (gStr / (rs.x * rs.x + 0.0014));
        // Traveling photon packets
        if (sat > 0.04) {
          float speed = 0.52 + 0.68 * sat;
          float ph1 = fract(uTime * speed + float(e) * 0.21);
          float ph2 = fract(ph1 + 0.5);
          vec3 p1 = mix(a, b, ph1);
          vec3 p2 = mix(a, b, ph2);
          float t1 = clamp(dot(p1 - ro, rd), 0.0, maxT);
          float t2 = clamp(dot(p2 - ro, rd), 0.0, maxT);
          float d1 = length((ro + rd * t1) - p1);
          float d2 = length((ro + rd * t2) - p2);
          acc += (col * 1.15 + vec3(0.22)) * sat * (0.0022 / (d1 * d1 + 0.0016) + 0.0022 / (d2 * d2 + 0.0016));
        }
      }
    }
    // Subtle potential node halos
    for (int i = 0; i < 8; i++) {
      vec4 nd = uFlowNodes[i];
      float tr = clamp(dot(nd.xyz - ro, rd), 0.0, maxT);
      float dn = length((ro + rd * tr) - nd.xyz);
      vec3 nc = mix(vec3(0.18, 0.84, 1.0), vec3(1.0, 0.66, 0.22), nd.w);
      float mul = (i == 0 || i == 7) ? 0.0095 : 0.0052;
      acc += nc * (mul / (dn * dn + 0.0065));
    }
  }
  return acc;
}

vec3 shadeSurface(vec3 p, vec3 n, vec3 rd, float matId) {
  vec3 V = -rd;
  float ndv = clamp(dot(n, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 3.4);
  vec3 irid = iridescence(fresnel * 1.1 + dot(p, vec3(0.24, 0.30, 0.19)) + uTime * 0.04);

  vec3 L1 = normalize(vec3(0.54, 0.78, 0.45));
  vec3 L2 = normalize(vec3(-0.72, 0.32, -0.58));
  float diff1 = max(dot(n, L1), 0.0);
  float spec1 = pow(max(dot(reflect(-L1, n), V), 0.0), 56.0);
  float spec2 = pow(max(dot(reflect(-L2, n), V), 0.0), 36.0);
  vec3 envRefl = studioEnv(reflect(rd, n), uStage);
  vec3 envRefr = studioEnv(refract(rd, n, 0.78), uStage);

  if (matId < 5.0) {
    if (matId < 3.8) {
      // Quadratic energy bowl translucent amethyst contour shell
      vec3 d = p - uIpmWall[2].xyz;
      float qv = 0.5 * (2.2 * d.x * d.x + 1.45 * d.y * d.y + 2.55 * d.z * d.z);
      float ring = smoothstep(0.11, 0.015, abs(fract(qv * 3.4 - uTime * 0.10) - 0.5));
      float lat = smoothstep(0.06, 0.012, abs(fract(p.y * 4.2) - 0.5));
      float rimTop = smoothstep(0.50, 0.58, p.y);
      vec3 col = mix(envRefr * vec3(0.55, 0.45, 1.1), vec3(0.42, 0.25, 0.90), 0.22 + 0.58 * fresnel);
      col += vec3(0.68, 0.50, 1.0) * (ring * 0.45 + lat * 0.16 + rimTop * 0.55) + irid * fresnel * 0.32;
      col += vec3(0.92, 0.88, 1.0) * spec1 * 0.65;
      return col;
    }
    if (matId > 4.2) {
      // Mehrotra central path iterate beads
      return vec3(0.95, 0.76, 0.32) * (0.7 + 0.5 * diff1) + vec3(1.0) * spec1 * 0.9;
    }
    return vec3(1.0, 0.82, 0.38) * (1.0 + 0.5 * diff1) + vec3(1.0) * spec1;
  }

  if (matId < 16.0) {
    if (matId < 10.5) {
      vec3 q = p - vec3(0.0, -0.58, 0.0);
      float ang = atan(q.z, q.x);
      float merid = smoothstep(0.036, 0.007, abs(fract(ang * 12.0 / (2.0 * PI)) - 0.5));
      float horiz = smoothstep(0.036, 0.007, abs(fract(q.y * 3.6) - 0.5));
      float topRim = smoothstep(1.52, 1.62, q.y);
      vec3 glass = mix(envRefr * vec3(0.50, 0.90, 1.16), envRefl * 1.4, 0.22 + 0.68 * fresnel);
      glass += irid * fresnel * 0.48;
      glass += vec3(0.28, 0.88, 1.0) * (0.10 + 0.48 * fresnel + merid * 0.15 + horiz * 0.22 + topRim * 0.78);
      glass += vec3(0.95, 0.98, 1.0) * spec1 * 0.90 + vec3(0.32, 0.84, 1.0) * spec2 * 0.50;
      return glass;
    }
    if (matId < 11.5) {
      return mix(envRefr, envRefl, fresnel) * 0.55 + vec3(0.88, 0.30, 0.52) * (0.09 + 0.44 * fresnel) + vec3(1.0, 0.7, 0.8) * spec2 * 0.35;
    }
    if (matId < 12.5) {
      return vec3(1.0, 0.44, 0.22) * (0.75 + 0.55 * diff1) + vec3(1.0, 0.88, 0.65) * (fresnel * 0.65 + spec1);
    }
    if (matId < 13.5) return vec3(0.20, 0.94, 1.0) * (0.85 + 0.45 * diff1) + vec3(1.0) * spec1;
    if (matId < 14.5) return vec3(1.0, 0.34, 0.58) * (0.85 + 0.45 * diff1) + vec3(1.0) * spec1;
    return vec3(0.22, 0.98, 0.70) * (0.85 + 0.5 * diff1) + vec3(1.0) * spec1;
  }

  if (matId < 25.0) {
    if (matId < 20.5) {
      float d1 = -1e5, d2 = -1e5;
      for (int i = 0; i < 4; i++) {
        float dp = dot(p, uMipPlanes[i].xyz) - uMipPlanes[i].w;
        if (dp > d1) { d2 = d1; d1 = dp; } else if (dp > d2) { d2 = dp; }
      }
      vec3 pb = abs(p) - vec3(1.01);
      float bx1 = max(pb.x, max(pb.y, pb.z));
      if (bx1 > d1) { d2 = d1; d1 = bx1; } else if (bx1 > d2) { d2 = bx1; }
      float edgeGlow = smoothstep(0.055, 0.004, abs(d1 - d2));

      int nCuts = int(uMipPlanes[7].y + 0.5);
      float seam = 0.0;
      for (int i = 0; i < 3; i++) {
        if (i < nCuts) {
          float dc = abs(dot(p, uMipPlanes[4 + i].xyz) - uMipPlanes[4 + i].w);
          seam = max(seam, smoothstep(0.036, 0.004, dc));
        }
      }
      vec3 crystal = mix(envRefr * vec3(0.56, 0.54, 1.15), envRefl * 1.45, 0.22 + 0.68 * fresnel);
      crystal += vec3(0.34, 0.26, 0.88) * (0.16 + 0.38 * diff1) + irid * fresnel * 0.55;
      crystal += vec3(0.56, 0.88, 1.0) * edgeGlow * 0.88;
      crystal += vec3(1.0, 0.32, 0.78) * seam * 1.25;
      crystal += vec3(0.95, 0.94, 1.0) * spec1 * 0.95;
      return crystal;
    }
    if (matId < 22.5) return vec3(0.18, 0.96, 0.58) * (0.75 + 0.55 * diff1) + vec3(1.0, 0.92, 0.45) * (fresnel * 0.7 + spec1);
    if (matId < 23.5) return vec3(1.0, 0.28, 0.42) * (0.8 + 0.5 * diff1) + vec3(1.0, 0.84, 0.8) * spec1;
    return vec3(0.36, 0.86, 1.0) * (0.7 + 0.5 * diff1) + vec3(1.0) * spec1 * 0.9;
  }

  // Stage 3: jewel-toned refractive crystal nodes & plasma conduits
  if (matId < 34.0) {
    float pot = clamp(matId - 30.0, 0.0, 1.0);
    vec3 core = mix(vec3(0.14, 0.78, 1.0), vec3(1.0, 0.60, 0.18), pot);
    vec3 glass = mix(core * 0.38, envRefl * 1.35, 0.25 + 0.65 * fresnel);
    float ring = smoothstep(0.08, 0.01, abs(n.y));
    return glass + core * (0.28 + 0.68 * fresnel + ring * 0.35) + irid * fresnel * 0.38 + vec3(1.0) * spec1 * 1.1;
  }
  float sat = clamp(matId - 35.0, 0.0, 1.0);
  vec3 tubeCol = mix(vec3(0.16, 0.46, 0.92), mix(vec3(0.14, 0.92, 0.74), vec3(1.0, 0.50, 0.16), smoothstep(0.55, 1.0, sat)), smoothstep(0.05, 0.6, sat));
  return tubeCol * (0.38 + 0.58 * sat + 0.32 * diff1) + vec3(1.0) * spec1 * 0.75;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamFwd + uv.x * uCamRight * uFov + uv.y * uCamUp * uFov);

  vec3 col = studioEnv(rd, uStage);

  float floorY = -1.68;
  float tFloor = (rd.y < -0.002) ? (floorY - ro.y) / rd.y : 1e5;
  if (tFloor < 0.0 || tFloor > 26.0) tFloor = 1e5;

  float t = 0.0;
  float maxT = min(tFloor, 14.0);
  float matId = -1.0;
  vec3 p = ro;
  for (int i = 0; i < 64; i++) {
    p = ro + rd * t;
    vec2 h = mapScene(p);
    if (h.x < 0.0018) {
      matId = h.y;
      break;
    }
    t += max(h.x * 0.85, 0.006);
    if (t > maxT) break;
  }

  float glowClipT = maxT;
  if (matId >= 0.0) {
    vec3 n = calcNormal(p);
    vec3 surf = shadeSurface(p, n, rd, matId);
    bool isGlass = (matId >= 2.5 && matId < 3.8) || (matId >= 9.5 && matId < 11.5) || (matId >= 19.5 && matId < 20.5);
    if (isGlass) {
      vec3 bg = studioEnv(refract(rd, n, 0.82), uStage);
      float ndv = clamp(dot(n, -rd), 0.0, 1.0);
      float alpha = clamp(0.28 + 0.62 * pow(1.0 - ndv, 2.2), 0.28, 0.88);
      col = mix(bg, surf, alpha);
      glowClipT = maxT;
    } else {
      col = surf;
      glowClipT = t;
    }
    float fog = 1.0 - exp(-0.010 * t * t);
    col = mix(col, studioEnv(rd, uStage), fog * 0.50);
  } else if (tFloor < 25.0) {
    vec3 fp = ro + rd * tFloor;
    float r = length(fp.xz);
    float fade = exp(-r * 0.25);
    float ring = smoothstep(0.022, 0.004, abs(fract(r * 0.85) - 0.5));
    float ang = atan(fp.z, fp.x);
    float radLine = smoothstep(0.015, 0.003, abs(fract(ang * 8.0 / (2.0 * PI)) - 0.5)) * smoothstep(0.3, 1.2, r);
    float fresFloor = pow(1.0 - clamp(-rd.y, 0.0, 1.0), 4.0);
    vec3 reflRd = reflect(rd, vec3(0.0, 1.0, 0.0));
    float graze = smoothstep(0.06, 0.38, -rd.y);
    vec3 floorGlow = evalVolumetricGlow(fp + vec3(0.0, 0.02, 0.0), reflRd, 6.5) * (0.18 + 0.28 * fresFloor) * fade * graze;
    vec3 floorBase = vec3(0.012, 0.017, 0.027) + vec3(0.18, 0.32, 0.52) * (ring * 0.09 + radLine * 0.045) * fade;
    col = mix(col, floorBase + floorGlow, clamp(fade * 1.15, 0.0, 0.95));
  }

  // Add volumetric optical filament & node glow
  col += evalVolumetricGlow(ro, rd, glowClipT);

  // Layer analytical translucent optical glass hyperplanes on top (never hides interior!)
  if (uStage == 0) {
    vec4 g0 = evalGlassPlane(ro, rd, normalize(uIpmWall[0].xyz), uIpmWall[0].w, uIpmPath[15].xyz, vec2(1.42, 1.12), vec3(0.28, 0.72, 1.0), vec3(0.55, 0.92, 1.0), uIpmPath[15].xyz, maxT);
    col = mix(col, col * 0.55 + g0.rgb, g0.a);
  } else if (uStage == 2) {
    int nCuts = int(uMipPlanes[7].y + 0.5);
    for (int i = 0; i < 3; i++) {
      if (i < nCuts) {
        vec4 cp = uMipPlanes[4 + i];
        vec3 cTint = i == 0 ? vec3(1.0, 0.24, 0.68) : vec3(1.0, 0.56, 0.22);
        vec3 cAcc  = i == 0 ? vec3(1.0, 0.38, 0.82) : vec3(1.0, 0.74, 0.34);
        vec4 gc = evalGlassPlane(ro, rd, normalize(cp.xyz), cp.w, uMipVerts[0].xyz, vec2(1.18, 1.05), cTint, cAcc, uMipVerts[1].xyz, maxT);
        col = mix(col, col * 0.72 + gc.rgb, gc.a * 0.82);
      }
    }
  }

  // Soft-knee HDR compression into RGBA8 for Pass-2 optical bloom & ACES
  col = max(col, vec3(0.0));
  vec3 encoded = col / (1.0 + col * 0.42);
  fragColor = vec4(encoded, 1.0);
}`;

export const POST_FS = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform vec2  uRes;
uniform float uTime;

out vec4 fragColor;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);

  // Subtle radial lens chromatic aberration
  vec2 ca = centered * (0.0024 * r2 + 0.00045);
  float cr = texture(uScene, clamp(uv + ca, 0.001, 0.999)).r;
  float cg = texture(uScene, uv).g;
  float cb = texture(uScene, clamp(uv - ca, 0.001, 0.999)).b;
  vec3 col = vec3(cr, cg, cb);

  // Refined 12-tap golden-angle optical bloom halo
  vec3 bloom = vec3(0.0);
  vec2 texel = 1.0 / uRes;
  float ang = 0.0;
  for (int i = 0; i < 12; i++) {
    float rad = 2.4 + float(i) * 1.35;
    vec2 off = vec2(cos(ang), sin(ang)) * rad * texel;
    vec3 s = texture(uScene, clamp(uv + off, 0.001, 0.999)).rgb;
    float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
    bloom += s * smoothstep(0.56, 1.02, lum);
    ang += 2.39996323;
  }
  bloom /= 12.0;

  vec3 hdr = col / max(1.0 - col * 0.36, 0.18) + bloom * 0.38;
  vec3 mapped = aces(hdr * 1.04);

  // Subtle optical vignette
  float vig = 1.0 - smoothstep(0.34, 1.18, r2 * 1.72);
  mapped *= mix(0.76, 1.0, vig);

  // Fine organic film grain
  float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 173.0) - 0.5) * 0.015;
  mapped = clamp(mapped + grain, 0.0, 1.0);
  mapped = max(mapped, vec3(0.024, 0.031, 0.047));
  fragColor = vec4(mapped, 1.0);
}`;
