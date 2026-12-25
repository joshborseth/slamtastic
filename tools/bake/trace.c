/* Follows light around a map: every triangle of walls, ground and props, the sky picture, the sun and the lamps.
 * tools/bake.ts builds it, writes what there is into one file, and reads the light back from another.
 * trace <in> <out> <threads>
 */
#include <immintrin.h>
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } V;
static inline V v3(float x, float y, float z) { return (V){x, y, z}; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float k) { return v3(a.x * k, a.y * k, a.z * k); }
static inline V tint(V a, V b) { return v3(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V unit(V a) { float l = sqrtf(dot(a, a)); return l > 0 ? mul(a, 1 / l) : v3(0, 1, 0); }
static inline float lum(V a) { return a.x * 0.2126f + a.y * 0.7152f + a.z * 0.0722f; }

/* ---- What comes in ---- */
typedef struct { V p[3]; float uv[6]; V color[3]; int32_t pic, owner; } Tri; /* pic: -1 none, -2 it shines in its colour. owner: the prop it belongs to, or -1 */
typedef struct { int32_t w, h, leaf, at; } Pic;
typedef struct { V at, color; float reach; } Lamp;
typedef struct { V p, n; } Spot;
typedef struct { V p, half; int32_t owner; } Probe;
typedef struct { int32_t x, y, w, h; } Patch;
static struct { int32_t mark, tris, pics, texels, lamps, spots, probes, patches, skyW, skyH, rays, probeRays, atlasW, atlasH, probeSpread, spare; } H;
static struct { V sun, sunColor; float skyPower, skyTurn, water; V floor; } S; /* floor: what every surface gives back in the darkest corner, so nobody can hide in black */
static Tri *tris; static Pic *pics; static uint8_t *pixels; static Lamp *lamps; static Spot *spots; static int32_t *texel; static Probe *probes; static Patch *patches; static float *sky;
static float toLinear[256];

/* ---- A tree of boxes, eight at a time ---- */
typedef struct { float lo[3][8], hi[3][8]; int32_t child[8]; } Node; /* child: a node, or ~a block of triangles */
typedef struct { float o[3][8], a[3][8], b[3][8]; int32_t id[8]; } Block;
static Node *nodes; static Block *blocks; static int nodeCount, blockCount;
typedef struct { V lo, hi; } Box;
static Box *boxes; static V *mids; static int32_t *order;
static inline void grow(Box *b, Box c) {
  b->lo = v3(fminf(b->lo.x, c.lo.x), fminf(b->lo.y, c.lo.y), fminf(b->lo.z, c.lo.z)); b->hi = v3(fmaxf(b->hi.x, c.hi.x), fmaxf(b->hi.y, c.hi.y), fmaxf(b->hi.z, c.hi.z));
}
static inline float area(Box b) { V d = sub(b.hi, b.lo); return d.x < 0 ? 0 : d.x * d.y + d.y * d.z + d.z * d.x; }
static const Box EMPTY = {{1e30f, 1e30f, 1e30f}, {-1e30f, -1e30f, -1e30f}};
static inline float axis(V v, int a) { return a == 0 ? v.x : a == 1 ? v.y : v.z; }

typedef struct { Box box; int from, to; } Range;
static int split(Range r, Range out[2]) {
  int n = r.to - r.from;
  if (n <= 8) return 0;
  Box c = EMPTY;
  for (int i = r.from; i < r.to; i++) grow(&c, (Box){mids[order[i]], mids[order[i]]});
  float best = 1e30f; int ba = -1, bb = 0; enum { BINS = 16 };
  for (int a = 0; a < 3; a++) {
    float lo = axis(c.lo, a), w = axis(c.hi, a) - lo;
    if (w < 1e-6f) continue;
    Box bin[BINS]; int cnt[BINS] = {0};
    for (int i = 0; i < BINS; i++) bin[i] = EMPTY;
    for (int i = r.from; i < r.to; i++) { int k = (int)((axis(mids[order[i]], a) - lo) / w * BINS * 0.9999f); grow(&bin[k], boxes[order[i]]); cnt[k]++; }
    float right[BINS]; int rc[BINS]; Box b = EMPTY; int m = 0;
    for (int i = BINS - 1; i > 0; i--) { grow(&b, bin[i]); m += cnt[i]; right[i] = area(b); rc[i] = m; }
    b = EMPTY; m = 0;
    for (int i = 0; i < BINS - 1; i++) { grow(&b, bin[i]); m += cnt[i]; float cost = area(b) * ((m + 7) / 8) + right[i + 1] * ((rc[i + 1] + 7) / 8); if (m && rc[i + 1] && cost < best) { best = cost; ba = a; bb = i; } }
  }
  int mid;
  if (ba < 0) mid = r.from + n / 2;
  else {
    float lo = axis(c.lo, ba), w = axis(c.hi, ba) - lo;
    int i = r.from, j = r.to;
    while (i < j) { int k = (int)((axis(mids[order[i]], ba) - lo) / w * BINS * 0.9999f); if (k <= bb) i++; else { j--; int32_t t = order[i]; order[i] = order[j]; order[j] = t; } }
    mid = i;
  }
  for (int s = 0; s < 2; s++) {
    out[s].from = s ? mid : r.from; out[s].to = s ? r.to : mid; out[s].box = EMPTY;
    for (int i = out[s].from; i < out[s].to; i++) grow(&out[s].box, boxes[order[i]]);
  }
  return 1;
}
static int32_t build(Range r) {
  if (r.to - r.from <= 8) {
    Block *b = &blocks[blockCount];
    memset(b, 0, sizeof *b);
    for (int k = 0; k < 8; k++) {
      b->id[k] = -1;
      if (r.from + k >= r.to) continue;
      int id = order[r.from + k]; Tri *t = &tris[id]; V a = sub(t->p[1], t->p[0]), c = sub(t->p[2], t->p[0]);
      b->id[k] = id;
      b->o[0][k] = t->p[0].x; b->o[1][k] = t->p[0].y; b->o[2][k] = t->p[0].z; b->a[0][k] = a.x; b->a[1][k] = a.y; b->a[2][k] = a.z; b->b[0][k] = c.x; b->b[1][k] = c.y; b->b[2][k] = c.z;
    }
    return ~blockCount++;
  }
  Range kids[8]; int n = 1; kids[0] = r;
  while (n < 8) {
    int pick = -1; float big = 0;
    for (int i = 0; i < n; i++) if (kids[i].to - kids[i].from > 8 && area(kids[i].box) > big) { big = area(kids[i].box); pick = i; }
    if (pick < 0) break;
    Range two[2]; split(kids[pick], two);
    kids[pick] = two[0]; kids[n++] = two[1];
  }
  int me = nodeCount++;
  for (int i = 0; i < 8; i++) {
    Box b = i < n ? kids[i].box : EMPTY;
    nodes[me].lo[0][i] = b.lo.x; nodes[me].lo[1][i] = b.lo.y; nodes[me].lo[2][i] = b.lo.z; nodes[me].hi[0][i] = b.hi.x; nodes[me].hi[1][i] = b.hi.y; nodes[me].hi[2][i] = b.hi.z;
    nodes[me].child[i] = 0;
  }
  for (int i = 0; i < n; i++) { int32_t c = build(kids[i]); nodes[me].child[i] = c; }
  return me;
}

/* ---- Rays ---- */
static inline V colorAt(const Tri *t, float u, float v, float *alpha) {
  float w = 1 - u - v;
  V c = add(add(mul(t->color[0], w), mul(t->color[1], u)), mul(t->color[2], v));
  *alpha = 1;
  if (t->pic >= 0) {
    const Pic *p = &pics[t->pic];
    float s = t->uv[0] * w + t->uv[2] * u + t->uv[4] * v, q = t->uv[1] * w + t->uv[3] * u + t->uv[5] * v;
    int x = (int)((s - floorf(s)) * p->w), y = (int)((q - floorf(q)) * p->h);
    const uint8_t *px = pixels + p->at + ((y < p->h ? y : p->h - 1) * p->w + (x < p->w ? x : p->w - 1)) * 4;
    c = tint(c, v3(toLinear[px[0]], toLinear[px[1]], toLinear[px[2]])); *alpha = px[3] / 255.0f;
  }
  return c;
}
typedef struct { float t, u, v; int id; } Hit;
/* The nearest triangle along a ray. With `any`, any triangle will do. `skip` is a prop to look through. */
static Hit trace(V o, V d, float far, int any, int skip) {
  Hit h = {far, 0, 0, -1};
  __m256 ox = _mm256_set1_ps(o.x), oy = _mm256_set1_ps(o.y), oz = _mm256_set1_ps(o.z), dx = _mm256_set1_ps(d.x), dy = _mm256_set1_ps(d.y), dz = _mm256_set1_ps(d.z);
  float ix = 1 / (fabsf(d.x) > 1e-9f ? d.x : 1e-9f), iy = 1 / (fabsf(d.y) > 1e-9f ? d.y : 1e-9f), iz = 1 / (fabsf(d.z) > 1e-9f ? d.z : 1e-9f);
  __m256 rx = _mm256_set1_ps(ix), ry = _mm256_set1_ps(iy), rz = _mm256_set1_ps(iz), zero = _mm256_setzero_ps(), one = _mm256_set1_ps(1);
  struct { int32_t n; float t; } stack[96]; int top = 0;
  stack[top].n = 0; stack[top++].t = 0;
  while (top) {
    top--;
    if (stack[top].t >= h.t) continue;
    int32_t at = stack[top].n;
    if (at < 0) {
      const Block *b = &blocks[~at];
      __m256 ax = _mm256_load_ps(b->a[0]), ay = _mm256_load_ps(b->a[1]), az = _mm256_load_ps(b->a[2]), bx = _mm256_load_ps(b->b[0]), by = _mm256_load_ps(b->b[1]), bz = _mm256_load_ps(b->b[2]);
      __m256 px = _mm256_fmsub_ps(dy, bz, _mm256_mul_ps(dz, by)), py = _mm256_fmsub_ps(dz, bx, _mm256_mul_ps(dx, bz)), pz = _mm256_fmsub_ps(dx, by, _mm256_mul_ps(dy, bx));
      __m256 det = _mm256_fmadd_ps(ax, px, _mm256_fmadd_ps(ay, py, _mm256_mul_ps(az, pz))), inv = _mm256_div_ps(one, det);
      __m256 tx = _mm256_sub_ps(ox, _mm256_load_ps(b->o[0])), ty = _mm256_sub_ps(oy, _mm256_load_ps(b->o[1])), tz = _mm256_sub_ps(oz, _mm256_load_ps(b->o[2]));
      __m256 u = _mm256_mul_ps(_mm256_fmadd_ps(tx, px, _mm256_fmadd_ps(ty, py, _mm256_mul_ps(tz, pz))), inv);
      __m256 qx = _mm256_fmsub_ps(ty, az, _mm256_mul_ps(tz, ay)), qy = _mm256_fmsub_ps(tz, ax, _mm256_mul_ps(tx, az)), qz = _mm256_fmsub_ps(tx, ay, _mm256_mul_ps(ty, ax));
      __m256 v = _mm256_mul_ps(_mm256_fmadd_ps(dx, qx, _mm256_fmadd_ps(dy, qy, _mm256_mul_ps(dz, qz))), inv);
      __m256 t = _mm256_mul_ps(_mm256_fmadd_ps(bx, qx, _mm256_fmadd_ps(by, qy, _mm256_mul_ps(bz, qz))), inv);
      __m256 ok = _mm256_and_ps(_mm256_and_ps(_mm256_cmp_ps(u, zero, _CMP_GE_OQ), _mm256_cmp_ps(v, zero, _CMP_GE_OQ)), _mm256_and_ps(_mm256_cmp_ps(_mm256_add_ps(u, v), one, _CMP_LE_OQ), _mm256_and_ps(_mm256_cmp_ps(t, _mm256_set1_ps(1e-4f), _CMP_GT_OQ), _mm256_cmp_ps(t, _mm256_set1_ps(h.t), _CMP_LT_OQ))));
      int m = _mm256_movemask_ps(ok);
      if (!m) continue;
      float T[8] __attribute__((aligned(32))), U[8] __attribute__((aligned(32))), W[8] __attribute__((aligned(32)));
      _mm256_store_ps(T, t); _mm256_store_ps(U, u); _mm256_store_ps(W, v);
      while (m) {
        int k = __builtin_ctz(m); m &= m - 1;
        if (T[k] >= h.t || b->id[k] < 0) continue;
        const Tri *tr = &tris[b->id[k]];
        if (skip >= 0 && tr->owner == skip) continue;
        if (tr->pic >= 0 && pics[tr->pic].leaf) { float alpha; colorAt(tr, U[k], W[k], &alpha); if (alpha < 0.4f) continue; }
        h.t = T[k]; h.u = U[k]; h.v = W[k]; h.id = b->id[k];
        if (any) return h;
      }
      continue;
    }
    const Node *n = &nodes[at];
    __m256 x0 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->lo[0]), ox), rx), x1 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->hi[0]), ox), rx);
    __m256 y0 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->lo[1]), oy), ry), y1 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->hi[1]), oy), ry);
    __m256 z0 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->lo[2]), oz), rz), z1 = _mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(n->hi[2]), oz), rz);
    __m256 in = _mm256_max_ps(_mm256_max_ps(_mm256_min_ps(x0, x1), _mm256_min_ps(y0, y1)), _mm256_max_ps(_mm256_min_ps(z0, z1), zero));
    __m256 out = _mm256_min_ps(_mm256_min_ps(_mm256_max_ps(x0, x1), _mm256_max_ps(y0, y1)), _mm256_min_ps(_mm256_max_ps(z0, z1), _mm256_set1_ps(h.t)));
    /* Boxes without anything in them have their corners the wrong way round, which min and max above would mend. */
    __m256 real = _mm256_cmp_ps(_mm256_load_ps(n->lo[0]), _mm256_load_ps(n->hi[0]), _CMP_LE_OQ);
    int m = _mm256_movemask_ps(_mm256_and_ps(real, _mm256_cmp_ps(in, _mm256_mul_ps(out, _mm256_set1_ps(1.0000004f)), _CMP_LE_OQ)));
    float T[8] __attribute__((aligned(32)));
    _mm256_store_ps(T, in);
    int first = top;
    while (m) {
      int k = __builtin_ctz(m); m &= m - 1;
      int j = top++;
      while (j > first && stack[j - 1].t < T[k]) { stack[j] = stack[j - 1]; j--; }
      stack[j].n = n->child[k]; stack[j].t = T[k];
    }
  }
  return h;
}

