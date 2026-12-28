"""Builds js/people.js from MakeHuman's CC0 body, clothes, hair, skins and eyes.
   python3 tools/build_people.py <folder with core/ and sys/> js/people.js      (needs numpy, scipy, pillow)
   core/: base.obj, default.mhskel, default_weights.mhw and the macro targets from the MakeHuman repository. sys/: the unpacked makehuman_system_assets_cc0.zip."""
import base64, io, json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from mh import *
from PIL import Image, ImageFilter
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
SRC, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]
FLIP = np.array([-.1, .1, -.1]) * 1.02          # decimetres facing +z  ->  metres facing -z, 1.76 m tall
ARM_UP, ARM_FORE, HEM = 1.09, 1.04, 0.135       # a little more reach; shorts end this far above the knee
SHIRT, PANTS, SHOES = 'male_casualsuit06', 'male_casualsuit06', 'shoes06'
base, bvt, bf = obj(SRC + 'core/base.obj'); NB = len(base); T = lambda n: target(SRC + 'core/' + n + '.target', NB)
U = 'universal-male-young-'; BUILD = T(U + 'averagemuscle-averageweight') * .3 + T(U + 'maxmuscle-averageweight') * .3 + T(U + 'averagemuscle-minweight') * .2 + T(U + 'maxmuscle-minweight') * .2
RACE = {k: T(k + '-male-young') for k in ('caucasian', 'asian', 'african')}
names, WB, JOINT = skeleton(SRC + 'core/default.mhskel', SRC + 'core/default_weights.mhw', NB)
unit = lambda a: a / np.linalg.norm(a)

# ---- our bones ----
BONES = ['pelvis', 'spine', 'spine1', 'chest', 'neck', 'head', 'eyeR', 'eyeL'] + [b + s for b in ('cl', 'ua', 'ub', 'el', 'f0', 'f1', 'f2', 'ha', 'tu', 'th', 'kn', 'ca', 'fo', 'to') for s in 'RL'] + [f'g{s}{f}{k}' for s in 'RL' for f in range(5) for k in range(3)]
BI = {b: i for i, b in enumerate(BONES)}
def joints(b):
    p = lambda n, e='head': JOINT(b, n, e) * FLIP; j = dict(Spine=p('spine04'), Spine1=p('spine03'), Spine2=p('spine01'), Neck=p('neck01'), Head=p('head'), REye=p('eye.R'), LEye=p('eye.L'), R_Clavicle=p('clavicle.R'), R_UpperArm=p('upperarm01.R'), R_Forearm=p('lowerarm01.R'), R_Hand=p('wrist.R'), R_Thigh=p('upperleg01.R'), R_Calf=p('lowerleg01.R'), R_Foot=p('foot.R'), R_Toe0=p('toe2-1.R'))
    for f in range(5):
        for k in range(3): j['R_Finger' + str(f) + ('' if not k else str(k))] = p(f'finger{f + 1}-{k + 1}.R')
    j['Tips'] = np.array([p(f'finger{f + 1}-3.R', 'tail') for f in range(5)]); return j

