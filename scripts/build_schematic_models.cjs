#!/usr/bin/env node
// Optional offline preparation for the Schematic Studio. See the guide for
// locked inputs and tools. Only geometry and animation are retained.
'use strict';

const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { gzipSync } = require('node:zlib');
const assert = require('node:assert/strict');

const sources = {
  perseverance: ['mars-2020-perseverance-rover', '10db7c03a5e63a5a3b3e7baa6243aa4918ba045fa8ff0a731d0217491adc727f'],
  cassini: ['cassini-huygens-a', 'f8bc110e23821021e99b88634843449cc8e98d86d0d8561c612c1cf0404e64e7'],
};

const fs = require('node:fs');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { mat4, vec3, quat } = require('gl-matrix');
const draco = require('draco3d');

function setTime(document, seconds) {
  for (const clip of document.getRoot().listAnimations()) {
    for (const channel of clip.listChannels()) {
      const sampler = channel.getSampler();
      const times = sampler.getInput().getArray();
      const values = sampler.getOutput();
      const path = channel.getTargetPath();
      const target = channel.getTargetNode();
      let i = 0;
      while (i + 1 < times.length && times[i + 1] <= seconds) i++;
      const a = values.getElement(i, []);
      if (i+1 < times.length && seconds > times[i] && sampler.getInterpolation() === 'LINEAR') {
        const t = (seconds - times[i]) / (times[i+1] - times[i]);
        const b = values.getElement(i+1, []);
        if (path === 'rotation') quat.slerp(a, a, b, t);
        else vec3.lerp(a, a, b, t);
      }
      if (path === 'rotation') target.setRotation(a);
      if (path === 'translation') target.setTranslation(a);
      if (path === 'scale') target.setScale(a);
    }
  }
}

async function open(path) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({'draco3d.decoder': await draco.createDecoderModule({})});
  return io.read(path);
}

function extract(document, skinOnly = false) {
  const fragments = [];
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh() || (skinOnly && !node.getSkin())) continue;
    const transform = node.getWorldMatrix();
    const skin = node.getSkin();
    const bones = skin?.listJoints().map((joint, j) =>
      mat4.multiply([], joint.getWorldMatrix(), skin.getInverseBindMatrices().getElement(j, [])));
    for (const primitive of node.getMesh().listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      const indices = Array.from(primitive.getIndices().getArray());
      const vertices = [];
      for (let v = 0; v < position.getCount(); v++) {
        const xyz = position.getElement(v, []);
        if (!bones) {
          vertices.push(vec3.transformMat4([], xyz, transform));
          continue;
        }
        const ids = primitive.getAttribute('JOINTS_0').getElement(v, []);
        const weights = primitive.getAttribute('WEIGHTS_0').getElement(v, []);
        const p = [0, 0, 0];
        ids.forEach((b, i) => vec3.scaleAndAdd(p, p, vec3.transformMat4([], xyz, bones[b]), weights[i]));
        vertices.push(p);
      }
      fragments.push({node, name: node.getName(), vertices, indices});
    }
  }
  return fragments;
}

function islands(fragment) {
  const {vertices,indices} = fragment;
  const keys = new Map(), remap = vertices.map(p => {
    const hash = p.map(v => Math.round(v*2500)).join(',');
    if (!keys.has(hash)) keys.set(hash, keys.size);
    return keys.get(hash);
  });
  const parent = remap.map((_,i) => i);
  function root(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = root(remap[indices[i]]);
    parent[root(remap[indices[i+1]])] = a;
    parent[root(remap[indices[i+2]])] = a;
  }
  const groups = new Map();
  for (const index of indices) {
    const component = root(remap[index]);
    if (!groups.has(component)) groups.set(component, []);
    groups.get(component).push(index);
  }
  return Array.from(groups.values(), faces => {
    const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
    for (const i of faces) for (let a=0; a<3; a++) {
      min[a]=Math.min(min[a],vertices[i][a]);
      max[a]=Math.max(max[a],vertices[i][a]);
    }
    return {faces, min, max, center:min.map((v,i)=>(v+max[i])*.5)};
  });
}


