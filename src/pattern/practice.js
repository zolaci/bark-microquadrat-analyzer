// A reproducible 10 × 8 cm calibration exercise. Each of four transverse
// rows contains two ellipses, two diamonds and two circular footprints.
export function practiceImage() {
  const width = 1000, height = 800;
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 127;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  for (let x = 0; x < width; x++) {
    let grain = 0;
    for (let y = 0; y < height; y++) {
      grain = grain * 0.97 + 1.4 * noise();
      const p = 4 * (y * width + x);
      const shade = grain + 10 * noise() + 5 * Math.sin(x/22 + Math.sin(y/71)) + 5 * Math.cos(y/123);
      data[p] = 156 + shade;
      data[p+1] = 135 + shade;
      data[p+2] = 112 + shade;
      data[p+3] = 255;
    }
  }
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const cx = 100 + 160 * col + Math.round(noise() * 40);
      const cy = 100 + 200 * row + Math.round(noise() * 10);
      const kind = (col + row) % 3;
      const radius = 39 + Math.round(noise() * 14);
      const halfWidth = 15 + Math.round(noise() * 4);
      const rgb = (row + col) % 2 ? [231, 210, 170] : [79, 52, 39];
      for (let v = -radius; v <= radius; v++) {
        for (let u = -radius; u <= radius; u++) {
          const inside = kind === 0 ? (u / radius) ** 2 + (v / halfWidth) ** 2 <= 1 :
            kind === 1 ? Math.abs(u / halfWidth) + Math.abs(v / radius) <= 1 :
            u*u + v*v <= (radius * 0.6) ** 2;
          if (!inside) continue;
          const p = 4 * ((cy + v) * width + cx + u);
          const shade = 9 * noise() - 7 * v / radius;
          for (let i = 0; i < 3; i++) data[p+i] = rgb[i] + shade;
        }
      }
    }
  }
  return { width, height, data };
}

export async function practiceFile() {
  const { width, height, data } = practiceImage();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  const png = await new Promise(resolve => canvas.toBlob(resolve));
  if (!png) throw Error('Could not render practice image');
  return new File([png], 'synthetic-patterns-10cm.png', { type: 'image/png' });
}
