/**
 * algorithms/spineExtraction.js — Patch-level spine extraction
 *
 * Authoritative Python v37 reference:
 *   `_extract_patch_spine(self, comp_crop, min_len_px)` lines 2142–2754
 *   (`microquadrat_analyzer - ridge detection_v37.py`)
 *
 * Implements the v35/v37 topology-aware PCA-slice + mask-constrained Kruskal MST
 * + BFS fragment connection + smoothing + Douglas-Peucker simplification pipeline.
 *
 * Returns structured geometric segments (not raster drawings) so geometry remains
 * independent of UI rendering.
 *
 * @module algorithms/spineExtraction
 */

import { bfsToTarget, clamp, computePca2D, isLineInMask } from './cvUtils.js';

/**
 * Rasterize a float polyline onto a CV_8UC1 Mat with thickness=1, color=1,
 * matching Python's `cv2.polylines(seg_img, np.int32([np.round(seg)]), False, 1, 1)`.
 *
 * @param {any} cv
 * @param {any} targetMat - CV_8UC1 Mat
 * @param {Array<[number, number]>} seg
 */
function _drawPolylineOnMask(cv, targetMat, seg) {
  if (seg.length < 2) return;
  const coords = new Int32Array(seg.length * 2);
  for (let i = 0; i < seg.length; i++) {
    coords[i * 2] = Math.round(seg[i][0]);
    coords[i * 2 + 1] = Math.round(seg[i][1]);
  }
  const ptsMat = cv.matFromArray(seg.length, 1, cv.CV_32SC2, coords);
  const ptsVec = new cv.MatVector();
  ptsVec.push_back(ptsMat);
  try {
    cv.polylines(targetMat, ptsVec, false, new cv.Scalar(1), 1);
  } finally {
    ptsVec.delete();
    ptsMat.delete();
  }
}

/**
 * Compute median of a pre-sorted ascending array of numbers.
 *
 * @param {number[]} sortedVals
 * @returns {number}
 */
function _medianSorted(sortedVals) {
  const n = sortedVals.length;
  const mid = n >> 1;
  if (n % 2 === 1) return sortedVals[mid];
  return 0.5 * (sortedVals[mid - 1] + sortedVals[mid]);
}

/**
 * Compute total polyline length of a point array.
 *
 * @param {Array<[number, number]>} pts
 * @returns {number}
 */
function _polylineLength(pts) {
  let len = 0.0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return len;
}

/**
 * Extract multi-branch midlines (spines) for a single binary component crop
 * strictly within its own mask.
 *
 * @param {any} cv - Initialized OpenCV.js instance
 * @param {Uint8Array} compCrop - Row-major width*height binary mask (>0 is foreground)
 * @param {number} width
 * @param {number} height
 * @param {number} minLenPx
 * @returns {{
 *   segments: Array<Array<[number, number]>>,
 *   angleDeg: number,
 *   aspectRatio: number,
 *   debug: { candidateCount: number, mstComponents: number, connectedFragments: number }
 * }}
 */