/* ---- Light ---- */
typedef struct { uint64_t s; } Rnd;
static inline float rnd(Rnd *r) { r->s = r->s * 6364136223846793005ULL + 1442695040888963407ULL; uint32_t x = (uint32_t)(((r->s >> 18) ^ r->s) >> 27); int k = (int)(r->s >> 59); x = (x >> k) | (x << ((-k) & 31)); return (x >> 8) * 0x1p-24f; }
static V skyAt(V d) {
  int x = (int)((atan2f(d.z, d.x) / 6.2831853f + 1.5f + S.skyTurn + 4) * H.skyW) % H.skyW, y = (int)(acosf(fmaxf(-1, fminf(1, d.y))) / 3.1415927f * H.skyH);
  if (y >= H.skyH) y = H.skyH - 1;
  /* Below the horizon there is water or far land, darker than the mirrored sky in the picture. */
  const float *p = sky + (y * H.skyW + x) * 3, k = S.skyPower * (d.y < 0 ? 0.35f : 1);
  return v3(p[0] * k, p[1] * k, p[2] * k);
}
static V dome(V n, float a, float b) {
  float r = sqrtf(a), p = b * 6.2831853f, x = r * cosf(p), y = r * sinf(p), z = sqrtf(1 - a), s = n.z < 0 ? -1.0f : 1.0f, q = -1 / (s + n.z), e = n.x * n.y * q;
  return v3(x * (1 + s * n.x * n.x * q) + y * e + z * n.x, x * s * e + y * (s + n.y * n.y * q) + z * n.y, -x * s * n.x - y * n.y + z * n.z);
}
static inline float lampPower(const Lamp *l, V p, V n, V *to, float *r) {
  V d = sub(l->at, p); *r = sqrtf(dot(d, d));
  if (*r > l->reach || *r < 0.02f) return 0;
  *to = mul(d, 1 / *r);
  float c = dot(n, *to), e = *r / l->reach; e *= e; e = 1 - e * e;
  return c <= 0 ? 0 : 3 * c * e * e / (*r * *r + 0.4f);
}
/* Straight from the sun, and from one of the lamps in reach, picked by how much it would give. */
static V direct(V p, V n, Rnd *g) {
  V e = {0, 0, 0};
  float c = dot(n, S.sun);
  if (c > 0 && trace(p, S.sun, 400, 1, -1).id < 0) e = mul(S.sunColor, c);
  float all = 0, w[256]; V to; float r;
  int n0 = H.lamps < 256 ? H.lamps : 256;
  for (int i = 0; i < n0; i++) { w[i] = lampPower(&lamps[i], p, n, &to, &r) * lum(lamps[i].color); all += w[i]; }
  if (all > 1e-5f) {
    float x = rnd(g) * all; int i = 0;
    while (i < n0 - 1 && x >= w[i]) x -= w[i++];
    if (w[i] > 0) {
      Lamp l = lamps[i]; l.at = add(l.at, v3((rnd(g) - 0.5f) * 0.3f, (rnd(g) - 0.5f) * 0.2f, (rnd(g) - 0.5f) * 0.3f));
      float k = lampPower(&l, p, n, &to, &r);
      if (k > 0 && trace(p, to, r - 0.18f, 1, -1).id < 0) e = add(e, mul(l.color, k * all / w[i]));
    }
  }
  return e;
}
/* What comes in along one ray after up to four bounces. `back` tells that it started inside something, `open` that it saw the sky. */
static V incoming(V o, V d, Rnd *g, int skip, int *back, int *open) {
  V out = {0, 0, 0}, k = {1, 1, 1};
  *back = *open = 0;
  for (int bounce = 0; bounce < 5; bounce++) {
    Hit h = trace(o, d, 1000, 0, bounce ? -1 : skip);
    if (h.id < 0) { if (!bounce) *open = 1; return add(out, tint(k, skyAt(d))); }
    const Tri *t = &tris[h.id];
    V n = unit(cross(sub(t->p[1], t->p[0]), sub(t->p[2], t->p[0]))); float alpha;
    int leaf = t->pic >= 0 && pics[t->pic].leaf;
    if (dot(n, d) > 0) { if (!leaf) { if (!bounce) *back = 1; return out; } n = mul(n, -1); }
    if (t->pic == -2) return add(out, tint(k, t->color[0]));
    V a = colorAt(t, h.u, h.v, &alpha), p = add(add(o, mul(d, h.t)), mul(n, 0.004f));
    if (p.y < S.water) { float deep = S.water - p.y; a = tint(a, v3(0.5f * expf(-deep * 0.8f), 0.85f * expf(-deep * 0.22f), 0.82f * expf(-deep * 0.26f))); }
    k = tint(k, v3(fminf(a.x, 0.9f), fminf(a.y, 0.9f), fminf(a.z, 0.9f)));
    out = add(out, tint(k, add(mul(direct(p, n, g), 0.31831f), S.floor)));
    float keep = fminf(1, fmaxf(k.x, fmaxf(k.y, k.z)) * 1.6f);
    if (bounce > 0) { if (rnd(g) > keep) return out; k = mul(k, 1 / keep); }
    /* Some light goes through a leaf. */
    if (leaf && rnd(g) < 0.35f) { n = mul(n, -1); p = add(p, mul(n, 0.01f)); }
    o = p; d = dome(n, rnd(g), rnd(g));
  }
  return out;
}

