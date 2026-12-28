"use strict";
// Puts the map on the web, for one environment:
//   node server/publish.js test
//   node server/publish.js prod     GitHub does this one, after a merge
// Where the files go comes from the stack that SAM made. This script changes files there, and nothing else in AWS.
const { execFile } = require("node:child_process"), { promisify } = require("node:util"), { createHash } = require("node:crypto"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const address = require("./address.js");
const ROOT = path.join(__dirname, ".."), REGION = "us-east-1";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };
// Browsers ask every time whether a file is still the newest. CloudFront keeps its copy until the next publish.
const KEEP = "public, max-age=0, s-maxage=31536000, must-revalidate";
// These two come last. A phone that sees a new sw.js loads everything again, so by then all of it has to be the new one.
const LAST = ["index.html", "sw.js"];
const typeOf = (name) => { const type = TYPES[path.extname(name)]; if (!type) throw new Error(`What kind of file is ${name}? Add it to TYPES in server/publish.js.`); return type; };
const hash = (...parts) => parts.reduce((sum, part) => sum.update(part), createHash("sha256")).digest("hex");

// The files of the map and what is in them. Nothing else of the repository is published. `cloud` is for test: where its accounts
// are. Those of prod are in cloud.js.
function collect(env, to, cloud) {
  const files = new Map(), add = (name) => { typeOf(name); files.set(name, fs.readFileSync(path.join(ROOT, name))); };
  for (const name of fs.readdirSync(ROOT)) if (name.endsWith(".js") && name !== "playwright.config.js") add(name);
  for (const name of ["index.html", "style.css", "manifest.webmanifest"]) add(name);
  for (const dir of ["data", "icons", "vendor"]) for (const one of fs.readdirSync(path.join(ROOT, dir), { recursive: true, withFileTypes: true })) if (one.isFile()) add(path.relative(ROOT, path.join(one.parentPath, one.name)).replaceAll("\\", "/"));
  const edit = (name, change) => { const before = files.get(name).toString(), after = change(before); if (after === before) throw new Error(`${name} is not what server/publish.js expects.`); files.set(name, Buffer.from(after)); };
  if (env === "test") {
    // The same map, but nobody should take it for the real one, or find it by searching the web.
    edit("index.html", (page) => address.put(page, to).replace('content="PA Trails"', 'content="PA Trails test"'));
    edit("manifest.webmanifest", (text) => JSON.stringify({ ...JSON.parse(text), name: "Pennsylvania backpacking map (test)", short_name: "PA Trails test" }));
    edit("cloud.js", (text) => text.replace(/window\.CLOUD = [^;]+;/, () => `window.CLOUD = ${JSON.stringify({ env, ...cloud })};`));
    files.set("robots.txt", Buffer.from("User-agent: *\nDisallow: /\n"));
  }
  // The version tells phones that there is something new. It comes from the files, so it stays the same if they do.
  const version = hash(...[...files].sort(([a], [b]) => (a < b ? -1 : 1)).flat()).slice(0, 12);
  edit("sw.js", (text) => text.replace('VERSION = "dev"', `VERSION = "${version}"`));
  return { files, version };
}
function write(files, dir) {
  for (const [name, bytes] of files) { fs.mkdirSync(path.join(dir, path.dirname(name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), bytes); }
}

// What GitHub prints is public, so account numbers stay out of it.
const quiet = (text) => String(text).replace(/\b\d{12}\b/g, "(account)");
async function aws(...args) {
  try { return (await promisify(execFile)("aws", [...args, "--region", REGION], { env: { ...process.env, AWS_PAGER: "" }, maxBuffer: 1e8 })).stdout; } catch (error) { throw new Error(quiet(`aws ${args.slice(0, 2).join(" ")}: ${error.stderr || error.message}`)); }
}
async function forget(distribution, paths) {
  const ask = async (...args) => JSON.parse(await aws("cloudfront", ...args, "--distribution-id", distribution, "--output", "json")).Invalidation;
  // This takes some seconds. AWS's own command for waiting looks only every 20.
  for (let one = await ask("create-invalidation", "--paths", ...paths), n = 0; one.Status !== "Completed"; n++) {
    if (n > 300) throw new Error("CloudFront still has the old files.");
    await new Promise((done) => setTimeout(done, 1000));
    one = await ask("get-invalidation", "--id", one.Id);
  }
}
// One command for each kind of file, because each kind needs its type said.
async function upload(files, bucket) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "map-"));
  try {
    await Promise.all([...Map.groupBy(files.keys(), typeOf)].map(async ([type, names], n) => {
      const own = path.join(dir, String(n));
      write(new Map(names.map((name) => [name, files.get(name)])), own);
      await aws("s3", "cp", own, `s3://${bucket}/`, "--recursive", "--only-show-errors", "--content-type", type, "--cache-control", KEEP);
    }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Reads the map back from its address, the way a browser gets it.
async function check(files, to) {
  const wrong = [];
  await Promise.all([...files].map(async ([name, bytes]) => {
    const reply = await fetch(new URL(name === "index.html" ? "" : name, to), { cache: "no-store" }), got = Buffer.from(await reply.arrayBuffer());
    if (!reply.ok || hash(got) !== hash(bytes)) wrong.push(`${name}: ${reply.ok ? "not the new one" : `answer ${reply.status}`}`);
    else if (reply.headers.get("content-type") !== typeOf(name)) wrong.push(`${name}: sent as ${reply.headers.get("content-type")}`);
  }));
  if (wrong.length) throw new Error(`The address does not have the new map yet.\n${wrong.join("\n")}`);
}

async function publish(env) {
  const { Outputs } = JSON.parse(await aws("cloudformation", "describe-stacks", "--stack-name", `backpacking-mapper-${env}`, "--output", "json")).Stacks[0];
  const out = Object.fromEntries(Outputs.map((one) => [one.OutputKey, one.OutputValue])), told = address.of(fs.readFileSync(path.join(ROOT, "index.html"), "utf8"));
  if (env === "prod" && told !== out.Address) throw new Error(`The page leads to ${told}, but prod is at ${out.Address}. Run: node server/address.js ${out.Address}`);
  const { files, version } = collect(env, out.Address, { signIn: out.SignIn, client: out.Client, api: out.Api?.replace(/\/$/, "") }), pick = (last) => new Map([...files].filter(([name]) => LAST.includes(name) === last));
  await upload(pick(false), out.Bucket);
  await forget(out.Distribution, ["/*"]);
  await upload(pick(true), out.Bucket);
  await forget(out.Distribution, ["/", ...LAST.map((name) => `/${name}`)]);
  await check(files, out.Address);
  // Only now can the files go that the map no longer has.
  const old = (JSON.parse(await aws("s3api", "list-objects-v2", "--bucket", out.Bucket, "--output", "json") || "{}").Contents ?? []).map((one) => one.Key).filter((name) => !files.has(name));
  for (const name of old) await aws("s3", "rm", `s3://${out.Bucket}/${name}`, "--only-show-errors");
  console.log(`${env}: ${files.size} files, version ${version}${old.length ? `, ${old.length} old ones removed` : ""}.${env === "prod" ? ` ${out.Address}` : ""}`);
}
module.exports = { collect, TYPES };

async function main([env]) {
  if (!["test", "prod"].includes(env)) throw new Error("Say where: node server/publish.js test, or prod");
  await publish(env);
}
if (require.main === module) main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
