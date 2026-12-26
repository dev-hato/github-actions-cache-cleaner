import assert from "node:assert/strict";
import test from "node:test";
import cleaner from "../dist/clean-cache.js";

const GiB = 1024 ** 3;
const repo = { owner: "org", repo: "example" };

async function clean(caches) {
  const deleted = [];
  const actions = {
    getActionsCacheList() {},
    async deleteActionsCacheByKey(params) {
      assert.deepEqual(params, { ...repo, key: params.key });
      deleted.push(params.key);
    },
  };
  const github = {
    rest: { actions },
    async paginate(endpoint, params) {
      assert.equal(endpoint, actions.getActionsCacheList);
      assert.deepEqual(params, {
        ...repo,
        sort: "last_accessed_at",
        direction: "asc",
      });
      return caches;
    },
  };
  await cleaner.script(github, { repo });
  return deleted;
}

test("stop at exactly 7 GiB", async () => {
  const full = { key: "new", size_in_bytes: 7 * GiB };
  assert.deepEqual(await clean([full]), []);
  assert.deepEqual(await clean([{ key: "old", size_in_bytes: 1 }, full]), [
    "old",
  ]);
});

test("skip incomplete entries and delete each key at most once", async () => {
  const entry = { key: "same", size_in_bytes: GiB };
  const deleted = await clean([
    { key: "missing-size" },
    { size_in_bytes: GiB },
    entry,
    entry,
    { key: "next", size_in_bytes: 8 * GiB },
  ]);
  assert.deepEqual(deleted, ["same", "next"]);
});

test("the 40-candidate limit includes skipped entries", async () => {
  const caches = Array.from({ length: 39 }, () => ({}));
  caches.push(
    { key: "last", size_in_bytes: GiB },
    { key: "beyond", size_in_bytes: 8 * GiB },
  );
  assert.deepEqual(await clean(caches), ["last"]);
});

test("deleting one key removes its size across refs before deciding on the next key", async () => {
  const deleted = await clean([
    { key: "shared", ref: "refs/heads/main", size_in_bytes: GiB },
    { key: "keep", ref: "refs/heads/main", size_in_bytes: 4 * GiB },
    { key: "shared", ref: "refs/heads/feature", size_in_bytes: 4 * GiB },
  ]);
  assert.deepEqual(deleted, ["shared"]);
});