/* ---- The work, shared by all threads ---- */
typedef struct { V light, lean; float open; } Texel;
static Texel *sheet, *spare; static uint8_t *known; static int32_t *spotOf; static float *grid, *clear; /* clear: how much of the sky each probe sees, 1 is all of it */
static atomic_int next; static int stage, turn; static pthread_mutex_t locks[256];
static void spotWork(int i) {
  Spot s = spots[i]; Rnd g = {(uint64_t)i * 0x9E3779B97F4A7C15ULL + 77};
  int side = (int)ceilf(sqrtf((float)H.rays)), bad = 0, seen = 0, all = side * side;
  V e = {0, 0, 0}, lean = {0, 0, 0};
  for (int a = 0; a < side; a++) for (int b = 0; b < side; b++) {
    V d = dome(s.n, (a + rnd(&g)) / side, (b + rnd(&g)) / side); int back, open;
    V l = incoming(s.p, d, &g, -1, &back, &open);
    float m = lum(l);
    if (m > 25) { l = mul(l, 25 / m); m = 25; }
    bad += back; seen += open; e = add(e, l); lean = add(lean, mul(d, m));
    if (a * side + b == 31 && bad > 24) { return; }
  }
  if (bad > all * 0.3f) return;
  float good = 1.0f / (all - bad);
  e = mul(e, 3.1415927f * good);
  lean = mul(lean, 3.1415927f * good);
  for (int i = 0; i < H.lamps; i++) {
    const int N = 12;
    for (int j = 0; j < N; j++) {
      Lamp l = lamps[i]; V to; float r; l.at = add(l.at, v3((rnd(&g) - 0.5f) * 0.3f, (rnd(&g) - 0.5f) * 0.2f, (rnd(&g) - 0.5f) * 0.3f));
      float k = lampPower(&l, s.p, s.n, &to, &r) / N;
      if (k <= 0) { if (!j) { V d = sub(lamps[i].at, s.p); if (dot(d, d) > (l.reach + 1) * (l.reach + 1)) break; } continue; }
      if (trace(s.p, to, r - 0.18f, 1, -1).id >= 0) continue;
      V c = mul(l.color, k); e = add(e, c); lean = add(lean, mul(to, lum(c)));
    }
  }
  float m = lum(e);
  int t = texel[i];
  /* Where faces share a texel, the one that gets the most light has it. */
  pthread_mutex_t *lock = &locks[t & 255]; pthread_mutex_lock(lock);
  if (known[t] && lum(sheet[t].light) >= m) { pthread_mutex_unlock(lock); return; }
  known[t] = 1; spotOf[t] = i; sheet[t].light = e; sheet[t].lean = m > 1e-5f ? mul(lean, 1 / m) : v3(0, 0, 0); sheet[t].open = (float)seen * good;
  pthread_mutex_unlock(lock);
}
static void probeWork(int i) {
  Probe s = probes[i]; Rnd g = {(uint64_t)i * 0xD1B54A32D192ED03ULL + 5}; float *out = grid + i * 12;
  int N = H.probeRays, good = 0, seen = 0;
  for (int j = 0; j < N; j++) {
    float y = 1 - 2 * (j + rnd(&g)) / N, r = sqrtf(fmaxf(0, 1 - y * y)), a = j * 2.399963f + i; V d = v3(r * cosf(a), y, r * sinf(a));
    V o = add(s.p, v3(s.half.x * (rnd(&g) * 2 - 1), s.half.y * (rnd(&g) * 2 - 1), s.half.z * (rnd(&g) * 2 - 1))); int back, open;
    V l = incoming(o, d, &g, s.owner, &back, &open);
    if (back) continue;
    good++; seen += open;
    for (int c = 0; c < 3; c++) { float x = c == 0 ? l.x : c == 1 ? l.y : l.z; out[c * 4] += x; out[c * 4 + 1] += x * d.x; out[c * 4 + 2] += x * d.y; out[c * 4 + 3] += x * d.z; }
  }
  for (int c = 0; c < 12; c++) out[c] = good > N * 0.35f ? out[c] / good : -1;
  clear[i] = good ? fminf(1, 2.f * seen / good) : 0;
  if (out[0] < 0) return;
  for (int k = 0; k < H.lamps; k++) for (int j = 0; j < 8; j++) {
    V o = add(s.p, v3(s.half.x * (rnd(&g) * 2 - 1), s.half.y * (rnd(&g) * 2 - 1), s.half.z * (rnd(&g) * 2 - 1))), d = sub(lamps[k].at, o); float r = sqrtf(dot(d, d));
    if (r > lamps[k].reach || r < 0.02f) continue;
    d = mul(d, 1 / r);
    if (trace(o, d, r - 0.18f, 1, s.owner).id >= 0) continue;
    float e = r / lamps[k].reach; e *= e; e = 1 - e * e;
    float p = 3 * e * e / (r * r + 0.4f) / 12.566371f / 8;
    for (int c = 0; c < 3; c++) { float x = p * (c == 0 ? lamps[k].color.x : c == 1 ? lamps[k].color.y : lamps[k].color.z); out[c * 4] += x; out[c * 4 + 1] += x * d.x; out[c * 4 + 2] += x * d.y; out[c * 4 + 3] += x * d.z; }
  }
}
/* Takes the grain out, but not across corners, edges of shadows or from one side of a wall to the other. */
static void smoothWork(int i) {
  Patch p = patches[i]; int step = 1 << turn;
  for (int y = p.y; y < p.y + p.h; y++) for (int x = p.x; x < p.x + p.w; x++) {
    int t = y * H.atlasW + x;
    spare[t] = sheet[t];
    if (!known[t] || spotOf[t] < 0) continue;
    const Spot *me = &spots[spotOf[t]]; float l0 = lum(sheet[t].light) + 0.01f, all = 0; Texel s = {{0, 0, 0}, {0, 0, 0}, 0};
    for (int b = -2; b <= 2; b++) for (int a = -2; a <= 2; a++) {
      int xx = x + a * step, yy = y + b * step;
      if (xx < p.x || yy < p.y || xx >= p.x + p.w || yy >= p.y + p.h) continue;
      int u = yy * H.atlasW + xx;
      if (!known[u] || spotOf[u] < 0) continue;
      const Spot *it = &spots[spotOf[u]]; V d = sub(it->p, me->p); float c = dot(it->n, me->n), off = dot(d, me->n);
      if (c < 0.7f || dot(d, d) > 4.0f) continue;
      float lr = logf((lum(sheet[u].light) + 0.01f) / l0) / 0.3f, w = expf(-(a * a + b * b) / 3.0f - lr * lr - off * off * 120) * c * c;
      s.light = add(s.light, mul(sheet[u].light, w)); s.lean = add(s.lean, mul(sheet[u].lean, w)); s.open += sheet[u].open * w; all += w;
    }
    spare[t].light = mul(s.light, 1 / all); spare[t].lean = mul(s.lean, 1 / all); spare[t].open = s.open / all;
  }
}
/* Texels inside something, or off the shape, take after their neighbours, and one ring around each patch does too. */
static void fillWork(int i) {
  Patch p = patches[i]; int *todo = malloc(sizeof(int) * p.w * p.h); Texel *val = malloc(sizeof(Texel) * p.w * p.h);
  for (int round = 0; round < 48; round++) {
    int n = 0;
    for (int y = p.y; y < p.y + p.h; y++) for (int x = p.x; x < p.x + p.w; x++) {
      if (known[y * H.atlasW + x]) continue;
      Texel s = {{0, 0, 0}, {0, 0, 0}, 0}; int m = 0;
      for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
        int xx = x + a, yy = y + b;
        if (xx < p.x || yy < p.y || xx >= p.x + p.w || yy >= p.y + p.h || !known[yy * H.atlasW + xx]) continue;
        Texel *q = &sheet[yy * H.atlasW + xx]; s.light = add(s.light, q->light); s.lean = add(s.lean, q->lean); s.open += q->open; m++;
      }
      if (m) { s.light = mul(s.light, 1.0f / m); s.lean = mul(s.lean, 1.0f / m); s.open /= m; todo[n] = y * H.atlasW + x; val[n++] = s; }
    }
    if (!n) break;
    for (int j = 0; j < n; j++) { sheet[todo[j]] = val[j]; known[todo[j]] = 1; }
  }
  for (int y = p.y - 1; y <= p.y + p.h; y++) for (int x = p.x - 1; x <= p.x + p.w; x++) {
    if (x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h) continue;
    if (x < 0 || y < 0 || x >= H.atlasW || y >= H.atlasH) continue;
    int xx = x < p.x ? p.x : x >= p.x + p.w ? p.x + p.w - 1 : x, yy = y < p.y ? p.y : y >= p.y + p.h ? p.y + p.h - 1 : y;
    sheet[y * H.atlasW + x] = sheet[yy * H.atlasW + xx];
  }
  free(todo); free(val);
}
static int stageSize(void) { return stage == 0 ? H.spots : stage == 1 ? H.probes : H.patches; }
static void *worker(void *_) {
  int n = stageSize(), lot = stage == 0 ? 64 : 1;
  for (;;) {
    int i = atomic_fetch_add(&next, lot);
    if (i >= n) return NULL;
    for (int k = i; k < i + lot && k < n; k++) { if (stage == 0) spotWork(k); else if (stage == 1) probeWork(k); else if (stage == 2) smoothWork(k); else fillWork(k); }
  }
}
static void run(int s, int threads) {
  pthread_t t[256]; stage = s; atomic_store(&next, 0);
  for (int i = 0; i < threads; i++) pthread_create(&t[i], NULL, worker, NULL);
  for (int i = 0; i < threads; i++) pthread_join(t[i], NULL);
}
static void *get(FILE *f, size_t bytes) { void *p = aligned_alloc(64, (bytes + 127) & ~(size_t)63); if (bytes && fread(p, 1, bytes, f) != bytes) { fprintf(stderr, "the input is too short\n"); exit(1); } return p; }

