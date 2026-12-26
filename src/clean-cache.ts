import type { context } from "@actions/github";
import type { GitHub } from "@actions/github/lib/utils";

const targetBytes = 7 * 1024 ** 3;
const maxCandidates = 40;

async function listCaches(
  github: InstanceType<typeof GitHub>,
  repo: typeof context.repo,
) {
  const params = {
    ...repo,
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
  { repo }: typeof context,
) {
  let list = await listCaches(github, repo);
  const deletedKeys = new Set<string>();

  // A skipped entry or a stale list also consumes one attempt.
  for (let i = 0; i < maxCandidates && list.totalBytes > targetBytes; i++) {
    const cache = list.caches.shift();
    if (!cache) {
      return;
    }
    const { key, size_in_bytes } = cache;
    if (
      key === undefined ||
      size_in_bytes === undefined ||
      deletedKeys.has(key)
    ) {
      continue;
    }

    const params = { ...repo, key };
    console.log("call actions.deleteActionsCacheByKey", params);
    try {
      await github.rest.actions.deleteActionsCacheByKey(params);
    } catch (error) {
      // github-script bundles its own RequestError, so the constructors differ.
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
