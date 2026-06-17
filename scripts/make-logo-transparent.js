/**
 * Removes near-black background from logo PNG (flood-fill from edges).
 * Keeps inner black logo details (e.g. the M lines inside the shield).
 */
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const src = path.join(__dirname, '../public/images/mt-books-logo.png');
const dst = src;
const THRESH = 45;

const data = fs.readFileSync(src);
const png = PNG.sync.read(data);
const { width, height, data: px } = png;
const visited = new Uint8Array(width * height);
const queue = [];

function idx(x, y) { return (y * width + x) * 4; }
function isBg(x, y) {
  const i = idx(x, y);
  return px[i] <= THRESH && px[i + 1] <= THRESH && px[i + 2] <= THRESH;
}
function push(x, y) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const p = y * width + x;
  if (visited[p]) return;
  if (!isBg(x, y)) return;
  visited[p] = 1;
  queue.push([x, y]);
}

for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y); }

while (queue.length) {
  const [x, y] = queue.pop();
  const i = idx(x, y);
  px[i + 3] = 0;
  push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
}

fs.writeFileSync(dst, PNG.sync.write(png));
console.log('Saved transparent logo:', dst, `${width}x${height}`);
