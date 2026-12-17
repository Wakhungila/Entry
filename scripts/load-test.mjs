import http from "node:http";

const BASE = process.env.LOAD_TEST_URL || "http://localhost:3000";
const CONCURRENCY = Number(process.env.LOAD_TEST_CONCURRENCY || 20);
const REQUESTS = Number(process.env.LOAD_TEST_REQUESTS || 200);

let done = 0;
let ok = 0;
let fail = 0;
const start = Date.now();

function one() {
  return new Promise((resolve) => {
    const req = http.get(`${BASE}/`, (res) => {
      res.resume();
      if (res.statusCode && res.statusCode < 400) ok++; else fail++;
      resolve(null);
    });
    req.on("error", () => { fail++; resolve(null); });
  });
}

async function main() {
  const batches = Math.ceil(REQUESTS / CONCURRENCY);
  for (let b = 0; b < batches; b++) {
    const size = Math.min(CONCURRENCY, REQUESTS - done);
    await Promise.all(Array.from({ length: size }, () => one().then(() => { done++; })));
  }
  const elapsed = (Date.now() - start) / 1000;
  console.log(`Requests: ${REQUESTS}, OK: ${ok}, Fail: ${fail}, Time: ${elapsed.toFixed(2)}s, RPS: ${(REQUESTS / elapsed).toFixed(1)}`);
}

main();
EOF
echo done