/**
 * Extract dominant colors from an image for dynamic gradient backgrounds.
 * Uses Canvas API - works with same-origin, data URLs, and CORS-enabled images.
 */
export function extractDominantColors(imageUrl, colorCount = 2) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 64;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        const pixels = imageData.data;

        const colorBuckets = new Map();
        const bucketSize = 32;

        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const a = pixels[i + 3];

          if (a < 128) continue;
          const brightness = (r + g + b) / 3;
          if (brightness < 20 || brightness > 235) continue;

          const key = [r, g, b].map((value) => Math.floor(value / bucketSize)).join(",");
          const bucket = colorBuckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
          bucket.r += r;
          bucket.g += g;
          bucket.b += b;
          bucket.count += 1;
          colorBuckets.set(key, bucket);
        }

        const sorted = [...colorBuckets.values()].sort((a, b) => b.count - a.count);
        const colors = [];
        const minimumSamples = Math.max(1, (sorted[0]?.count ?? 0) * 0.03);
        const minimumDistanceSquared = 75 ** 2;
        for (const { r, g, b, count } of sorted) {
          if (colors.length >= colorCount || count < minimumSamples) break;

          const color = { r: r / count, g: g / count, b: b / count };
          const isDistinct = colors.every((other) =>
            (other.r - color.r) ** 2 +
            (other.g - color.g) ** 2 +
            (other.b - color.b) ** 2 >= minimumDistanceSquared,
          );
          if (isDistinct) colors.push(color);
        }

        if (colors.length === 0) {
          resolve(null);
          return;
        }

        resolve(colors);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

/**
 * Darken RGB colors for use behind the player controls.
 */
export function toDarkGradientColors(rgbColors) {
  if (!rgbColors?.length) return null;

  return rgbColors.map(({ r, g, b }) => {
    const factor = 0.45;
    const darkR = Math.round(r * factor);
    const darkG = Math.round(g * factor);
    const darkB = Math.round(b * factor);
    return `rgb(${darkR},${darkG},${darkB})`;
  });
}
