#!/usr/bin/env python3
"""Pack one textured OBJ (as exported by Meshy: v, vt, f with v/vt, optional vn) and its JPEG/PNG texture into a GLB.

Usage: python3 tools/obj2glb.py model.obj texture.jpg out.glb
Faces are fanned into triangles. Normals are smooth, averaged over all faces that share a position, so UV seams do not
show as hard edges. The material is unlit-looking matte PBR (metallic 0, roughness 1) with the texture as base colour.
Needs numpy only.
"""
import json, struct, sys
import numpy as np


def read_obj(path):
    vs, vts, tris = [], [], []
    for line in open(path, encoding='utf-8', errors='replace'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': vs.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vts.append([float(x) for x in p[1:3]])
        elif p[0] == 'f':
            corner = []
            for c in p[1:]:
                a = c.split('/')
                vi = int(a[0]); ti = int(a[1]) if len(a) > 1 and a[1] else 0
                vi = vi - 1 if vi > 0 else len(vs) + vi
                ti = (ti - 1 if ti > 0 else len(vts) + ti) if ti else -1
                corner.append((vi, ti))
            for i in range(1, len(corner) - 1): tris.append((corner[0], corner[i], corner[i + 1]))
    # Meshy writes one vt per face corner; corners with the same coordinates are merged so vertices are shared
    uniq, remap = {}, []
    for t in vts: remap.append(uniq.setdefault((round(t[0], 6), round(t[1], 6)), len(uniq)))
    tris = [tuple((vi, remap[ti] if ti >= 0 else -1) for vi, ti in t) for t in tris]
    return np.array(vs, np.float64), np.array(list(uniq) or [[0, 0]], np.float64), tris


def build(vs, vts, tris):
    # smooth normals per position
    fn = np.zeros_like(vs)
    for t in tris:
        a, b, c = (vs[t[k][0]] for k in range(3))
        n = np.cross(b - a, c - a)
        for k in range(3): fn[t[k][0]] += n
    ln = np.linalg.norm(fn, axis=1, keepdims=True); ln[ln == 0] = 1; fn /= ln
    key, pos, uv, nor, idx = {}, [], [], [], []
    for t in tris:
        for vi, ti in t:
            k = (vi, ti)
            if k not in key:
                key[k] = len(pos); pos.append(vs[vi]); nor.append(fn[vi])
                u = vts[ti] if ti >= 0 else (0.0, 0.0); uv.append((u[0], 1.0 - u[1]))
            idx.append(key[k])
    return (np.array(pos, np.float32), np.array(nor, np.float32), np.array(uv, np.float32),
            np.array(idx, np.uint32 if len(pos) > 65535 else np.uint16))


def write_glb(out, pos, nor, uv, idx, img_bytes, mime):
    chunks, views, acc = bytearray(), [], []
    def add(data, target=None):
        while len(chunks) % 4: chunks.append(0)
        off = len(chunks); chunks.extend(data)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1
    def accessor(arr, typ, ctype, target, minmax=False):
        bv = add(arr.tobytes(), target)
        a = {'bufferView': bv, 'componentType': ctype, 'count': len(arr), 'type': typ}
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        acc.append(a); return len(acc) - 1
    ap = accessor(pos, 'VEC3', 5126, 34962, True)
    an = accessor(nor, 'VEC3', 5126, 34962)
    at = accessor(uv, 'VEC2', 5126, 34962)
    ai = accessor(idx, 'SCALAR', 5125 if idx.dtype == np.uint32 else 5123, 34963)
    bimg = add(img_bytes)
    gl = {
        'asset': {'version': '2.0', 'generator': 'block-96 tools/obj2glb.py'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'model'}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': ap, 'NORMAL': an, 'TEXCOORD_0': at}, 'indices': ai, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}],
        'textures': [{'source': 0, 'sampler': 0}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'bufferView': bimg, 'mimeType': mime}],
        'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': 0}],
    }
    while len(chunks) % 4: chunks.append(0)
    gl['buffers'][0]['byteLength'] = len(chunks)
    js = json.dumps(gl, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(chunks)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(chunks), 0x004E4942)); f.write(bytes(chunks))


def main():
    obj, tex, out = sys.argv[1:4]
    vs, vts, tris = read_obj(obj)
    pos, nor, uv, idx = build(vs, vts, tris)
    img = open(tex, 'rb').read()
    mime = 'image/png' if img[:4] == b'\x89PNG' else 'image/jpeg'
    write_glb(out, pos, nor, uv, idx, img, mime)
    size = pos.max(0) - pos.min(0)
    print(f'{out}: {len(idx)//3} triangles, {len(pos)} vertices, size {size.round(3).tolist()}, {mime}')


if __name__ == '__main__':
    main()
