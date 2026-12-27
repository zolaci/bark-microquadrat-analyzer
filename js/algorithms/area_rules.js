/**
 * js/algorithms/area_rules.js — W7a v50 Pure Area & Border-Smoothing Functions
 *
 * Exact port of:
 *   _reclassify_side_islands (lines 365–395)
 *   _top_area_mask           (lines 3476–3486)
 *   _fissure_footprint       (lines 3488–3518)
 *   _smooth_class_borders    (lines 3520–3582)
 * from `microquadrat_analyzer_-_ridge_detection_v50.py`.
 *
 * @module algorithms/area_rules
 */

import { BORDER_SMOOTHING_CM } from '../config/line_settings.js';

/**
 * Python 3 banker's rounding (`int(round(x))`).
 *
 * @param {number} x
 * @returns {number}
 */
function _pyRound(x) {
  const n = Math.floor(x);
  const diff = x - n;
  if (diff > 0.5) return n + 1;
  if (diff < 0.5) return n;
  return (n % 2 === 0) ? n : n + 1;
}

/**
 * Normalize a line-segments collection (either an array of polylines or a
 * dict/Map of patchId -> array of polylines) into a flat list of polylines.
 *
 * @param {Array<Array<[number, number]>>|Record<string, Array<Array<[number, number]>>>|Map<any, Array<Array<[number, number]>>>|null|undefined} pts
 * @returns {Array<Array<[number, number]>>}
 */
function _flattenPolylines(pts) {
  if (!pts) return [];
  if (Array.isArray(pts)) {
    if (pts.length === 0) return [];
    // Detect array of polylines vs array of segment-lists
    if (Array.isArray(pts[0]) && pts[0].length > 0 && typeof pts[0][0] === 'number') {
      return [/** @type {Array<[number, number]>} */ (pts)];
    }
    return /** @type {Array<Array<[number, number]>>} */ (pts);
  }
  /** @type {Array<Array<[number, number]>>} */
  const out = [];
  const iter = pts instanceof Map ? pts.values() : Object.values(pts);
  for (const segs of iter) {
    if (!segs) continue;
    for (const seg of segs) {
      out.push(seg);
    }
  }
  return out;
}

/**
 * Draw polylines onto a 0/1 Uint8Array mask using `cv.polylines`.
 *
 * @param {any} cv
 * @param {number} w
 * @param {number} h
 * @param {Array<Array<[number, number]>>} polylines
 * @returns {Uint8Array}
 */
function _drawPolylinesMask(cv, w, h, polylines) {
  const mat = cv.Mat.zeros(h, w, cv.CV_8UC1);
  try {
    for (const seg of polylines) {
      if (!seg || seg.length < 2) continue;
      const flat = new Int32Array(seg.length * 2);
      for (let i = 0; i < seg.length; i++) {
        flat[i * 2] = Math.trunc(seg[i][0]);
        flat[i * 2 + 1] = Math.trunc(seg[i][1]);
      }
      const ptsMat = cv.matFromArray(seg.length, 1, cv.CV_32SC2, flat);
      const vec = new cv.MatVector();
      vec.push_back(ptsMat);
      try {
        cv.polylines(mat, vec, false, new cv.Scalar(1), 1);
      } finally {
        vec.delete();
        ptsMat.delete();
      }
    }
    return new Uint8Array(mat.data);
  } finally {
    mat.delete();
  }
}

/**
 * Dilate a 0/1 Uint8Array mask by an elliptical structuring element.
 *
 * @param {any} cv
 * @param {Uint8Array} maskBin
 * @param {number} w
 * @param {number} h
 * @param {number} kw
 * @param {number} kh
 * @returns {Uint8Array}
 */
function _dilateEllipse(cv, maskBin, w, h, kw, kh) {
  const src = cv.matFromArray(h, w, cv.CV_8UC1, maskBin);
  const dst = new cv.Mat();
  const elem = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(kw, kh));
  try {
    cv.dilate(src, dst, elem);
    return new Uint8Array(dst.data);
  } finally {
    src.delete();
    dst.delete();
    elem.delete();
  }
}

