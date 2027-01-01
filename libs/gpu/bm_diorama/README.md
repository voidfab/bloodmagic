# bm_diorama

A small perspective renderer for a Blood surface that has a pixel buffer and needs a second, pickable view of the same set. It uses the CPU and has no window, GPU or file requirements. [Dead Air](../../../examples/dead_air) uses it from native Blood and WebAssembly.

## First picture

Add `bm_diorama` and `bm_scene3d` to the host package's dependencies. Inside a function returning unit, build a lit slab and pick its centre.

```blood
let stage=bm_diorama.Stage.new()
stage.block(bm_scene3d.Vec3.new(-1.0,-1.0,3.0),bm_scene3d.Vec3.new(2.0,2.0,0.4),
    bm_diorama.Paint {part:7,section:1,tint:0xff713d})
stage.lock()
let lamp=bm_diorama.Lamp {at:bm_scene3d.Vec3.new(-1.2,2.3,0.4),power:6.0}
let .Some(map)=bm_diorama.Lightmap.bake(stage,[lamp]) else {return}
let dark=bm_diorama.Lightmap.empty()
let atlas=bm_diorama.Atlas.new()
let view=bm_diorama.Camera.look(bm_scene3d.Vec3.zero(),
    bm_scene3d.Vec3.new(0.0,0.0,3.0),160.0,100.0,211.0)
let .Some(frame)=bm_diorama.Frame.new(320,200) else {return}
let rgba=Vec.filled(320u64*200*4,0u8)
frame.view(stage,view)
if !frame.shade(stage,atlas,map,dark,bm_diorama.Look {},mut rgba) {return}
let pick=frame.hit(stage,160,100)
```

The centre hit is part 7. Call `frame.view(stage,view,1)` to cut away that section. The hit now returns `.None`. The colour pass is optional for picking. Keep the stage unchanged from visibility through the last hit.

## Conventions

- The camera faces positive Z by default. Positive Y is up. Focal length, the principal point and input positions are in pixels. The pixel in column zero and row zero is centred at (0.5, 0.5).
- `Stage.face` takes a corner, the vector across and the vector down. Their cross product points toward the visible side. Use `sheet` for both sides. `turn` revolves a profile. `ribbon` carries a strip along a polyline without a preferred world up.
- Part zero is unnamed. A section is a bit mask. Any common bit with a camera's hidden mask removes the face in that view. `Frame.separate` moves groups just for one exposure. `Frame.runs` lists visible row intervals for a named part, suitable for a screen-space effect.
- Tint and albedo use `0xRRGGBB`. Supply a square power-of-two tile up to 2048 pixels per side. Material zero uses solid paint. The first atlas ID is one. U points right, V points down. Normal channels encode tangent +U and −V, with 128 at neutral. Use linear roughness and a metallic mask. Apply any cavity occlusion to the albedo before adding a tile.
- Framebuffers are tightly packed opaque RGBA8. A visibility frame keeps reciprocal depth and face slots, eight bytes per pixel plus geometry. `depth_at` returns axial depth in world units, or zero for sky.

## Animate without advancing the world twice

Build fixed surfaces, call `Stage.lock`, then bake lights once. Set the lightmap sample budget to fit the device. A stored sample has five 32-bit values. Lower the density if the bake returns `.None`. Shadow faces are temporary.

At each tick call `Stage.begin` to discard the last moving layer. Add the newly posed surfaces once. Repeat the visibility and colour passes for as many cameras as needed. Reuse a separate `Frame` for each view whose hits you want to keep. For rigid motion with stable indices, bind a `Joint` on the locked stage and call `Stage.pose` with an absolute transform. The baked illumination travels with the surface. Moving objects do not rebake cast shadows. Use `Frame.contact` for an anchored ground shadow and `Frame.streak` for a depth-tested trail.

For a stationary camera, `Plate.render` can retain the locked image and replay moving surfaces over it. Give each camera its own plate. The pixel budget is optional and defaults to 1,048,576. A stored plate adds 12 bytes per pixel plus projected surfaces. Call `Plate.clear` when replacing the stage, atlas, lights or a texture on a locked surface. A live texture on the moving layer can use `Atlas.update` in place.

See [the two-camera walkthrough](../../../docs/guides/dead-air.md) for input, sound and a camera that renders into a material.
