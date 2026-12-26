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

// node_modules/@octokit/request-error/dist-src/index.js
var RequestError = class extends Error {
  name;
  /**
   * http status code
   */
  status;
  /**
   * Request options that lead to the error.
   */
  request;
  /**
   * Response object if a response was received
   */
  response;
  constructor(message, statusCode, options) {
    super(message, { cause: options.cause });
    this.name = "HttpError";
    this.status = Number.parseInt(statusCode);
    if (Number.isNaN(this.status)) {
      this.status = 0;
    }
    if ("response" in options) {
      this.response = options.response;
    }
    const requestCopy = Object.assign({}, options.request);
    if (options.request.headers.authorization) {
      requestCopy.headers = Object.assign({}, options.request.headers, {
        authorization: options.request.headers.authorization.replace(
          /(?<! ) .*$/,
          " [REDACTED]"
        )
      });
    }
    requestCopy.url = requestCopy.url.replace(/\bclient_secret=\w+/g, "client_secret=[REDACTED]").replace(/\baccess_token=\w+/g, "access_token=[REDACTED]");
    this.request = requestCopy;
  }
};

// src/clean-cache.ts
var targetBytes = 7 * 1024 ** 3;
var maxCandidates = 40;
async function listCaches(github, ctx) {
  const params = {
    owner: ctx.repo.owner,
    repo: ctx.repo.repo,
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
async function script(github, ctx) {
  let { caches, totalBytes, bytesByKey } = await listCaches(github, ctx);
  const deletedKeys = /* @__PURE__ */ new Set();
  for (let i = 0; i < maxCandidates && totalBytes > targetBytes; i++) {
    const cache = caches.shift();
    if (cache?.key === void 0 || cache.size_in_bytes === void 0 || deletedKeys.has(cache.key)) {
      continue;
    }
    const params = {
      owner: ctx.repo.owner,
      repo: ctx.repo.repo,
      key: cache.key
    };
    console.log("call actions.deleteActionsCacheByKey", params);
    try {
      await github.rest.actions.deleteActionsCacheByKey(params);
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) {
        ({ caches, totalBytes, bytesByKey } = await listCaches(github, ctx));
        continue;
      }
      throw error;
    }
    deletedKeys.add(cache.key);
    totalBytes -= bytesByKey.get(cache.key) ?? cache.size_in_bytes;
  }
}
/*! Bundled license information:

@octokit/request-error/dist-src/index.js:
  (* v8 ignore else -- @preserve -- Bug with vitest coverage where it sees an else branch that doesn't exist *)
*/