/**
 * Gaussian blur a 0/1 mask with optional downsampling for large sigma.
 * Matches Python `_blur(mask_bool)` in `_fissure_footprint` and `_smooth_class_borders`.
 *
 * @param {any} cv
 * @param {Uint8Array} maskBin
 * @param {number} w
 * @param {number} h
 * @param {number} sigma
 * @returns {Float32Array}
 */
function _blurMask(cv, maskBin, w, h, sigma) {
  const f32 = new Float32Array(w * h);
  for (let i = 0; i < maskBin.length; i++) {
    f32[i] = maskBin[i] > 0 ? 1.0 : 0.0;
  }
  const f = Math.max(1, Math.floor(sigma / 3));
  let cur = cv.matFromArray(h, w, cv.CV_32FC1, f32);
  try {
    if (f > 1) {
      const wc = Math.max(2, _pyRound(w / f));
      const hc = Math.max(2, _pyRound(h / f));
      const small = new cv.Mat();
      cv.resize(cur, small, new cv.Size(wc, hc), 0, 0, cv.INTER_AREA);
      cur.delete();
      cur = small;
    }
    const blurred = new cv.Mat();
    cv.GaussianBlur(cur, blurred, new cv.Size(0, 0), sigma / f);
    cur.delete();
    cur = blurred;
    if (f > 1) {
      const large = new cv.Mat();
      cv.resize(cur, large, new cv.Size(w, h), 0, 0, cv.INTER_LINEAR);
      cur.delete();
      cur = large;
    }
    return new Float32Array(cur.data32F);
  } finally {
    cur.delete();
  }
}

/**
 * Reclassify side-area islands that border only ridge (into ridge) or only
 * fissure (into fissure). Modifies `ridgeMask`, `fissureMask`, and `sideMask`
 * (0/255 Uint8Arrays) in place.
 * Matches Python `_reclassify_side_islands(ridge_mask, fissure_mask, side_mask, min_contact_px=4)`.
 *
 * @param {any} cv
 * @param {Uint8Array} ridgeMask
 * @param {Uint8Array} fissureMask
 * @param {Uint8Array} sideMask
 * @param {number} w
 * @param {number} h
 * @param {number} [minContactPx=4]
 */
