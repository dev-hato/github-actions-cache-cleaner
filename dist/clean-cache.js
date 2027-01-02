"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/clean-cache.ts
var clean_cache_exports = {};
__export(clean_cache_exports, {
  script: () => script
});
module.exports = __toCommonJS(clean_cache_exports);
var targetBytes = 7 * 1024 ** 3;
var maxCandidates = 40;
async function listCaches(github, repo) {
  const params = {
    ...repo,
    sort: "last_accessed_at",
    direction: "asc"
  };
  console.log("call actions.getActionsCacheList", params);
  const caches = await github.paginate(
    github.rest.actions.getActionsCacheList,
    params
  );
  const bytesByKey = /* @__PURE__ */ new Map();
  let totalBytes = 0;
  for (const { key, size_in_bytes } of caches) {
    const bytes = size_in_bytes ?? 0;
    totalBytes += bytes;
    if (key !== void 0) {
      bytesByKey.set(key, (bytesByKey.get(key) ?? 0) + bytes);
    }
  }
  return { caches, totalBytes, bytesByKey };
}
async function script(github, { repo }) {
  let list = await listCaches(github, repo);
  const deletedKeys = /* @__PURE__ */ new Set();
  for (let i = 0; i < maxCandidates && list.totalBytes > targetBytes; i++) {
    const cache = list.caches.shift();
    if (!cache) {
      return;
    }
    const { key, size_in_bytes } = cache;
    if (key === void 0 || size_in_bytes === void 0 || deletedKeys.has(key)) {
      continue;
    }
    const params = { ...repo, key };
    console.log("call actions.deleteActionsCacheByKey", params);
    try {
      await github.rest.actions.deleteActionsCacheByKey(params);
    } catch (error) {
      if (error instanceof Error && "status" in error && error.status === 404) {
        list = await listCaches(github, repo);
        continue;
      }
      throw error;
    }
    deletedKeys.add(key);
    list.totalBytes -= list.bytesByKey.get(key) ?? size_in_bytes;
  }
}
