# 3D models (first-person view only)

GLB models for figures, cars, guns and containers, loaded by `client/fp-models.js` (v87) when `index.json` lists them. Without a listed model the old box figures stay. The isometric view does not use these files.

## Source and terms

- Generated on 14 Dec 2026 in Meshy under the owner's own Meshy account, at the owner's request ("Усі 13"): first a concept image per figure in a hand-painted style, then image to 3D. Cars, guns, containers and the human use Smart Topology (Meshy T3 Preview, quad mesh, 2K texture, target 1500-3000 polygons). The ghoul and the dog were made at high detail and then reduced with Meshy's free remesh to 10,000 triangles.
- Terms: owner-stated, as for `assets/painted/`. Check the owner's Meshy plan terms for commercial use before a public release.
- Processing (`tools/obj2glb.py`, not part of the build): the OBJ export was taken from the owner's browser, the 2048 px base colour texture resized to a 1024 px JPEG (quality 90), faces split into triangles, smooth normals added and the result written as a GLB with a matte material (no metal, full roughness), so the painted frame filter and the scene light decide the look.

## Files

| Key | File | Fit in `index.json` | Triangles |
| --- | --- | --- | --- |
| `human` | `human.glb` | height 1.8 m, outfit tint 0.6 | 4,291 |
| `ghoul` | `ghoul.glb` | height 1.75 m, tint 0.3 | 10,000 |
| `dog` | `dog.glb` | height 0.65 m (ear tips) | 10,000 |
| `car_sedan` | `car_sedan.glb` | length 4.2 m, paint tint 0.7 | 5,552 |
| `car_niva` | `car_niva.glb` | length 3.7 m, tint 0.7 | 5,658 |
| `car_van` | `car_van.glb` | length 4.5 m, tint 0.7 | 6,094 |
| `car_truck` | `car_truck.glb` | length 6.5 m, tint 0.5 | 5,483 |
| `gun_pistol` | `gun_pistol.glb` | length 0.2 m | 3,845 |
| `gun_shotgun` | `gun_shotgun.glb` | length 1.0 m | 3,461 |
| `gun_rifle` | `gun_rifle.glb` | length 0.9 m | 3,502 |
| `crate` | `crate.glb` | fitted into the old crate box | 3,159 |
| `locker` | `locker.glb` | fitted into the old locker box | 2,854 |
| `bin` | `bin.glb` | fitted into the old bin box | 3,211 |

`yaw` turns each model so that figures and cars face +X and guns point -Z in the hand; it was set from orthographic previews of each file. The figures have no rig or animation yet: people, the ghoul and the dog stand still in one pose.
