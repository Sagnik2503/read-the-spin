"""Reading MakeHuman files (all CC0): meshes, morph targets, clothes, skeleton and skin weights."""
import json, re
import numpy as np

def obj(path):
    v, vt, faces, group = [], [], [], ''
    for l in open(path, encoding='utf8', errors='ignore'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g' or p[0] == 'o': group = p[1] if len(p) > 1 else ''
        elif p[0] == 'f':
            q = [(int(a.split('/')[0]) - 1, int(a.split('/')[1]) - 1 if '/' in a and a.split('/')[1] else 0) for a in p[1:]]
            faces.append((group, q))
    return np.array(v), np.array(vt or [[0, 0]]), faces

def target(path, n):
    d = np.zeros((n, 3))
    for l in open(path):
        p = l.split()
        if len(p) == 4 and p[0].isdigit(): d[int(p[0])] = [float(x) for x in p[1:]]
    return d

class Clothes:
    """A garment tied to the body: every vertex follows three body vertices plus an offset."""
    def __init__(self, path):
        self.scale, self.ref, self.w, self.d, self.hide = {}, [], [], [], set(); mode = ''
        for l in open(path, encoding='utf8', errors='ignore'):
            p = l.split()
            if not p or p[0].startswith('#'): continue
            if p[0] in ('x_scale', 'y_scale', 'z_scale'): self.scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3])); continue
            if p[0] == 'verts': mode = 'v'; continue
            if p[0] == 'delete_verts': mode = 'd'; p = p[1:]
            elif not re.match(r'^-?[\d.]+$', p[0]): mode = '' if mode == 'd' or p[0] in ('weights',) else mode; continue
            if mode == 'v':
                if len(p) == 1: self.ref.append([int(p[0])] * 3); self.w.append([1, 0, 0]); self.d.append([0, 0, 0])
                else: self.ref.append([int(x) for x in p[:3]]); self.w.append([float(x) for x in p[3:6]]); self.d.append([float(x) for x in p[6:9]] if len(p) > 6 else [0, 0, 0])
            elif mode == 'd':
                i = 0
                while i < len(p):
                    a = int(p[i])
                    if i + 2 < len(p) and p[i + 1] == '-': self.hide.update(range(a, int(p[i + 2]) + 1)); i += 3
                    else: self.hide.add(a); i += 1
        self.ref = np.array(self.ref); self.w = np.array(self.w); self.d = np.array(self.d)
    def fit(self, body):
        s = np.ones(3)
        for k, (a, b, den) in self.scale.items(): s[k] = abs(body[a][k] - body[b][k]) / den
        return (body[self.ref] * self.w[:, :, None]).sum(1) + self.d * s
    def weights(self, W):
        r = (W[self.ref] * self.w[:, :, None]).sum(1); r = np.maximum(r, 0); return r / np.maximum(r.sum(1, keepdims=True), 1e-9)

def skeleton(path, weights, n):
    s = json.load(open(path)); w = json.load(open(weights))['weights']; names = list(s['bones']); W = np.zeros((n, len(names)))
    for i, b in enumerate(names):
        for k, x in w.get(b, []): W[k, i] = x
    s2 = W.sum(1, keepdims=True); W = np.divide(W, s2, out=np.zeros_like(W), where=s2 > 0)
    def joint(body, bone, end='head'): return body[s['joints'][s['bones'][bone][end]]].mean(0)
    return names, W, joint