// Names refer to the source GLB nodes. Offsets are for illustration only.
const rover = [
  ['Chassis', [0, 0, 0]],
  ['Mast support', [-.24, .72, .1]],
  ['Camera head', [-.24, 1.21, .1]],
  ['Mastcam-Z', [-.45, 1.36, .45]],
  ['UHF antenna', [-.59, .7, -.3]],
  ['High-gain antenna', [.4, .87, -.21]],
  ['Low-gain antenna', [.62, .63, -.68]],
  ['Power source', [0, .22, -1.12]],
  ['RIMFAX', [0, -.45, -1.02]],
  ['Front Hazcams', [0, -.51, .52]],
  ['Rear Hazcams', [0, -.1, -.7]],
  ['Robotic arm', [0, .08, .97]],
  ['Instrument turret', [0, .36, 1.6]],
  ['Coring drill', [0, .68, 1.91]],
  ['PIXL', [-.36, .61, 1.69]],
  ['WATSON', [.36, .74, 1.57]],
  ['Sample handling', [0, -.26, .44]],
  ['Suspension', [0, -.44, 0]],
  ['Front wheel L', [.84, -.44, .34]],
  ['Middle wheel L', [.92, -.44, 0]],
  ['Rear wheel L', [.84, -.44, -.34]],
  ['Front wheel R', [-.84, -.44, .34]],
  ['Middle wheel R', [-.92, -.44, 0]],
  ['Rear wheel R', [-.84, -.44, -.34]],
];

function roverIndex(name) {
  if (name === 'Mastcam_Z_cams') return 3;
  if (/^(lens|head|NavCams|microphones\.001)$/.test(name)) return 2;
  if (/^(bottom|top|Cylinder|probe\.001)/.test(name)) return 1;
  if (name === 'antenna_uhf') return 4;
  if (name === 'antenna_hg') return 5;
  if (name === 'antenna_lg') return 6;
  if (name === 'rtg') return 7;
  if (name === 'RIMFAX') return 8;
  if (name.startsWith('hazcams_front')) return 9;
  if (name.startsWith('hazcams_rear')) return 10;
  if (/^arm(\.|$|_cable)/.test(name)) return 11;
  if (name.startsWith('turret') || /^cover_0[23]$/.test(name)) return 12;
  if (name === 'corring_drill') return 13;
  if (/^(PIXL|hinge)/.test(name)) return 14;
  if (name === 'WATSON') return 15;
  if (name === 'lab') return 16;
  if (name === 'suspension') return 17;
  return 0;
}

const orbiter = [
  ['Spacecraft bus', [0, 0, 0]],
  ['High-gain dish', [0, 1.24, 0]],
  ['Antenna feed', [0, 2.46, 0]],
  ['Huygens probe', [2.25, 0, 0]],
  ['Magnetometer boom', [0, 0, -2.2]],
  ['RPWS antennas', [0, -1.1, -1.2]],
  ['Engine cluster', [0, -1.77, 0]],
  ['Side instruments', [-1.27, 0, 0]],
  ['Upper equipment', [0, .59, 0]],
];

// Cassini is grouped by material. Classify connected shells in model
// coordinates. Keep the material on either side of a seam together.
function orbiterIndex(name, {min, max, center: [x, y, z]}) {
  if (name === 'dish') return 1;
  if (name.endsWith('_h')) return 3;
  if (min[1] < -6 || max[0] > 6 || min[0] < -6) return 5;
  if (z < -2.18) return 4;
  if (y > 1.72) return 2;
  if (y < -2.72) return 6;
  if (x < -1 && y > -1.15) return 7;
  if (y > .53) return 8;
  return 0;
}

function split(fragment, isRover) {
  const {name, indices, vertices} = fragment;
  if (isRover && name !== 'Wheels_objs') return [[roverIndex(name), fragment]];
  // Omit the unmaterialed unit cube attached to the scene root.
  if (!isRover && name === '_root') return [];
  const bins = new Map();
  for (const island of islands(fragment)) {
    const [x,,z] = island.center;
    const part = isRover
      ? 18 + (x < 0 ? 3 : 0) + (z > .61 ? 0 : z < -.68 ? 2 : 1)
      : orbiterIndex(name, island);
    if (!bins.has(part)) bins.set(part, {indices: [], vertices: [], remap: new Map()});
    const bin = bins.get(part);
    for (const i of island.faces) {
      if (!bin.remap.has(i)) {
        bin.remap.set(i, bin.vertices.length);
        bin.vertices.push(vertices[i]);
      }
      bin.indices.push(bin.remap.get(i));
    }
  }
  assert.equal([...bins.values()].reduce((n,b) => n + b.indices.length, 0), indices.length);
  return [...bins].map(([part, bin]) => [part, {...fragment, ...bin}]);
}