export function reclassifySideIslands(cv, ridgeMask, fissureMask, sideMask, w, h, minContactPx = 4, gain = null) {
  const total = w * h;
  const sideBin = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    sideBin[i] = sideMask[i] > 0 ? 1 : 0;
  }

  const sideMat = cv.matFromArray(h, w, cv.CV_8UC1, sideBin);
  const labMat = new cv.Mat();
  const statsMat = new cv.Mat();
  const centMat = new cv.Mat();
  const elem = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));

  try {
    const n = cv.connectedComponentsWithStats(sideMat, labMat, statsMat, centMat, 8, cv.CV_32S);
    if (n <= 1) return;

    const lab = labMat.data32S.slice();
    const ridge0 = new Uint8Array(total);
    const fiss0 = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      ridge0[i] = ridgeMask[i] > 0 ? 1 : 0;
      fiss0[i] = fissureMask[i] > 0 ? 1 : 0;
    }

    for (let i = 1; i < n; i++) {
      const x = statsMat.intAt(i, cv.CC_STAT_LEFT);
      const y = statsMat.intAt(i, cv.CC_STAT_TOP);
      const bw = statsMat.intAt(i, cv.CC_STAT_WIDTH);
      const bh = statsMat.intAt(i, cv.CC_STAT_HEIGHT);

      const x0 = Math.max(0, x - 3);
      const y0 = Math.max(0, y - 3);
      const x1 = Math.min(w, x + bw + 3);
      const y1 = Math.min(h, y + bh + 3);
      const cw = x1 - x0;
      const ch = y1 - y0;

      const comp = new Uint8Array(cw * ch);
      for (let yy = 0; yy < ch; yy++) {
        const srcRow = (y0 + yy) * w + x0;
        const dstRow = yy * cw;
        for (let xx = 0; xx < cw; xx++) {
          if (lab[srcRow + xx] === i) {
            comp[dstRow + xx] = 1;
          }
        }
      }

      const compMat = cv.matFromArray(ch, cw, cv.CV_8UC1, comp);
      const ringMat = new cv.Mat();
      let ring;
      try {
        cv.dilate(compMat, ringMat, elem);
        ring = ringMat.data;
        let touchR = 0;
        let touchF = 0;
        for (let yy = 0; yy < ch; yy++) {
          const srcRow = (y0 + yy) * w + x0;
          const dstRow = yy * cw;
          for (let xx = 0; xx < cw; xx++) {
            if (ring[dstRow + xx] > 0) {
              if (ridge0[srcRow + xx] > 0) touchR++;
              if (fiss0[srcRow + xx] > 0) touchF++;
            }
          }
        }

        const rOk = touchR >= minContactPx;
        const fOk = touchF >= minContactPx;
        if (rOk === fOk) continue;

        if (fOk && gain && (x === 0 || x+bw === w)) {
          let shaded = false;
          for (let row=y;row<y+bh;row++) {
            const l = row*w, r = l+w-1;
            if ((lab[l] === i && gain[l]>1) || (lab[r] === i && gain[r]>1)) shaded = true;
          }
          if (shaded) continue;
        }
        const target = rOk ? ridgeMask : fissureMask;
        for (let yy = 0; yy < ch; yy++) {
          const srcRow = (y0 + yy) * w + x0;
          const dstRow = yy * cw;
          for (let xx = 0; xx < cw; xx++) {
            if (comp[dstRow + xx] > 0) {
              target[srcRow + xx] = 255;
              sideMask[srcRow + xx] = 0;
            }
          }
        }
      } finally {
        compMat.delete();
        ringMat.delete();
      }
    }
  } finally {
    sideMat.delete();
    labMat.delete();
    statsMat.delete();
    centMat.delete();
    elem.delete();
  }
}

// Three-way partition handles large groups of equal scores. Bound the work
// on pathological inputs by sorting only the remaining interval.
function selectThreshold(values, rank) {
  let lo = 0, hi = values.length - 1;
  let budget = 2 * Math.ceil(Math.log2(values.length + 1));
  while (lo < hi) {
    if (--budget < 0) {
      values.subarray(lo, hi + 1).sort();
      break;
    }
    const pivot = values[(lo + hi) >>> 1];
    let left = lo, i = lo, right = hi;
    while (i <= right) {
      const current = values[i];
      if (current < pivot) {
        values[i++] = values[left];
        values[left++] = current;
      } else if (current > pivot) {
        values[i] = values[right];
        values[right--] = current;
      } else i++;
    }
    if (rank < left) hi = left - 1;
    else if (rank > right) lo = right + 1;
    else return pivot;
  }
  return values[rank];
}

/**
 * Pixels with the highest values of `p`, as many as `target` pixels (inside `valid`).
 * Uses `>= threshold` semantics matching Python `_top_area_mask(p, target, valid=None)`.
 *
 * @param {Float32Array|Float64Array} p
 * @param {number} target
 * @param {Uint8Array|null} [valid=null]
 * @returns {Uint8Array} - 0/1 mask
 */