def stretch_arms(v, W, j):
    """Lengthen both arms along their bones."""
    v = v.copy(); j = dict(j); arm = [i for i, n in enumerate(names) if n.startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]; low = [i for i, n in enumerate(names) if n.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal'))]
    for s in (1, -1):
        m = np.array([s, 1, 1]); a, e, w = j['R_UpperArm'] * m, j['R_Forearm'] * m, j['R_Hand'] * m; side = v[:, 0] * s > 0
        for (p, q, k, g) in ((a, e, ARM_UP, arm), (e, w, ARM_FORE, low)):
            d = q - p; t = np.clip(((v - p) @ d) / (d @ d), 0, 1); v += np.outer(t * W[:, g].sum(1) * side * (k - 1), d)
            if s == 1:
                keys = [x for x in j if x.startswith('R_Finger') or x in ('R_Hand', 'Tips')] + (['R_Forearm'] if p is a else [])
                for x in keys: j[x] = j[x] + d * (k - 1)
            e, w = e + (d * (k - 1) if p is a else 0), w + d * (k - 1) if p is a else w
    return v, j

def map_weights(W, v, j):
    """MakeHuman's 163 bones -> ours. Twist and bend are spread along each limb, with a half-turned bone at elbow and knee, so nothing pinches."""
    G = lambda *k: W[:, [i for i, n in enumerate(names) if n.startswith(k) and not n.endswith(('.R', '.L'))]].sum(1); R = np.zeros((len(v), len(BONES))); ix = {n: i for i, n in enumerate(names)}
    trunk = G('root', 'spine') + W[:, [ix['pelvis.R'], ix['pelvis.L'], ix['breast.R'], ix['breast.L']]].sum(1); ys = [j['R_Thigh'][1] + .02, j['Spine'][1] + .02, j['Spine1'][1] + .03, j['Spine2'][1]]
    y = v[:, 1]; k = np.clip(np.interp(y, ys, [0, 1, 2, 3]), 0, 3); lo = np.minimum(np.floor(k), 2).astype(int); fr = k - lo; fr = fr * fr * (3 - 2 * fr); r = np.arange(len(v)); order = np.array([BI['pelvis'], BI['spine'], BI['spine1'], BI['chest']])
    np.add.at(R, (r, order[lo]), trunk * (1 - fr)); np.add.at(R, (r, order[lo + 1]), trunk * fr)
    neck = G('neck'); nt = np.clip((y - j['Neck'][1]) / (j['Head'][1] - j['Neck'][1]), 0, 1); R[:, BI['neck']] += neck * (1 - .5 * nt); R[:, BI['head']] += neck * .5 * nt
    sided = ('clavicle', 'shoulder', 'upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger', 'pelvis', 'breast', 'upperleg', 'lowerleg', 'foot', 'toe'); face = [i for i, n in enumerate(names) if not n.startswith(sided) and not n.startswith(('root', 'spine', 'neck'))]; R[:, BI['head']] += W[:, face].sum(1)
    for s, n in ((1, 'R'), (-1, 'L')):
        S = lambda *k: W[:, [i for i, q in enumerate(names) if q.startswith(k) and q.endswith('.' + n)]].sum(1); m = np.array([s, 1, 1]); at = lambda p, q: ((v - j[p] * m) @ ((j[q] - j[p]) * m)) / ((j[q] - j[p]) @ (j[q] - j[p])); P = lambda b, w: R.__setitem__((slice(None), BI[b + n]), R[:, BI[b + n]] + w); sm = lambda t, a, b: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (b - a), 0, 1))
        P('cl', S('clavicle', 'shoulder'))
        def limb(up, low, t, t2, parts, half, lows):
            b = np.minimum(up, low); P(half, 2 * b); u = up - b; w = low - b; k = sm(t, *parts[2]); P(parts[0], u * (1 - k)); P(parts[1], u * k)
            if len(lows) == 1: P(lows[0], w)
            else: q = np.clip(t2, 0, 1) * 2; P(lows[0], w * np.clip(1 - q, 0, 1)); P(lows[1], w * np.clip(1 - abs(q - 1), 0, 1)); P(lows[2], w * np.clip(q - 1, 0, 1))
        limb(S('upperarm'), S('lowerarm'), at('R_UpperArm', 'R_Forearm'), at('R_Forearm', 'R_Hand') * 1.12, ('ua', 'ub', (.1, .85)), 'el', ('f0', 'f1', 'f2'))
        limb(S('upperleg'), S('lowerleg'), at('R_Thigh', 'R_Calf'), None, ('tu', 'th', (.02, .55)), 'kn', ('ca',))
        P('ha', S('wrist', 'metacarpal')); P('fo', S('foot')); P('to', S('toe'))
        for f in range(5):
            for k in range(3): P(f'g{n}{f}{k}' if False else 'g', 0) if False else R.__setitem__((slice(None), BI[f'g{n}{f}{k}']), S(f'finger{f + 1}-{k + 1}'))
    return R / np.maximum(R.sum(1, keepdims=True), 1e-9)

# ---- mesh helpers ----
class Mesh:
    """Triangles over positions, with one uv per corner."""
    def __init__(self, p, tri, uv, W): self.p, self.tri, self.uv, self.W = p, tri, uv, W
def tris(faces, uvs, keep=None):
    t, u = [], []
    for g, q in faces:
        if keep and not keep(g, q): continue
        for a in range(1, len(q) - 1): c = (q[0], q[a], q[a + 1]); t.append([x[0] for x in c]); u.append([uvs[x[1]] for x in c])
    return np.array(t), np.array(u)
def tidy(m):
    used, inv = np.unique(m.tri, return_inverse=True); return Mesh(m.p[used], inv.reshape(-1, 3), m.uv, m.W[used])
def neighbours(m):
    e = np.concatenate([m.tri[:, [0, 1]], m.tri[:, [1, 2]], m.tri[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(m.p),) * 2).tocsr(); A.data[:] = 1; return sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def normals(p, tri):
    n = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]); o = np.zeros_like(p)
    for k in range(3): np.add.at(o, tri[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)
def split(m):
    """Every triangle into four."""
    e = np.sort(np.concatenate([m.tri[:, [0, 1]], m.tri[:, [1, 2]], m.tri[:, [2, 0]]]), 1); q, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); n = len(m.tri); a, b, c = inv[:n] + len(m.p), inv[n:2 * n] + len(m.p), inv[2 * n:] + len(m.p); t = m.tri; u = m.uv; ua, ub, uc = (u[:, 0] + u[:, 1]) / 2, (u[:, 1] + u[:, 2]) / 2, (u[:, 2] + u[:, 0]) / 2
    nn = normals(m.p, m.tri); mid = (m.p[q[:, 0]] + m.p[q[:, 1]]) / 2; d = m.p[q[:, 1]] - m.p[q[:, 0]]; mid = mid + (nn[q[:, 0]] * (-(nn[q[:, 0]] * d).sum(1, keepdims=True)) * -1 + nn[q[:, 1]] * -(nn[q[:, 1]] * d).sum(1, keepdims=True)) * -.125 * -1 if False else mid + ((nn[q[:, 1]] - nn[q[:, 0]]) * d).sum(1, keepdims=True) * (nn[q[:, 0]] + nn[q[:, 1]]) * .0625
    return Mesh(np.concatenate([m.p, mid]), np.concatenate([np.stack(x, 1) for x in ((t[:, 0], a, c), (a, t[:, 1], b), (c, b, t[:, 2]), (a, b, c))]), np.concatenate([np.stack(x, 1) for x in ((u[:, 0], ua, uc), (ua, u[:, 1], ub), (uc, ub, u[:, 2]), (ua, ub, uc))]), np.concatenate([m.W, (m.W[q[:, 0]] + m.W[q[:, 1]]) / 2]))
