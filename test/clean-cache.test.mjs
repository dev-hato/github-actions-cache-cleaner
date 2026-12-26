import assert from "node:assert/strict";
import test from "node:test";
import { RequestError } from "@octokit/request-error";
import cleaner from "../dist/clean-cache.js";

const GiB = 1024 ** 3;
const repo = { owner: "org", repo: "example" };

async function clean(caches, { firstDeleteError, refreshedCaches } = {}) {
  const lists = [caches, refreshedCaches];
  const deleted = [];
  const actions = {
    getActionsCacheList() {},
    async deleteActionsCacheByKey(params) {
      assert.deepEqual(params, { ...repo, key: params.key });
      deleted.push(params.key);
      if (firstDeleteError && deleted.length === 1) throw firstDeleteError;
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
      return lists.shift();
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

function requestError(status) {
  // github-script uses a different copy of Octokit than the action bundle.
  return new RequestError("Cache deletion failed", status, {
    request: { method: "DELETE", url: "/actions/caches", headers: {} },
  });
}

test("a 404 from github-script refreshes both the total and the sizes by key", async () => {
  const deleted = await clean(
    [
      { key: "gone", size_in_bytes: 10 * GiB },
      { key: "shared", size_in_bytes: GiB },
    ],
    {
      firstDeleteError: requestError(404),
      refreshedCaches: [
        { key: "shared", size_in_bytes: GiB },
        { key: "keep", size_in_bytes: 6 * GiB },
        { key: "shared", size_in_bytes: 2 * GiB },
      ],
    },
  );
  assert.deepEqual(deleted, ["gone", "shared"]);
});

test("a permission error propagates without refreshing the list", async () => {
  const error = requestError(403);
  await assert.rejects(
    clean([{ key: "denied", size_in_bytes: 8 * GiB }], {
      firstDeleteError: error,
    }),
    (caught) => caught === error,
  );
});