export function topAreaMask(p, target, valid = null, exact = false) {
  const nTotal = p.length;
  const out = new Uint8Array(nTotal);

  let n = 0;
  if (valid === null) {
    n = nTotal;
  } else {
    for (let i = 0; i < nTotal; i++) {
      if (valid[i] > 0) n++;
    }
  }

  if (target <= 0 || n === 0) return out;
  if (target >= n) {
    if (valid === null) {
      out.fill(1);
    } else {
      for (let i = 0; i < nTotal; i++) {
        out[i] = valid[i] > 0 ? 1 : 0;
      }
    }
    return out;
  }

  const vals = p instanceof Float32Array ? new Float32Array(n) : new Float64Array(n);
  if (valid === null) {
    for (let i = 0; i < nTotal; i++) vals[i] = p[i];
  } else {
    let k = 0;
    for (let i = 0; i < nTotal; i++) {
      if (valid[i] > 0) vals[k++] = p[i];
    }
  }
  const thr = selectThreshold(vals, n - target);
  if (exact) {
    let remaining = target;
    for (let i=0;i<nTotal;i++) {
      if ((!valid || valid[i]) && p[i] > thr) { out[i]=1; remaining--; }
    }
    for (let i=0;i<nTotal && remaining>0;i++) {
      if ((!valid || valid[i]) && p[i] === thr) { out[i]=1; remaining--; }
    }
    return out;
  }

  if (valid === null) {
    for (let i = 0; i < nTotal; i++) {
      if (p[i] >= thr) out[i] = 1;
    }
  } else {
    for (let i = 0; i < nTotal; i++) {
      if (valid[i] > 0 && p[i] >= thr) out[i] = 1;
    }
  }
  return out;
}

// Blend local and broad scores after reserving eligible line pixels.
function protectedBudget(cv, mask, core, total, w, h, sigma, free) {
  const score = _blurMask(cv,mask,w,h,sigma);
  const src = cv.matFromArray(h,w,cv.CV_32F,mask);
  try {
    cv.GaussianBlur(src,src,new cv.Size(0,0),Math.max(.5,sigma/4));
    const valid = new Uint8Array(w*h), local = src.data32F;
    for (let i=0;i<valid.length;i++) {
      score[i] = (score[i]+local[i])/2;
      if (free && !free[i]) core[i] = 0;
      if (core[i]) total--;
      else if (!free || free[i]) valid[i] = 1;
    }
    return topAreaMask(score,total,valid,true);
  } finally { src.delete(); }
}

/**
 * Smoothed fissure footprint preserving area and protecting fissure bottoms.
 * Returns a 0/1 Uint8Array or `null` when border smoothing is off (`sigma < 0.5`).
 * Matches Python `_fissure_footprint(self, line_thick_px)`.
 *
 * @param {any} cv
 * @param {Uint8Array|null} fissureMask
 * @param {number} w
 * @param {number} h
 * @param {Array<Array<[number, number]>>|Record<string, Array<Array<[number, number]>>>|Map<any, Array<Array<[number, number]>>>} fissureBottomPts
 * @param {number} lineThickPx
 * @param {number} [borderSmoothingCm=BORDER_SMOOTHING_CM]
 * @param {number} [pxcm=0]
 * @returns {Uint8Array|null}
 */
export function fissureFootprint(
  cv,
  fissureMask,
  w,
  h,
  fissureBottomPts,
  lineThickPx,
  borderSmoothingCm = BORDER_SMOOTHING_CM,
  pxcm = 0,
  v53 = false,
) {
  const sigma = Number(borderSmoothingCm) * Number(pxcm || 0);
  if (sigma < 0.5 || !fissureMask) return null;

  const total = w * h;
  const fis0 = new Uint8Array(total);
  let nF = 0;
  for (let i = 0; i < total; i++) {
    if (fissureMask[i] > 0) {
      fis0[i] = 1;
      nF++;
    }
  }

  const r = Math.max(1, _pyRound(lineThickPx / 2.0) + 1);
  const spF = _drawPolylinesMask(cv, w, h, _flattenPolylines(fissureBottomPts));
  const coreF = _dilateEllipse(cv, spF, w, h, 2 * r + 1, 2 * r + 1);
  const fis = v53 ? protectedBudget(cv,fis0,coreF,nF,w,h,sigma) : topAreaMask(_blurMask(cv,fis0,w,h,sigma),nF);

  const out = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    out[i] = (fis[i] > 0 || coreF[i] > 0) ? 1 : 0;
  }
  return out;
}