def cut(m, level):
    """Keep what is above level(p) = 0."""
    s = level(m.p); P, W, T3, UV, new = list(m.p), list(m.W), [], [], {}
    def cross(a, b, ua, ub):
        k = (min(a, b), max(a, b)); t = s[a] / (s[a] - s[b])
        if k not in new: new[k] = len(P); P.append(m.p[a] + (m.p[b] - m.p[a]) * t); W.append(m.W[a] + (m.W[b] - m.W[a]) * t)
        return new[k], ua + (ub - ua) * t
    for t, u in zip(m.tri, m.uv):
        poly = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            if s[a] >= 0: poly.append((a, u[i]))
            if (s[a] >= 0) != (s[b] >= 0): poly.append(cross(a, b, u[i], u[(i + 1) % 3]))
        for i in range(1, len(poly) - 1): T3.append([poly[0][0], poly[i][0], poly[i + 1][0]]); UV.append([poly[0][1], poly[i][1], poly[i + 1][1]])
    return tidy(Mesh(np.array(P), np.array(T3), np.array(UV), np.array(W)))
def rims(m):
    """Open edges, in the direction their triangle runs, with their uvs."""
    seen = {}
    for t, u in zip(m.tri, m.uv):
        for i in range(3): seen[(t[i], t[(i + 1) % 3])] = (u[i], u[(i + 1) % 3])
    return [(a, b, u) for (a, b), u in seen.items() if (b, a) not in seen]
def hem(m, where, depth, thick):
    """Fold the open edge inwards, so cloth has an edge you can see is thick and soft."""
    E = [e for e in rims(m) if where(m.p[e[0]]) and where(m.p[e[1]])]; ids = sorted({a for e in E for a in e[:2]}); n = normals(m.p, m.tri); P, W = list(m.p), list(m.W); T3, UV = list(m.tri), list(m.uv); last = {i: i for i in ids}
    inn = {}
    for i in ids: up = depth[i] if isinstance(depth, dict) else depth(m.p[i]); q = n[i] - up * (n[i] @ up); inn[i] = (up, -unit(q))
    for a, b in ((.0, .45), (.0015, 1), (.022, 1.1)):
        cur = {}
        for i in ids: up, d = inn[i]; cur[i] = len(P); P.append(m.p[i] + up * a + d * thick * b - (up * .0015 if b == .45 else 0)); W.append(m.W[i])
        for x, y, u in E: T3 += [[last[y], last[x], cur[x]], [last[y], cur[x], cur[y]]]; UV += [[u[1], u[0], u[0]], [u[1], u[0], u[1]]]
        last = cur
    return Mesh(np.array(P), np.array(T3), np.array(UV), np.array(W))
def relax(m, n, k=.5, mask=None):
    A = neighbours(m); p = m.p.copy()
    for i in range(n):
        for f in (k, -k * 1.03): d = (A @ p - p) * f; p += d if mask is None else d * mask[:, None]
    m.p = p; return m
def soften(m, n):
    A = neighbours(m)
    for _ in range(n): m.W = m.W * .5 + (A @ m.W) * .5
    return m

# ---- pictures ----
def raster(m, w, h):
    """Which triangle and where on it, for every pixel of the picture."""
    I = np.full((h, w), -1); B = np.zeros((h, w, 3)); uv = m.uv * [w, -h] + [0, h]
    for i, t in enumerate(uv):
        x0, y0 = np.floor(t.min(0) - 1).astype(int); x1, y1 = np.ceil(t.max(0) + 1).astype(int); x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
        if x1 <= x0 or y1 <= y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = np.linalg.det(np.array([t[1] - t[0], t[2] - t[0]]))
        if abs(d) < 1e-9: continue
        a = ((X - t[0][0]) * (t[2][1] - t[0][1]) - (Y - t[0][1]) * (t[2][0] - t[0][0])) / d; b = ((t[1][0] - t[0][0]) * (Y - t[0][1]) - (t[1][1] - t[0][1]) * (X - t[0][0])) / d; ok = (a >= -.02) & (b >= -.02) & (a + b <= 1.02); I[y0:y1, x0:x1][ok] = i; B[y0:y1, x0:x1][ok] = np.stack([1 - a - b, a, b], -1)[ok]
    return I, B
