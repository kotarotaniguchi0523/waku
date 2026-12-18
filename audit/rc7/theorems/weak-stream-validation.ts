import assert from 'node:assert/strict';
import { renderWithWeakPromises } from '../../../packages/waku/src/lib/utils-server/weak-promise-stream.ts';
import { createWeakPromise } from '../../../packages/waku/src/lib/utils-server/weak-promise.ts';

const enc = new TextEncoder();
const tick = () => new Promise<void>((r) => setImmediate(r));
const weakRow = '1:"$$雪"\n';
const missingRow = '1:"$undefined"\n';
const root = '0:{"INTENT":"$@1","data":"$2","text":"雪"}\n';
const textRow = '3:{"text":"普通"}\n';
let cases = 0;

async function run(cuts: number[], timing: number) {
  const weak = createWeakPromise();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let marker!: Promise<string>;
  const output = renderWithWeakPromises({ INTENT: weak.promise }, (model) => {
    marker = model.INTENT as Promise<string>;
    return new ReadableStream({
      start(c) {
        controller = c;
      },
    });
  });
  const body = JSON.stringify(await marker);
  const markerRow = '1:' + body + '\n';
  // The binary payload contains an exact marker lookalike and embedded newlines.
  const binary = 'x\n1:' + body + '\n雪';
  const header = '2:o' + enc.encode(binary).length.toString(16) + ',';
  const bytes = enc.encode(markerRow + header + binary + root + textRow);
  const expected = header + binary + root + textRow;
  const read = new Response(output).text();
  let prev = 0;
  const positions = [
    ...cuts.filter((x) => x > 0 && x < bytes.length),
    bytes.length,
  ];
  if (timing === 0) weak.resolve('$雪');
  for (let i = 0; i < positions.length; i++) {
    const end = positions[i]!;
    controller.enqueue(bytes.slice(prev, end));
    prev = end;
    await tick();
    if (timing === i + 1) {
      weak.resolve('$雪');
      weak.resolve('ignored');
    }
  }
  controller.close();
  const actual = await read;
  const row = timing < 0 ? missingRow : weakRow;
  // A weak row can appear only at a complete record boundary.
  const boundaries = [
    0,
    (header + binary).length,
    (header + binary + root).length,
    expected.length,
  ];
  assert.ok(
    boundaries.some(
      (i) => actual === expected.slice(0, i) + row + expected.slice(i),
    ),
    JSON.stringify({ cuts, timing, actual }),
  );
  if (timing < 0) weak.resolve('late');
  cases++;
  return bytes.length;
}
const length = await run([], 0);
for (let cut = 1; cut < length; cut++) {
  for (const timing of [-1, 0, 1, 2]) await run([cut], timing);
}
// All pairs of cuts near marker, length header and payload boundaries.
for (let a = 1; a < length; a += 7) {
  for (let b = a + 1; b < length; b += 11) {
    for (const timing of [1, 2, 3]) await run([a, b], timing);
  }
}
console.log(
  'PASS: ' + cases + ' real Flight stream fragmentation/publication cases',
);