/**
 * Smooth class borders with priority fissure > ridge > side.
 * Matches Python `_smooth_class_borders(self, line_thick_px)`.
 *
 * @param {any} cv
 * @param {{
 *   fissureMask: Uint8Array,
 *   ridgeMask: Uint8Array,
 *   sideMask?: Uint8Array,
 *   w: number,
 *   h: number,
 *   fissureBottomPts: any,
 *   ridgeTopPtsList: Array<Array<[number, number]>>,
 *   analyzeSides: boolean,
 *   lineThickPx: number,
 *   pxcm: number,
 *   borderSmoothingCm?: number,
 * }} params
 * @returns {{ fissureMask: Uint8Array, ridgeMask: Uint8Array, sideMask: Uint8Array }}
 */
export function smoothClassBorders(cv, params) {
  const {
    fissureMask,
    ridgeMask,
    sideMask,
    w,
    h,
    fissureBottomPts,
    ridgeTopPtsList,
    analyzeSides,
    lineThickPx,
    pxcm,
    borderSmoothingCm = BORDER_SMOOTHING_CM,
  } = params;

  const total = w * h;
  const sigma = Number(borderSmoothingCm) * Number(pxcm || 0);
  if (sigma < 0.5) {
    return {
      fissureMask: new Uint8Array(fissureMask),
      ridgeMask: new Uint8Array(ridgeMask),
      sideMask: sideMask ? new Uint8Array(sideMask) : new Uint8Array(total),
    };
  }

  const rid0 = new Uint8Array(total);
  let nR = 0;
  for (let i = 0; i < total; i++) {
    if (ridgeMask[i] > 0) {
      rid0[i] = 1;
      nR++;
    }
  }

  const r = Math.max(1, _pyRound(lineThickPx / 2.0) + 1);
  const spF = _drawPolylinesMask(cv, w, h, _flattenPolylines(fissureBottomPts));
  const spR = _drawPolylinesMask(cv, w, h, _flattenPolylines(ridgeTopPtsList));
  const coreF = _dilateEllipse(cv, spF, w, h, 2 * r + 1, 2 * r + 1);
  const dilR = _dilateEllipse(cv, spR, w, h, 2 * r + 1, 2 * r + 1);
  const coreR = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    coreR[i] = (dilR[i] > 0 && rid0[i] > 0 && coreF[i] === 0) ? 1 : 0;
  }

  // 1) Fissure
  const fis = /** @type {Uint8Array} */ (
    fissureFootprint(cv, fissureMask, w, h, fissureBottomPts, lineThickPx, borderSmoothingCm, pxcm, params.v53)
  );

  // 2) Ridge
  const rid = new Uint8Array(total);
  if (analyzeSides) {
    const free = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      free[i] = fis[i] === 0 ? 1 : 0;
    }
    const ridTop = params.v53 ? protectedBudget(cv,rid0,coreR,nR,w,h,sigma,free) : nR > 0 ? topAreaMask(_blurMask(cv, rid0, w, h, sigma), nR, free) : new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      rid[i] = ((ridTop[i] > 0 || coreR[i] > 0) && free[i] > 0) ? 1 : 0;
    }
  } else {
    for (let i = 0; i < total; i++) {
      rid[i] = fis[i] === 0 ? 1 : 0;
    }
  }

  const outFissure = new Uint8Array(total);
  const outRidge = new Uint8Array(total);
  const outSide = sideMask ? new Uint8Array(sideMask) : new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    outFissure[i] = fis[i] > 0 ? 255 : 0;
    outRidge[i] = rid[i] > 0 ? 255 : 0;
  }

  if (analyzeSides) {
    for (let i = 0; i < total; i++) {
      outSide[i] = (fis[i] === 0 && rid[i] === 0) ? 255 : 0;
    }
    const dilFis = _dilateEllipse(cv, outFissure, w, h, 3, 3);
    for (let i = 0; i < total; i++) {
      if (dilFis[i] > 0 && rid[i] > 0 && coreR[i] === 0) {
        outRidge[i] = 0;
        outSide[i] = 255;
      }
    }
  }

  return {
    fissureMask: outFissure,
    ridgeMask: outRidge,
    sideMask: outSide,
  };
}