def bleed(img, ok, n=None):
    """Fill the pixels nobody uses from the nearest used one, so mipmaps show no seams and the file stays small."""
    ix = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True); out = img[ix[0], ix[1]]
    if n is None: return out
    d = ndimage.distance_transform_edt(~ok); far = np.clip((d - n) / n, 0, 1)[..., None]; return out * (1 - far) + img[ok].reshape(-1, img.shape[-1]).mean(0) * far
load = lambda p, s=None, mode='RGB': np.asarray((lambda i: i.resize(s, Image.LANCZOS) if s else i)(Image.open(SRC + 'sys/' + p).convert(mode))).astype(float) / 255
def webp(a, q): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6, alpha_quality=80); return base64.b64encode(b.getvalue()).decode()
def bumps(h, k): gx = ndimage.sobel(h, 1) * k; gy = ndimage.sobel(h, 0) * k; n = np.stack([-gx, gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
lum = lambda a: a[..., :3] @ [.3, .59, .11]

SHARED = None
def person(o):
    global SHARED
    body = base + BUILD + sum(RACE[k] * w for k, w in o['race'].items()); v = body * FLIP; j = joints(body); v, j = stretch_arms(v, WB, j); W = map_weights(WB, v, j)
    shoe = Clothes(SRC + f'sys/clothes/{SHOES}/{SHOES}.mhclo'); fitted = lambda c: c.fit(v / FLIP) * FLIP; lift = np.array([0, -fitted(shoe)[:, 1].min(), 0]); mid = np.array([0, 0, -j['R_Thigh'][2]]); v = v + lift + mid; j = {k: x + lift + mid for k, x in j.items()}
    if SHARED is None: SHARED = j
    else: # both players share one skeleton: ease this body onto it
        flipx = np.array([-1, 1, 1]); f = {'spine': 'Spine', 'spine1': 'Spine1', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head', 'cl': 'R_Clavicle', 'ua': 'R_UpperArm', 'el': 'R_Forearm', 'f0': 'R_Forearm', 'f2': 'R_Hand', 'ha': 'R_Hand', 'tu': 'R_Thigh', 'kn': 'R_Calf', 'ca': 'R_Calf', 'fo': 'R_Foot', 'to': 'R_Toe0'}; D = np.zeros((len(BONES), 3)); mean = lambda a, b: (a + b) / 2
        d = {k: SHARED[k] - j[k] for k in SHARED if k != 'Tips'}; d2 = {'pelvis': d['R_Thigh'] * [0, 1, 1], 'eyeR': d['Head'], 'eyeL': d['Head'], 'ub': mean(d['R_UpperArm'], d['R_Forearm']), 'f1': mean(d['R_Forearm'], d['R_Hand']), 'th': mean(d['R_Thigh'], d['R_Calf'])}
        for b, i in BI.items():
            s = b[-1] if b[:-1] in list(f) + list(d2) else ''; q = b[:-1] if s in 'RL' and s and b not in d2 and b not in f else b
            if b.startswith('g'): x = d['R_Finger' + b[2] + ('' if b[3] == '0' else b[3])]; s = b[1]
            else: x = d[f[q]] if q in f else d2[q]
            D[i] = x * flipx if s == 'L' and not b.startswith('eye') else x
        v = v + W @ D
    j = SHARED; B = v / FLIP; suit = Clothes(SRC + f'sys/clothes/{SHIRT}/{SHIRT}.mhclo'); parts = {}; knee = j['R_Calf']; thigh = j['R_Thigh']
    hem_y = lambda p: knee[1] + HEM + .16 * (np.abs(p[:, 0]) - knee[0]) * -.35 # the hem hangs a touch lower on the outside
    # Clothes: shirt and trousers come as one mesh. The trousers become shorts.
    sv, svt, sf = obj(SRC + f'sys/clothes/{SHIRT}/{SHIRT}.obj'); sp = suit.fit(B) * FLIP; sw = suit.weights(W); t, u = tris(sf, svt); both = Mesh(sp, t, u, sw); n, lab = sparse.csgraph.connected_components(neighbours(both)); low = np.array([sp[lab == k][:, 1].min() for k in range(n)]); isP = low[lab] < knee[1]
    pants = tidy(Mesh(sp, t[isP[t[:, 0]]], u[isP[t[:, 0]]], sw)); shirt = tidy(Mesh(sp, t[~isP[t[:, 0]]], u[~isP[t[:, 0]]], sw))
    pants = cut(pants, lambda p: p[:, 1] - hem_y(p)); pants = split(pants); crotch = thigh[1] - .075
    p = pants.p; edge = np.zeros(len(p)); 
    for a, b, _ in rims(pants): edge[[a, b]] = 1
    relax(pants, 6, mask=1 - edge); p = pants.p; k = np.clip((thigh[1] + .02 - p[:, 1]) / (thigh[1] + .02 - knee[1] - HEM), 0, 1); s = np.sign(p[:, 0]); tt = np.clip((thigh[1] - p[:, 1]) / (thigh[1] - knee[1]), 0, 1); axis = np.stack([s * (thigh[0] + (knee[0] - thigh[0]) * tt), p[:, 1], thigh[2] + (knee[2] - thigh[2]) * tt], 1); r = p - axis; r[:, 1] = 0; rl = np.maximum(np.linalg.norm(r, axis=1), 1e-6); a = np.arctan2(r[:, 0] * s, r[:, 2]); inner = np.clip(-r[:, 0] * s / rl, 0, 1)
    grow = .005 + .030 * k ** 1.15 * (1 - .5 * inner) + k ** 2 * (.0045 * np.sin(3 * a + .6 + s) + .003 * np.sin(5 * a + 2 + 7 * p[:, 1]) + .0016 * np.sin(8 * a - 1 + s * 2)); p = p + r / rl[:, None] * grow[:, None]; near = (p[:, 1] < crotch) & (p[:, 0] * s < .006); p[near, 0] = s[near] * .006; pants.p = p
    soften(pants, 9); pants = hem(pants, lambda q: q[1] < crotch, lambda q: unit(np.array([np.sign(q[0]) * (thigh[0] - knee[0]), thigh[1] - knee[1], 0])), .0035)
    # Shirt: a sports cut, hanging free of the body, with folded hems.
    shirt = split(shirt); q = shirt.p; nn = normals(q, shirt.tri); fall = np.clip((j['Spine2'][1] - q[:, 1]) / (j['Spine2'][1] - thigh[1]), 0, 1); core = np.abs(q[:, 0]) < .24; a = np.arctan2(q[:, 0], q[:, 2]); nh = nn * [1, .0, 1]; shirt.p = q + nh * ((.003 + .013 * fall ** 1.2 + fall ** 2 * (.004 * np.sin(4 * a + 1) + .0025 * np.sin(7 * a + 6 * q[:, 1]))) * core + .0045 * ~core)[:, None]
    for n in 'RL': # the shirt hangs from the hips, not from the thighs
        for b in ('tu', 'th'): m = shirt.W[:, BI[b + n]] * .6; shirt.W[:, BI[b + n]] -= m; shirt.W[:, BI['pelvis']] += m
    waist = shirt.p[:, 1].min(); shirt = cut(shirt, lambda p: p[:, 1] - waist - .03 - .012 * np.exp(-(p[:, 0] / .07) ** 2)); soften(shirt, 6); arm = unit(j['R_Forearm'] - j['R_UpperArm'])
    shirt = hem(shirt, lambda q: q[1] < thigh[1] + .12 or abs(q[0]) > .2, lambda q: np.array([0, 1., 0]) if abs(q[0]) < .2 else -arm * [np.sign(q[0]), 1, 1], .003)
    # Body: only the skin that shows.
    hide = set(suit.hide) | set(shoe.hide); hd = np.zeros(NB, bool); hd[list(hide)] = True; leg = (v[:, 1] < knee[1] + HEM + .03) & (np.abs(v[:, 0]) < .4); shoeonly = np.zeros(NB, bool); shoeonly[list(shoe.hide)] = True; hd[leg] = shoeonly[leg]
    t, u = tris(bf, bvt, lambda g, q: g == 'body'); nb = normals(v, t); keep = ~hd[t].all(1); skin = Mesh(v, t[keep], u[keep], W); 
    # Mouth, throat and the backs of the eye sockets are never seen.
    skin = tidy(skin); ns = lambda m, src, full: full
    sh_v, sh_t, sh_f = obj(SRC + f'sys/clothes/{SHOES}/{SHOES}.obj'); t, u = tris(sh_f, sh_t); shw = shoe.weights(W); sock = np.zeros(len(sh_v), bool); sock[t[(u[..., 0].mean(1) > .75) & (u[..., 1].mean(1) < .17)]] = True; shp = shoe.fit(B) * FLIP
    for s, n in ((1, 'R'), (-1, 'L')): # the shoe is stiff and stays on the foot; the sock stretches between shoe and shin
        on = shp[:, 0] * s > 0; toe = shw[:, BI['to' + n]].copy(); up = np.clip((shp[:, 1] - j['R_Foot'][1] + .012) / .05, 0, 1); up = up * up * (3 - 2 * up) * sock; shw[on] = 0; shw[on, BI['ca' + n]] = up[on]; shw[on, BI['to' + n]] = (toe * (1 - up))[on]; shw[on, BI['fo' + n]] = ((1 - toe) * (1 - up))[on]
    shoes = tidy(Mesh(shp, t, u, shw))
    ey = Clothes(SRC + 'sys/eyes/high-poly/high-poly.mhclo'); ev, et, ef = obj(SRC + 'sys/eyes/high-poly/high-poly.obj'); t, u = tris(ef, et); ep = ey.fit(B) * FLIP; ew = np.zeros((len(ep), len(BONES))); ew[ep[:, 0] > 0, BI['eyeR']] = 1; ew[ep[:, 0] <= 0, BI['eyeL']] = 1; eyes = tidy(Mesh(ep, t, u, ew))
    # Hair, brows and lashes share one picture: hair on top, the two strips below.
    HW, HH, cards = 1024, 1280, []; atlas = np.zeros((HH, HW, 4)); slots = {'hair': (0, 0, 1024, 1024), 'brow': (0, 1024, 512, 256), 'lash': (512, 1024, 512, 256)}
    for kind, folder in (('hair', o.get('hair') and 'hair/' + o['hair']), ('brow', 'eyebrows/' + o['brow']), ('lash', 'eyelashes/' + o['lash'])):
        if not folder: continue
        nm = folder.split('/')[1]; c = Clothes(SRC + f'sys/{folder}/{nm}.mhclo'); hv, ht, hf = obj(SRC + f'sys/{folder}/{nm}.obj'); t, u = tris(hf, ht); hw = np.zeros((len(hv), len(BONES))); hw[:, BI['head']] = 1; x, y, w, h = slots[kind]; files = [f for f in os.listdir(SRC + 'sys/' + folder) if f.endswith('.png') and 'normal' not in f]
        img = load(folder + '/' + files[0], (w, h), 'RGBA'); rgb, al = img[..., :3], img[..., 3:]; rgb = bleed(rgb, al[..., 0] > .5) if (al[..., 0] > .5).any() else rgb
        g = lum(rgb)[..., None]; rgb = np.clip(g / max(g[al[..., 0] > .5].mean() if (al[..., 0] > .5).any() else .3, .02), .25, 2.4) * np.array(o['hairColour']) * (1 if kind == 'hair' else .7); atlas[y:y + h, x:x + w] = np.concatenate([rgb, al], -1); hp = c.fit(B) * FLIP
        if kind == 'hair': hp = hp + normals(hp, t) * .0015
        cards.append(tidy(Mesh(hp, t, u * [w / HW, h / HH] + [x / HW, 1 - (y + h) / HH], hw)))
    # ---- pictures ----
    tex = {}; N = 2048; I, _ = raster(skin, N, N); ok = I >= 0; img = load('skins/' + o['skin'], (N, N)); fine = lum(img); det = fine - ndimage.gaussian_filter(fine, 5); img = np.clip(img * np.array(o.get('tone', (1, 1, 1))), 0, 1); ok2 = ndimage.binary_erosion(ok, iterations=1)
    if o.get('hair'):
        h = cards[0]; al = atlas[..., 3]; uvp = (np.clip(h.uv.mean(1) * [HW, -HH] + [0, HH], 0, [HW - 1, HH - 1])).astype(int); cen = h.p[h.tri].mean(1)[al[uvp[:, 1], uvp[:, 0]] > .5]; _, Bc = raster(skin, N, N); tp = skin.p[skin.tri]; hd = ok & (tp[np.maximum(I, 0)][..., 0, 1] > j['Head'][1]); q = (tp[I[hd]] * Bc[hd][..., None]).sum(1); d = cKDTree(cen).query(q)[0]; grain = ndimage.gaussian_filter(np.random.default_rng(5).standard_normal((N, N)), 1.1)[hd]; grain /= grain.std(); k = np.clip(1.25 - d / .013, 0, 1) * np.clip(.78 + .16 * grain, 0, 1); img[hd] = img[hd] * (1 - k[:, None]) + np.array(o['hairColour']) * 1.15 * k[:, None]
    tex['skin'] = webp(bleed(img, ok2, 14), 84)
    rng = np.random.default_rng(3); pores = ndimage.gaussian_filter(rng.standard_normal((N, N)), 1.3); pores /= pores.std(); nor = bumps(ndimage.gaussian_filter(np.clip(det, -.05, .05), .8) * 5 + pores * .035, .55); nor = np.asarray(Image.fromarray((nor * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)) / 255.; ok1 = ok[::2, ::2]; tex['skinN'] = webp(np.where(ok1[..., None], nor, [.5, .5, 1]), 78)
    fold, ao = load(f'clothes/{SHIRT}/{SHIRT}_normal.png'), lum(load(f'clothes/{SHIRT}/{SHIRT}_ao.png'))
    def cloth(m, paint, name, w, q=82):
        lo, hi = m.uv.reshape(-1, 2).min(0) - .004, m.uv.reshape(-1, 2).max(0) + .004; lo, hi = np.maximum(lo, 0), np.minimum(hi, 1); h = int(round(w * (hi - lo)[1] / (hi - lo)[0] / 4) * 4); x0, x1, y0, y1 = [int(z * 2048) for z in (lo[0], hi[0], 1 - hi[1], 1 - lo[1])]
        crop = lambda a: np.asarray(Image.fromarray((np.clip(a[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) / 255.; m.uv = (m.uv - lo) / (hi - lo); I, Bc = raster(m, w, h); ok = I >= 0; tp = m.p[m.tri]; pos = (tp[np.maximum(I, 0)] * Bc[..., None]).sum(2); shade = .8 + .2 * crop(ao); f = crop(fold); 
        col = paint(pos) * np.clip(shade, .78, 1)[..., None]; tex[name] = webp(bleed(col, ok), q); tex[name + 'N'] = webp(bleed(f, ok), 84)
    J = {k: np.array(x) for k, x in j.items() if k != 'Tips'}; c1, c2, c3 = [np.array(c) for c in o['kit']]
    cuff = max((( (shirt.p * [1, 1, 1])[:, :] - J['R_UpperArm']) @ arm)[shirt.p[:, 0] > .2]); neckline = [shirt.p[e[0]] for e in rims(shirt) if shirt.p[e[0]][1] > J['Spine2'][1] + .05 and abs(shirt.p[e[0]][0]) < .13]; tree = cKDTree(np.array(neckline)) if neckline else None
    def kit(p):
        m = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1); c = np.broadcast_to(c1, p.shape).copy(); mix = lambda k, x: c * (1 - k[..., None]) + x * k[..., None]; st = lambda x, e=.0012: np.clip(x / e + .5, 0, 1); along = (m - J['R_UpperArm']) @ arm; sleeve = m[..., 0] > .2
        # Dark side panels that taper to the armpit, edged in white; white collar and cuffs.
        w = .016 + .035 * np.clip((J['R_UpperArm'][1] - .06 - p[..., 1]) / .45, 0, 1); d = w - np.abs(p[..., 2] - (J['Spine1'][2] - .012 + .0)); side = (m[..., 0] > .09) & (p[..., 1] < J['R_UpperArm'][1] - .05) & (m[..., 0] < .195); c = mix(st(d) * side, c3); c = mix(st(d - .004) * side, c2)
        c = mix(st(along - (cuff - .0165)) * sleeve, c2)
        if tree is not None: dn = tree.query(p.reshape(-1, 3))[0].reshape(p.shape[:-1]); c = mix(st(.015 - dn), c2)
        return c
    def short(p): # plain, with a thin stripe down the outside
        c = np.broadcast_to(np.array(o['shorts']), p.shape).copy(); d = .006 - np.abs(p[..., 2] - (thigh[2] + (knee[2] - thigh[2]) * (thigh[1] - p[..., 1]) / (thigh[1] - knee[1]))); k = np.clip(d / .0012 + .5, 0, 1) * (np.abs(p[..., 0]) > thigh[0] + .02); return c * (1 - k[..., None]) + c1 * k[..., None]
    cloth(shirt, kit, 'shirt', 1536); cloth(pants, short, 'shorts', 1024)
    img = load(f'clothes/{SHOES}/{SHOES}_diffuse.png'); H, Wd = img.shape[:2]; y0, y1, x0, x1 = int(H * .795), int(H * .845), int(Wd * .465), int(Wd * .515); dy = int(H * .055); img[y0:y1, x0:x1] = img[y0 - dy:y1 - dy, x0:x1]; y0, y1, x0, x1 = int(H * .385), int(H * .46), int(Wd * .41), int(Wd * .53); img[y0:y1, x0:x1] = img[y0:y1, x0 - int(Wd * .13):x1 - int(Wd * .13)] # makers' marks painted out
    hi, lo2 = img.max(-1), img.min(-1); blue = np.clip((img[..., 2] - img[..., 0]) / np.maximum(hi, .05) * 1.6, 0, 1)[..., None] * (hi > .08)[..., None]; blue[int(H * .84):, int(Wd * .74):] = 0; g = lum(img)[..., None]; shoe_c = np.array(o['shoe']); img = img * (1 - blue) + np.clip(g / .22, .35, 1.9) ** .7 * shoe_c * blue; sock = np.s_[int(H * .84):, int(Wd * .74):]; img[sock] = np.clip(lum(img)[sock][..., None] * 1.45, 0, 1) * [1, 1, .985]; tex['shoes'] = webp(img, 84)
    tex['hair'] = webp(atlas, 82); tex['eyes'] = webp(load('eyes/materials/' + o['eye'], (512, 512), 'RGBA'), 88)
    # ---- one mesh, one material per part ----
    P, Nn, UV, WW, IX, sizes, at = [], [], [], [], [], [], 0
    vis = normals(v, tris(bf, bvt, lambda g, q: g == 'body')[0]); order = [[skin], [shirt], [pants], [shoes], cards, [eyes]]
    for group in order:
        count = 0
        for m in group:
            nrm = normals(m.p, m.tri)
            if m is skin: _, i = cKDTree(v[:13380]).query(m.p); nrm = vis[i] # normals of the whole body, so there is no edge where skin meets cloth
            if m in cards and m is cards[0] and o.get('hair'): c0 = J['Head'] + [0, .06, .01]; nrm = nrm * .5 + unit(m.p.mean(0) - c0) * 0 + (m.p - c0) / np.linalg.norm(m.p - c0, axis=1, keepdims=True) * .7; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
            key = np.concatenate([m.tri.reshape(-1, 1).astype(float), np.round(m.uv.reshape(-1, 2), 5)], 1); q, inv = np.unique(key, axis=0, return_inverse=True); i = q[:, 0].astype(int); P.append(m.p[i]); Nn.append(nrm[i]); UV.append(q[:, 1:]); WW.append(m.W[i]); IX.append(inv.ravel() + at); at += len(i); count += len(m.tri) * 3
        sizes.append(count)
    P, Nn, UV, WW, IX = [np.concatenate(x) for x in (P, Nn, UV, WW, IX)]; top = np.argsort(-WW, 1)[:, :4]; w = np.take_along_axis(WW, top, 1); w = w / w.sum(1, keepdims=True); wi = np.floor(w * 255 + .5); wi[:, 0] += 255 - wi.sum(1); assert at < 65536; b64 = lambda a, t: base64.b64encode(a.astype(t).tobytes()).decode()
    print(o['skin'], 'vertices', at, 'triangles', len(IX) // 3, dict(zip(['skin', 'shirt', 'shorts', 'shoes', 'hair', 'eyes'], sizes)), {k: len(x) // 1024 for k, x in tex.items()})
    return dict(n=at, pos=b64(np.round(P * 15000), '<i2'), nor=b64(np.round(np.clip(Nn, -1, 1) * 127), 'i1'), uv=b64(np.round(np.clip(UV, 0, 1) * 65535), '<u2'), si=b64(top, 'u1'), sw=b64(wi, 'u1'), idx=b64(IX, '<u2'), parts=sizes, tex=tex), v, W

if __name__ == '__main__':
    lin = lambda h: [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    you, v, W = person(dict(race=dict(caucasian=.85, asian=.15), skin='young_caucasian_male2/young_lightskinned_male_diffuse2.png', hair='short01', tone=(1.0, .93, .86), hairColour=(.15, .095, .06), brow='eyebrow010', lash='eyelashes01', eye='brown_eye.png', kit=[lin('ffb80f'), lin('ffffff'), lin('1d2b3a')], shorts=lin('1b2530'), shoe=lin('28384a')))
    cpu, _, _ = person(dict(race=dict(african=.8, caucasian=.2), skin='young_african_male/young_darkskinned_male_diffuse.png', tone=(1.18, 1.16, 1.14), hair=None, hairColour=(.055, .042, .035), brow='eyebrow012', lash='eyelashes01', eye='brown_eye.png', kit=[lin('e02a22'), lin('ffffff'), lin('231f2b')], shorts=lin('20222b'), shoe=lin('b7302b')))
    j = SHARED; thick, tips = {}, {}
    for f in range(5): # half-thickness of each finger at its three joints
        c = [j['R_Finger' + str(f) + ('' if not k else str(k))] for k in range(3)] + [j['Tips'][f]]; own = W[:, [BI[f'gR{f}{k}'] for k in range(3)]].sum(1) > .55; q = v[own]; r = []
        for a, b, at in ((0, 1, .75), (1, 2, .6), (2, 3, .6)): d = c[b] - c[a]; t = ((q - c[a]) @ d) / (d @ d); near = np.abs(t - at) < .3; dist = np.linalg.norm(q - c[a] - np.outer(t, d), axis=1)[near]; r.append(float(np.median(dist)) if near.any() else .006)
        d = unit(c[3] - c[2]); thick[f] = r; tips[f] = float(((q - c[2]) @ d).max())
    J = {k: [round(float(a), 5) for a in x] for k, x in j.items() if k != 'Tips'}; J['Pelvis'] = [0, J['R_Thigh'][1], J['R_Thigh'][2]]; J['Spine'][0] = J['Spine1'][0] = J['Spine2'][0] = J['Neck'][0] = J['Head'][0] = 0; g = lambda a, b: round(float(np.linalg.norm(np.array(J[a]) - J[b])), 4); d = lambda a, b: [round(J[b][1] - J[a][1], 4), round(J[b][2] - J[a][2], 4)]
    print('BONE', dict(hip=J['R_Thigh'][0], hipY=J['R_Thigh'][1], thigh=g('R_Thigh', 'R_Calf'), shin=g('R_Calf', 'R_Foot'), upper=g('R_UpperArm', 'R_Forearm'), fore=g('R_Forearm', 'R_Hand'), spine=[d('Pelvis', 'Spine'), d('Spine', 'Spine1'), d('Spine1', 'Spine2')], shoulder=[round(a - b, 4) for a, b in zip(J['R_UpperArm'], J['Spine2'])], neck=d('Spine2', 'Neck'), head=d('Neck', 'Head'), ankle=[J['R_Foot'][1], round(J['R_Foot'][2] - J['R_Toe0'][2], 4)])); print('thick', thick, 'tips', tips)
    head = "/* Two fictional players built by tools/build_people.py from MakeHuman's body, clothes, hair, skins and eyes, all released under CC0 1.0 (see lib/MAKEHUMAN-LICENSE.txt).\n   Colours are our own, makers' marks were removed, and the shorts were cut and shaped from trousers. Packed: positions, skin weights and pictures as base64. Not meant to be edited by hand. */\nwindow.TT = window.TT || {};\nTT.people = "
    open(OUT, 'w').write(head + json.dumps(dict(bones=BONES, joints=J, tips=tips, thick=thick, you=you, cpu=cpu), separators=(',', ':')) + ';\n'); print('size', os.path.getsize(OUT) // 1024, 'KB')
