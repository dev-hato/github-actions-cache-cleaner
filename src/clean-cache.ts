import type { context } from "@actions/github";
import type { GitHub } from "@actions/github/lib/utils";

const targetBytes = 7 * 1024 ** 3;
const maxCandidates = 40;

async function listCaches(
  github: InstanceType<typeof GitHub>,
  ctx: typeof context,
) {
  const params = {
    owner: ctx.repo.owner,
    repo: ctx.repo.repo,
    sort: "last_accessed_at",
    direction: "asc",
  } as const;

  console.log("call actions.getActionsCacheList", params);
  const caches = await github.paginate(
    github.rest.actions.getActionsCacheList,
    params,
  );
  // Deleting by key without a ref removes every cache sharing that key.
  const bytesByKey = new Map<string, number>();
  let totalBytes = 0;
  for (const { key, size_in_bytes } of caches) {
    const bytes = size_in_bytes ?? 0;
    totalBytes += bytes;
    if (key !== undefined) {
      bytesByKey.set(key, (bytesByKey.get(key) ?? 0) + bytes);
    }
  }
  return { caches, totalBytes, bytesByKey };
}

export async function script(
  github: InstanceType<typeof GitHub>,
  ctx: typeof context,
) {
  let { caches, totalBytes, bytesByKey } = await listCaches(github, ctx);
  const deletedKeys = new Set<string>();

  // A skipped entry or a stale list also consumes one attempt.
  for (let i = 0; i < maxCandidates && totalBytes > targetBytes; i++) {
    const cache = caches.shift();
    if (
      cache?.key === undefined ||
      cache.size_in_bytes === undefined ||
      deletedKeys.has(cache.key)
    ) {
      continue;
    }

    const params = {
      owner: ctx.repo.owner,
      repo: ctx.repo.repo,
      key: cache.key,
    };
    console.log("call actions.deleteActionsCacheByKey", params);
    try {
      await github.rest.actions.deleteActionsCacheByKey(params);
    } catch (error) {
      // github-script bundles its own RequestError, so the constructors differ.
      if (error instanceof Error && "status" in error && error.status === 404) {
        ({ caches, totalBytes, bytesByKey } = await listCaches(github, ctx));
        continue;
      }
      throw error;
    }

    deletedKeys.add(cache.key);
    totalBytes -= bytesByKey.get(cache.key) ?? cache.size_in_bytes;
  }
}
