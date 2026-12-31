// The detector must not see colour hidden by transparency. Ordinary opaque
// photos without a class mask still take the single-table path.
function hasTransparentPixels(data) {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 128) return true;
  }
  return false;
}

export function searchDomain({ data, width, height }, areaMask) {
  const size = (width + 1) * (height + 1);
  const support = areaMask || hasTransparentPixels(data) ? new Uint32Array(size) : null;
  const included = i => (!areaMask || !!areaMask.data[i]) && data[4*i+3] >= 128;
  if (support) {
    for (let y = 0, i = 0, p = width + 2; y < height; y++, p++) {
      let row = 0;
      for (let x = 0; x < width; x++, i++, p++) {
        if (included(i)) row++;
        support[p] = support[p-width-1] + row;
      }
    }
  }
  const eligible = (x, y) => x >= 0 && y >= 0 && x < width && y < height &&
    included(Math.floor(y)*width + Math.floor(x));
  const sizePx = support ? support[size-1] : width*height;
  return { data, width, height, included, eligible, support, sizePx, restricted: !!areaMask };
}

export function fieldMean(table, { width, height, included, support }, sample) {
  const pitch = width + 1;
  for (let y = 0, i = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++, i++) {
      const k = y * pitch + x + 1;
      if (!support || included(i)) row += sample(x, y, i*4);
      table[k+pitch] = table[k] + row;
    }
  }
  return (x, y, r) => {
    const l = Math.max(0, x-r), t = Math.max(0, y-r);
    const b = Math.min(height, y+r+1), a = Math.min(width, x+r+1);
    const br = b*pitch+a, bl = b*pitch+l, tr = t*pitch+a, tl = t*pitch+l;
    const count = support ? support[br] - support[bl] - support[tr] + support[tl] : (a-l)*(b-t);
    return count ? (table[br] - table[bl] - table[tr] + table[tl]) / count : 0;
  };
}