export function extractPatchSpine(cv, compCrop, width, height, minLenPx) {
  // 1. Collect foreground pixels (row-major order: y outer, x inner)
  let fgCount = 0;
  for (let i = 0; i < compCrop.length; i++) {
    if (compCrop[i] > 0) fgCount++;
  }

  if (fgCount < Math.max(12, minLenPx)) {
    return {
      segments: [],
      angleDeg: 0.0,
      aspectRatio: 1.0,
      debug: { candidateCount: 0, mstComponents: 0, connectedFragments: 0 },
    };
  }

  const xs = new Float32Array(fgCount);
  const ys = new Float32Array(fgCount);
  let ptr = 0;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (compCrop[rowOff + x] > 0) {
        xs[ptr] = x;
        ys[ptr] = y;
        ptr++;
      }
    }
  }

  // Step 1: PCA orientation estimation
  const pca = computePca2D(xs, ys, fgCount);
  const { meanX, meanY, v1x, v1y, angleDeg, aspectRatio } = pca;
  const angleRad = Math.atan2(v1y, v1x);
  const cosA = Math.cos(-angleRad);
  const sinA = Math.sin(-angleRad);

  // Step 2: Rotate points into PCA frame
  const rotX = new Float32Array(fgCount);
  const rotY = new Float32Array(fgCount);
  let xMin = Infinity;
  let xMax = -Infinity;

  for (let i = 0; i < fgCount; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    const rx = dx * cosA - dy * sinA;
    const ry = dx * sinA + dy * cosA;
    rotX[i] = rx;
    rotY[i] = ry;
    if (rx < xMin) xMin = rx;
    if (rx > xMax) xMax = rx;
  }

  const lengthRot = xMax - xMin;
  if (lengthRot < minLenPx) {
    return {
      segments: [],
      angleDeg,
      aspectRatio,
      debug: { candidateCount: 0, mstComponents: 0, connectedFragments: 0 },
    };
  }

  // Step 2b: PCA-slice sampling
  const step = 3.0;
  const halfBin = step * 1.2;
  const gapThreshold = Math.max(6.0, lengthRot * 0.05);

  /** @type {Array<[number, number]>} */
  const spinePointsRot = [];

  for (let xVal = xMin; xVal < xMax; xVal += step) {
    const sliceIndices = [];
    const lo = xVal - halfBin;
    const hi = xVal + halfBin;
    for (let i = 0; i < fgCount; i++) {
      if (rotX[i] >= lo && rotX[i] <= hi) {
        sliceIndices.push(i);
      }
    }
    if (sliceIndices.length === 0) continue;

    sliceIndices.sort((a, b) => rotY[a] - rotY[b]);

    // Split into gap-separated clusters along cross-axis
    const clusters = [];
    let currentCluster = [sliceIndices[0]];
    for (let i = 1; i < sliceIndices.length; i++) {
      const prevIdx = sliceIndices[i - 1];
      const currIdx = sliceIndices[i];
      if (rotY[currIdx] - rotY[prevIdx] > gapThreshold) {
        clusters.push(currentCluster);
        currentCluster = [currIdx];
      } else {
        currentCluster.push(currIdx);
      }
    }
    clusters.push(currentCluster);

    for (const cluster of clusters) {
      if (cluster.length === 0) continue;
      const cyVals = cluster.map((idx) => rotY[idx]);
      const medY = _medianSorted(cyVals);

      // Transform candidate back to original crop coordinates
      const candOx = xVal * cosA + medY * sinA + meanX;
      const candOy = -xVal * sinA + medY * cosA + meanY;
      const cxInt = Math.round(candOx);
      const cyInt = Math.round(candOy);

      if (cxInt >= 0 && cxInt < width && cyInt >= 0 && cyInt < height && compCrop[cyInt * width + cxInt] > 0) {
        spinePointsRot.push([xVal, medY]);
      } else {
        // Fallback: pick cluster point strictly inside mask closest to medY
        let bestIdx = -1;
        let bestDiff = Infinity;
        for (let k = 0; k < cluster.length; k++) {
          const ptIdx = cluster[k];
          const pxI = Math.round(xs[ptIdx]);
          const pyI = Math.round(ys[ptIdx]);
          if (pxI >= 0 && pxI < width && pyI >= 0 && pyI < height && compCrop[pyI * width + pxI] > 0) {
            const diff = Math.abs(rotY[ptIdx] - medY);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestIdx = ptIdx;
            }
          }
        }
        if (bestIdx !== -1) {
          spinePointsRot.push([rotX[bestIdx], rotY[bestIdx]]);
        }
      }
    }
  }

  const N = spinePointsRot.length;
  if (N < 2) {
    return {
      segments: [],
      angleDeg,
      aspectRatio,
      debug: { candidateCount: N, mstComponents: 0, connectedFragments: 0 },
    };
  }

  /** @type {Array<[number, number]>} */
  const ptsSpOrig = new Array(N);
  for (let i = 0; i < N; i++) {
    const rx = spinePointsRot[i][0];
    const ry = spinePointsRot[i][1];
    ptsSpOrig[i] = [
      rx * cosA + ry * sinA + meanX,
      -rx * sinA + ry * cosA + meanY,
    ];
  }

  // Step 3: Mask-constrained edge graph
  const maxJump = Math.max(40.0, step * 12.0);
  const maxJumpSq = maxJump * maxJump;
  const edges = [];

  for (let i = 0; i < N; i++) {
    const p1 = ptsSpOrig[i];
    const r1 = spinePointsRot[i];
    for (let j = i + 1; j < N; j++) {
      const r2 = spinePointsRot[j];
      const dx = r1[0] - r2[0];
      const dy = r1[1] - r2[1];
      const d2 = dx * dx + dy * dy;
      if (d2 <= maxJumpSq && isLineInMask(p1, ptsSpOrig[j], compCrop, width, height)) {
        edges.push({ d2, i, j });
      }
    }
  }

  edges.sort((a, b) => a.d2 - b.d2);

  // Step 4: Kruskal's MST via union-find
  const ufParent = new Int32Array(N);
  const ufRank = new Int32Array(N);
  for (let i = 0; i < N; i++) ufParent[i] = i;

  const ufFind = (x) => {
    while (ufParent[x] !== x) {
      ufParent[x] = ufParent[ufParent[x]];
      x = ufParent[x];
    }
    return x;
  };

  const ufUnion = (a, b) => {
    let ra = ufFind(a);
    let rb = ufFind(b);
    if (ra === rb) return false;
    if (ufRank[ra] < ufRank[rb]) {
      const tmp = ra;
      ra = rb;
      rb = tmp;
    }
    ufParent[rb] = ra;
    if (ufRank[ra] === ufRank[rb]) ufRank[ra] += 1;
    return true;
  };

  /** @type {number[][]} */
  const adjList = Array.from({ length: N }, () => []);
  let totalEdges = 0;

  for (let e = 0; e < edges.length; e++) {
    const { i, j } = edges[e];
    if (ufUnion(i, j)) {
      adjList[i].push(j);
      adjList[j].push(i);
      totalEdges++;
    }
  }

  if (totalEdges === 0) {
    return {
      segments: [],
      angleDeg,
      aspectRatio,
      debug: { candidateCount: N, mstComponents: 0, connectedFragments: 0 },
    };
  }

  // Step 5: Connected components in MST
  const compId = new Int32Array(N);
  compId.fill(-1);
  /** @type {Map<number, number[]>} */
  const compPts = new Map();
  let numComps = 0;

  for (let start = 0; start < N; start++) {
    if (compId[start] === -1) {
      const stack = [start];
      const nodes = [start];
      compId[start] = numComps;
      while (stack.length > 0) {
        const cur = stack.pop();
        const nbs = adjList[cur];
        for (let k = 0; k < nbs.length; k++) {
          const nb = nbs[k];
          if (compId[nb] === -1) {
            compId[nb] = numComps;
            nodes.push(nb);
            stack.push(nb);
          }
        }
      }
      compPts.set(numComps, nodes);
      numComps++;
    }
  }

  const compLen = (ptIndices) => {
    let total = 0.0;
    for (const idxI of ptIndices) {
      for (const nbI of adjList[idxI]) {
        if (nbI > idxI) {
          total += Math.hypot(
            ptsSpOrig[idxI][0] - ptsSpOrig[nbI][0],
            ptsSpOrig[idxI][1] - ptsSpOrig[nbI][1],
          );
        }
      }
    }
    return total;
  };

  // Step 6: Topology-aware maximal chain extraction
  const extractChainsFromNodes = (nodeSet) => {
    /** @type {Map<number, number[]>} */
    const subAdj = new Map();
    /** @type {Map<number, number>} */
    const subDeg = new Map();
    for (const i of nodeSet) {
      const filtered = adjList[i].filter((nb) => nodeSet.has(nb));
      subAdj.set(i, filtered);
      subDeg.set(i, filtered.length);
    }

    const edgeVisited = new Set();
    const chains = [];
    let startNodes = [];
    for (const i of nodeSet) {
      const deg = subDeg.get(i);
      if (deg === 1 || deg >= 3) startNodes.push(i);
    }
    if (startNodes.length === 0 && nodeSet.size > 0) {
      for (const i of nodeSet) {
        if (subDeg.get(i) > 0) {
          startNodes = [i];
          break;
        }
      }
    }

    for (const start of startNodes) {
      for (const nb of subAdj.get(start)) {
        const ek = start < nb ? `${start}:${nb}` : `${nb}:${start}`;
        if (edgeVisited.has(ek)) continue;
        const chain = [start, nb];
        edgeVisited.add(ek);
        let prev = start;
        let curr = nb;
        while (subDeg.get(curr) === 2) {
          const nxts = subAdj.get(curr).filter((x) => x !== prev);
          if (nxts.length === 0) break;
          const nxt = nxts[0];
          const ek2 = curr < nxt ? `${curr}:${nxt}` : `${nxt}:${curr}`;
          if (edgeVisited.has(ek2)) break;
          edgeVisited.add(ek2);
          chain.push(nxt);
          prev = curr;
          curr = nxt;
        }
        chains.push(chain);
      }
    }
    return chains;
  };

  // Identify main component (largest total edge length)
  let mainComp = 0;
  let maxCompLen = -1;
  for (const [cid, nodes] of compPts.entries()) {
    const l = compLen(nodes);
    if (l > maxCompLen) {
      maxCompLen = l;
      mainComp = cid;
    }
  }

  const mainChains = extractChainsFromNodes(new Set(compPts.get(mainComp)));
  /** @type {Array<Array<[number, number]>>} */
  const finalSegments = [];
  for (const ch of mainChains) {
    if (ch.length >= 2) {
      finalSegments.push(ch.map((idx) => [ptsSpOrig[idx][0], ptsSpOrig[idx][1]]));
    }
  }

  // Step 7: Build target raster for main network & run v35 topology-aware fragment connection
  const targetMat = cv.Mat.zeros(height, width, cv.CV_8UC1);
  let connectedFragments = 0;

  try {
    for (const seg of finalSegments) {
      _drawPolylineOnMask(cv, targetMat, seg);
    }

    const minFragLen = Math.max(step * 4.0, minLenPx * 0.4);
    const elongationThreshold = 2.5;

    // Helper: local outward tangent at endpoint
    const endpointTangent = (ep, adjNodeIndices, lookAhead = 4) => {
      if (!adjNodeIndices || adjNodeIndices.length === 0) return [0.0, 0.0];
      let prevPt = ep;
      let currIdx = adjNodeIndices[0];
      let currPt = ptsSpOrig[currIdx];

      for (let hop = 0; hop < lookAhead - 1; hop++) {
        const nbs = adjList[currIdx].filter((nb) => {
          const p = ptsSpOrig[nb];
          return Math.abs(p[0] - prevPt[0]) > 1e-5 || Math.abs(p[1] - prevPt[1]) > 1e-5;
        });
        if (nbs.length === 0) break;
        prevPt = currPt;
        currIdx = nbs[0];
        currPt = ptsSpOrig[currIdx];
      }

      const tx = ep[0] - currPt[0];
      const ty = ep[1] - currPt[1];
      const norm = Math.hypot(tx, ty);
      if (norm < 1e-6) return [0.0, 0.0];
      return [tx / norm, ty / norm];
    };

    // Helper: directional alignment score (0..1)
    const directionScore = (tangent, pathArr) => {
      if (!pathArr || pathArr.length < 2) return 0.0;
      const cx = pathArr[1][0] - pathArr[0][0];
      const cy = pathArr[1][1] - pathArr[0][1];
      const cNorm = Math.hypot(cx, cy);
      if (cNorm < 1e-6) return 0.0;
      const dot = tangent[0] * (cx / cNorm) + tangent[1] * (cy / cNorm);
      return clamp((dot + 1.0) / 2.0, 0.0, 1.0);
    };

    // Union-Find UF2 for cycle prevention across accepted connections
    const uf2Parent = new Int32Array(N);
    const uf2Rank = new Int32Array(N);
    for (let i = 0; i < N; i++) uf2Parent[i] = i;

    const uf2Find = (x) => {
      while (uf2Parent[x] !== x) {
        uf2Parent[x] = uf2Parent[uf2Parent[x]];
        x = uf2Parent[x];
      }
      return x;
    };

    const uf2Union = (a, b) => {
      let ra = uf2Find(a);
      let rb = uf2Find(b);
      if (ra === rb) return false;
      if (uf2Rank[ra] < uf2Rank[rb]) {
        const tmp = ra;
        ra = rb;
        rb = tmp;
      }
      uf2Parent[rb] = ra;
      if (uf2Rank[ra] === uf2Rank[rb]) uf2Rank[ra] += 1;
      return true;
    };

    for (let i = 0; i < N; i++) {
      for (const j of adjList[i]) {
        if (j > i) uf2Union(i, j);
      }
    }

    const nearestNodeToPixel = (pxCoord) => {
      let bestIdx = 0;
      let bestD2 = Infinity;
      const px = pxCoord[0];
      const py = pxCoord[1];
      for (let i = 0; i < N; i++) {
        const dx = ptsSpOrig[i][0] - px;
        const dy = ptsSpOrig[i][1] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    const buildConnSeg = (epPt, pathArr) => {
      const tgt = pathArr[pathArr.length - 1];
      if (isLineInMask(epPt, tgt, compCrop, width, height)) {
        return [
          [epPt[0], epPt[1]],
          [tgt[0], tgt[1]],
        ];
      }
      const dec = Math.max(1, Math.trunc(step));
      const decP = [];
      for (let idx = 0; idx < pathArr.length; idx += dec) {
        decP.push([pathArr[idx][0], pathArr[idx][1]]);
      }
      const last = decP[decP.length - 1];
      if (!last || last[0] !== tgt[0] || last[1] !== tgt[1]) {
        decP.push([tgt[0], tgt[1]]);
      }
      return decP;
    };

    // Process each non-main fragment component
    for (const [c, nodesArr] of compPts.entries()) {
      if (c === mainComp) continue;
      const cNodes = new Set(nodesArr);
      const cLen = compLen(nodesArr);

      if (cLen < minFragLen || cNodes.size < 3) continue;

      const cChains = extractChainsFromNodes(cNodes);
      const cSegs = cChains
        .filter((ch) => ch.length >= 2)
        .map((ch) => ch.map((idx) => [ptsSpOrig[idx][0], ptsSpOrig[idx][1]]));
      if (cSegs.length === 0) continue;

      /** @type {Map<number, number[]>} */
      const subAdjC = new Map();
      const leafNodes = [];
      for (const i of cNodes) {
        const nbs = adjList[i].filter((nb) => cNodes.has(nb));
        subAdjC.set(i, nbs);
        if (nbs.length === 1) leafNodes.push(i);
      }

      let epNodes;
      if (leafNodes.length >= 2) {
        epNodes = leafNodes;
      } else if (cSegs[0].length >= 2) {
        const epSet = new Set();
        for (const ch of cChains) {
          if (ch.length >= 1) epSet.add(ch[0]);
          if (ch.length >= 2 && ch[ch.length - 1] !== ch[0]) epSet.add(ch[ch.length - 1]);
        }
        epNodes = Array.from(epSet);
        if (epNodes.length === 0) continue;
      } else {
        continue;
      }

      const wDist = 0.6;
      const wDir = 0.4;
      const maxConnDist = Math.max(60.0, step * 20.0);
      const candidates = [];

      for (const epNode of epNodes) {
        const ep = ptsSpOrig[epNode];
        const tangent = endpointTangent(ep, subAdjC.get(epNode), 4);
        const { path: pathArr, length: dist } = bfsToTarget(ep, targetMat.data, compCrop, width, height);
        if (!pathArr || dist > maxConnDist) continue;

        const distNorm = dist / maxConnDist;
        const dirSc = directionScore(tangent, pathArr);
        const score = wDist * (1.0 - distNorm) + wDir * dirSc;
        candidates.push({ score, epNode, pathArr, dist });
      }

      if (candidates.length === 0) {
        if (cLen >= minLenPx) {
          finalSegments.push(...cSegs);
          for (const seg of cSegs) {
            _drawPolylineOnMask(cv, targetMat, seg);
          }
        }
        continue;
      }

      candidates.sort((a, b) => b.score - a.score);

      const best = candidates[0];
      const second = candidates.length >= 2 ? candidates[1] : null;
      const bestEp = ptsSpOrig[best.epNode];
      const bestLand = best.pathArr[best.pathArr.length - 1];
      const bestLandNode = nearestNodeToPixel(bestLand);

      let allowDual = false;
      if (second !== null && cLen >= minLenPx) {
        const secLand = second.pathArr[second.pathArr.length - 1];
        const secLandNode = nearestNodeToPixel(secLand);

        const tgtSep = Math.hypot(bestLand[0] - secLand[0], bestLand[1] - secLand[1]);
        let minSep = Math.max(20.0, cLen * 0.4);

        const wouldCycle =
          uf2Find(best.epNode) === uf2Find(secLandNode) ||
          uf2Find(bestLandNode) === uf2Find(second.epNode);

        if (aspectRatio >= elongationThreshold) {
          minSep = Math.max(minSep, cLen * 0.6);
        }

        if (tgtSep >= minSep) {
          if (!wouldCycle) {
            allowDual = true;
          } else if (aspectRatio < elongationThreshold && cLen >= minLenPx * 1.5) {
            allowDual = true;
          }
        }
      }

      const connSegs = [];
      const cs = buildConnSeg(bestEp, best.pathArr);
      if (cs) {
        connSegs.push(cs);
        uf2Union(best.epNode, bestLandNode);
      }

      if (allowDual && second !== null) {
        const secEpPt = ptsSpOrig[second.epNode];
        const cs2 = buildConnSeg(secEpPt, second.pathArr);
        if (cs2) {
          connSegs.push(cs2);
          uf2Union(second.epNode, nearestNodeToPixel(second.pathArr[second.pathArr.length - 1]));
        }
      }

      const connectedAny = connSegs.length > 0;
      if (connectedAny) connectedFragments++;

      if (connectedAny || cLen >= minLenPx) {
        finalSegments.push(...cSegs, ...connSegs);
        for (const seg of cSegs) {
          _drawPolylineOnMask(cv, targetMat, seg);
        }
      }
    }
  } finally {
    targetMat.delete();
  }

  // Step 8: Final smooth, mask-split validation, and length filtering
  /** @type {Array<Array<[number, number]>>} */
  const spineSegmentsOrig = [];
  const minSubLen = Math.max(3.0, minLenPx / 5.0);

  for (const seg of finalSegments) {
    if (seg.length < 2) continue;
    const segOrig = seg.map((pt) => [pt[0], pt[1]]);

    if (segOrig.length >= 3) {
      for (let k = 1; k < segOrig.length - 1; k++) {
        /** @type {[number, number]} */
        const cand = [
          (segOrig[k - 1][0] + segOrig[k][0] + segOrig[k + 1][0]) / 3.0,
          (segOrig[k - 1][1] + segOrig[k][1] + segOrig[k + 1][1]) / 3.0,
        ];
        if (
          isLineInMask(segOrig[k - 1], cand, compCrop, width, height) &&
          isLineInMask(cand, segOrig[k + 1], compCrop, width, height)
        ) {
          segOrig[k] = cand;
        }
      }
    }

    const subSegs = [];
    let currSub = [segOrig[0]];
    for (let k = 0; k < segOrig.length - 1; k++) {
      if (isLineInMask(segOrig[k], segOrig[k + 1], compCrop, width, height)) {
        currSub.push(segOrig[k + 1]);
      } else {
        if (currSub.length >= 2) subSegs.push(currSub);
        currSub = [segOrig[k + 1]];
      }
    }
    if (currSub.length >= 2) subSegs.push(currSub);

    for (const sub of subSegs) {
      if (_polylineLength(sub) > minSubLen) {
        spineSegmentsOrig.push(sub);
      }
    }
  }

  // Douglas-Peucker simplification (v37) via cv.approxPolyDP
  /** @type {Array<Array<[number, number]>>} */
  const simplifiedSegments = [];

  for (const seg of spineSegmentsOrig) {
    if (seg.length < 2) continue;
    const segLenDp = _polylineLength(seg);
    const epsilon = clamp(segLenDp * 0.015, 1.5, 4.0);

    const flat = new Float32Array(seg.length * 2);
    for (let k = 0; k < seg.length; k++) {
      flat[k * 2] = seg[k][0];
      flat[k * 2 + 1] = seg[k][1];
    }

    const segCv = cv.matFromArray(seg.length, 1, cv.CV_32FC2, flat);
    const approxCv = new cv.Mat();
    try {
      cv.approxPolyDP(segCv, approxCv, epsilon, false);
      if (approxCv.rows >= 2) {
        const aData = approxCv.data32F;
        /** @type {Array<[number, number]>} */
        const approxPts = [];
        for (let k = 0; k < approxCv.rows; k++) {
          approxPts.push([aData[k * 2], aData[k * 2 + 1]]);
        }
        simplifiedSegments.push(approxPts);
      } else {
        simplifiedSegments.push(seg);
      }
    } finally {
      segCv.delete();
      approxCv.delete();
    }
  }

  return {
    segments: simplifiedSegments,
    angleDeg,
    aspectRatio,
    debug: {
      candidateCount: N,
      mstComponents: numComps,
      connectedFragments,
    },
  };
}
