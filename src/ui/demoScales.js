// Horizontal centres of the 101 printed millimetre divisions on each scale
// in demo/for_rectification.jpg (3060 × 4080). The spacing varies across the
// photo. Each ordinate follows the trace through the 0, 50 and 100 mm marks.
function scale(xs, start, middle, end) {
  return xs.map((x, i) => {
    const [a, b, y0, y1] = i <= 50 ? [0, 50, start, middle] : [50, 100, middle, end];
    return [x, y0 + (y1 - y0) * (x - xs[a]) / (xs[b] - xs[a])];
  });
}

export const referenceScales = [
  scale([
    753.57, 767.41, 781.82, 796.19, 810.31, 824.73, 839.14, 853.38, 867.99, 882.18,
    896.75, 911.14, 925.53, 940.06, 954.56, 969.28, 983.97, 998.61, 1013.39, 1028.31,
    1042.93, 1058.04, 1072.93, 1088.01, 1103.25, 1118.57, 1133.97, 1149.44, 1164.87, 1180.30,
    1196.06, 1211.45, 1227.21, 1242.82, 1258.29, 1273.96, 1289.59, 1305.06, 1320.87, 1336.37,
    1352.18, 1367.87, 1383.46, 1399.17, 1415.14, 1430.96, 1446.93, 1462.74, 1478.52, 1494.10,
    1510.09, 1525.79, 1541.44, 1557.09, 1572.96, 1588.82, 1604.60, 1620.29, 1636.29, 1652.26,
    1668.14, 1683.96, 1699.80, 1715.51, 1731.16, 1746.99, 1762.74, 1778.35, 1794.04, 1809.74,
    1825.33, 1840.77, 1856.01, 1871.31, 1886.92, 1902.10, 1917.74, 1933.03, 1948.29, 1963.30,
    1978.33, 1992.70, 2007.10, 2021.37, 2035.65, 2049.91, 2064.20, 2078.33, 2092.32, 2106.27,
    2119.93, 2132.87, 2145.46, 2157.90, 2170.31, 2182.71, 2195.05, 2207.18, 2219.17, 2231.31,
    2243.57,
  ], 887, 866, 911),
  scale([
    765.01, 778.14, 791.37, 804.63, 818.22, 831.62, 845.31, 859.31, 873.20, 886.94,
    901.15, 915.13, 929.36, 943.41, 957.27, 971.25, 985.41, 999.34, 1013.54, 1027.84,
    1041.87, 1056.36, 1070.42, 1084.80, 1098.98, 1113.43, 1127.66, 1142.18, 1156.27, 1170.65,
    1185.07, 1199.30, 1214.00, 1228.21, 1242.85, 1257.03, 1271.68, 1285.93, 1300.17, 1314.61,
    1328.95, 1343.05, 1357.58, 1371.74, 1385.95, 1400.43, 1414.72, 1428.90, 1443.16, 1457.27,
    1471.65, 1485.67, 1499.96, 1514.21, 1528.31, 1542.36, 1556.49, 1570.57, 1584.67, 1598.52,
    1612.72, 1626.59, 1641.02, 1654.88, 1669.15, 1683.14, 1697.10, 1711.22, 1725.18, 1739.00,
    1753.32, 1766.98, 1780.96, 1794.90, 1808.88, 1822.58, 1836.38, 1849.96, 1863.56, 1876.99,
    1890.38, 1903.62, 1916.52, 1929.50, 1942.34, 1955.44, 1968.04, 1981.19, 1993.73, 2006.73,
    2019.43, 2031.68, 2043.82, 2055.85, 2067.77, 2079.63, 2091.16, 2102.73, 2113.63, 2124.15,
    2134.88,
  ], 2921, 2941, 2881),
];

// Keep the full 56 px touch disc, its glow and a finger-width of extra
// space inside the canvas at 0 and 100. The two half-scales differ in length.
export function overviewScale(points, width, height) {
  const x = points[50][0];
  const halfSpan = Math.max(x - points[0][0], points[100][0] - x);
  const inset = Math.min(68, width / 4);
  return Math.min((width / 2 - inset) / halfSpan, height / 560);
}

// Both lists run left to right. Even the closest divisions are over 10 px
// apart, so a mark can belong to at most one 5 px neighbourhood. Keep the
// nearest candidate there and flag any duplicates independently of omissions.
export function graduationCorrections(points, reference) {
  const corrections = [];
  let i = 0;
  for (const point of reference) {
    const [x, y] = point;
    let best = -1;
    let distance = 5;
    const start = i;
    while (i < points.length && points[i][0] < x + 5) {
      const d = Math.hypot(points[i][0] - x, points[i][1] - y);
      if (d < distance) {
        best = i;
        distance = d;
      }
      i++;
    }
    for (let j = start; j < i; j++) {
      if (j !== best) corrections.push({ point: points[j], action: 'delete' });
    }
    if (best === -1) corrections.push({ point, action: 'add' });
  }
  while (i < points.length) corrections.push({ point: points[i++], action: 'delete' });
  return corrections;
}