// Bake world transforms at the GLB's native 24 Hz. Only the short mast
// cable has joint weights, so sample those vertices separately.
function bake(document, fragments) {
  const nodes = [...new Set(fragments.filter(f => !f.node.getSkin()).map(f => f.node))];
  const inverse = nodes.map(n => mat4.invert([], n.getWorldMatrix()));
  const tracks = new Map(nodes.map(n => [n, []]));
  const patches = [];
  const fps = 24;
  const frames = 581;
  for (let frame = 0; frame < frames; ++frame) {
    setTime(document, frame / fps);
    nodes.forEach((node, index) => {
      const m = mat4.multiply([], node.getWorldMatrix(), inverse[index]);
      // Quantize negligible round-off so held poses compress as runs.
      const rows = [0,1,2,4,5,6,8,9,10,12,13,14].map(i => Math.round(m[i]*1e6)/1e6);
      tracks.get(node).push(...rows);
    });
    for (const f of extract(document, true)) {
      for (const p of f.vertices) for (const v of p) patches.push(Math.round(v*10000));
    }
  }
  for (const [node, values] of tracks) {
    if (values.every((v,i) => v === values[i%12])) tracks.delete(node);
  }
  const stride = patches.length / frames;
  assert.equal(stride, fragments.filter(f => f.node.getSkin()).reduce((n,f) => n+3*f.vertices.length, 0));
  assert(patches.every(v => v >= -32768 && v <= 32767));
  return {fps, frames, tracks, stride, patches};
}

function encode(document, isRover) {
  if (isRover) setTime(document, 0);
  const fragments = extract(document);
  const {fps, frames, tracks, stride, patches} = isRover
    ? bake(document, fragments)
    : {fps: 0, frames: 0, tracks: new Map(), stride: 0, patches: []};
  const transforms = [...tracks.keys()];
  const groups = isRover ? rover : orbiter;
  const parts = groups.map(([title, shift]) => ({title, shift}));
  const chunks = [];
  const positions = [], indices = [];
  let patch = 0;
  for (const fragment of fragments) {
    for (const [part, item] of split(fragment, isRover)) {
      const skin = item.node.getSkin();
      const start = positions.length / 3;
      const count = item.vertices.length;
      const track = transforms.indexOf(item.node);
      const first = indices.length;
      for (const p of item.vertices) positions.push(...p);
      for (const i of item.indices) indices.push(start + i);
      const chunk = {part, start, count, first, length: indices.length-first};
      if (track >= 0) chunk.track = track;
      if (skin) {
        chunk.patch = patch;
        patch += count*3;
      }
      chunks.push(chunk);
    }
  }
  assert.equal(patch, stride);
  assert.equal(indices.length/3, isRover ? 199521 : 25724);
  for (const [i, part] of parts.entries()) {
    const count = chunks.filter(c => c.part === i).reduce((n,c) => n+c.length/3, 0);
    assert(count > 0, part.title);
    if (isRover && i >= 18) assert.equal(count, 11336);
  }
  const quantization = isRover ? 10000 : 2800;
  const xyz = positions.map(v => Math.round(v*quantization));
  assert(xyz.every(v => v >= -32768 && v <= 32767));
  const meta = {
    version: 1, parts, chunks, quantization, vertices: positions.length/3,
    indices: indices.length, fps, frames, transforms: tracks.size, stride,
  };

  // BMS1, padded JSON length, JSON, uint32 indices, matrix tracks,
  // signed 16-bit XYZ and finally the skinned points (0.1 mm units).
  const header = Buffer.from(JSON.stringify(meta));
  const padded = Buffer.alloc(Math.ceil(header.length/4)*4, 32);
  header.copy(padded);
  const prefix = Buffer.alloc(8);
  prefix.write('BMS1');
  prefix.writeUInt32LE(padded.length, 4);
  const bytes = Buffer.concat([
    prefix, padded,
    Buffer.from(Uint32Array.from(indices).buffer),
    Buffer.from(Float32Array.from([...tracks.values()].flat()).buffer),
    Buffer.from(Int16Array.from(xyz).buffer),
    Buffer.from(Int16Array.from(patches).buffer),
  ]);
  return gzipSync(bytes, { level: 9 });
}

async function main() {
  const [input, output = join(__dirname, '../docs/web_schematic_studio/data')] = process.argv.slice(2);
  if (!input) throw Error('Pass the directory containing the two original .glb files');
  assert.equal(require('node:os').endianness(), 'LE');
  fs.mkdirSync(output, {recursive: true});
  for (const [id, [name, hash]] of Object.entries(sources)) {
    const path = join(input, name+'.glb');
    assert.equal(createHash('sha256').update(fs.readFileSync(path)).digest('hex'), hash);
    const bytes = encode(await open(path), id === 'perseverance');
    fs.writeFileSync(join(output, id+'.bms'), bytes);
    console.log(id, bytes.length, 'bytes');
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