int main(int argc, char **argv) {
  if (argc < 4) return 1;
  FILE *f = fopen(argv[1], "rb"); int threads = atoi(argv[3]);
  if (!f || fread(&H, sizeof H, 1, f) != 1 || fread(&S, sizeof S, 1, f) != 1) return 1;
  tris = get(f, sizeof(Tri) * H.tris); pics = get(f, sizeof(Pic) * H.pics); pixels = get(f, (size_t)H.texels * 4); lamps = get(f, sizeof(Lamp) * H.lamps);
  spots = get(f, sizeof(Spot) * H.spots); texel = get(f, 4 * (size_t)H.spots); probes = get(f, sizeof(Probe) * H.probes); patches = get(f, sizeof(Patch) * H.patches); sky = get(f, 12 * (size_t)H.skyW * H.skyH);
  fclose(f);
  for (int i = 0; i < 256; i++) { float c = i / 255.0f; toLinear[i] = c <= 0.04045f ? c / 12.92f : powf((c + 0.055f) / 1.055f, 2.4f); }
  boxes = malloc(sizeof(Box) * H.tris); mids = malloc(sizeof(V) * H.tris); order = malloc(4 * (size_t)H.tris);
  Range all = {EMPTY, 0, H.tris};
  for (int i = 0; i < H.tris; i++) {
    Box b = EMPTY;
    for (int k = 0; k < 3; k++) grow(&b, (Box){tris[i].p[k], tris[i].p[k]});
    boxes[i] = b; mids[i] = mul(add(b.lo, b.hi), 0.5f); order[i] = i; grow(&all.box, b);
  }
  nodes = aligned_alloc(64, sizeof(Node) * (H.tris / 2 + 16)); blocks = aligned_alloc(64, sizeof(Block) * (H.tris + 16));
  if (build(all) < 0) { /* A handful of triangles: one node above them all the same. */
    nodeCount = 1;
    for (int i = 0; i < 8; i++) { Box b = i ? EMPTY : all.box; nodes[0].lo[0][i] = b.lo.x; nodes[0].lo[1][i] = b.lo.y; nodes[0].lo[2][i] = b.lo.z; nodes[0].hi[0][i] = b.hi.x; nodes[0].hi[1][i] = b.hi.y; nodes[0].hi[2][i] = b.hi.z; nodes[0].child[i] = ~0; }
  }
  size_t area = (size_t)H.atlasW * H.atlasH;
  sheet = calloc(area, sizeof(Texel)); spare = calloc(area, sizeof(Texel)); known = calloc(area, 1); spotOf = malloc(area * 4); grid = calloc((size_t)H.probes * 12 + 1, 4); clear = calloc((size_t)H.probes + 1, 4);
  memset(spotOf, 255, area * 4);
  for (int i = 0; i < 256; i++) pthread_mutex_init(&locks[i], NULL);
  run(0, threads); run(1, threads);
  for (turn = 0; turn < 3; turn++) { run(2, threads); Texel *t = sheet; sheet = spare; spare = t; }
  run(3, threads);
  f = fopen(argv[2], "wb");
  fwrite(sheet, sizeof(Texel), area, f); fwrite(grid, 4, (size_t)H.probes * 12, f); fwrite(clear, 4, H.probes, f);
  fclose(f);
  return 0;
}
