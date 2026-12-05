// Checks whether a newer build has been published and reloads into it.
// Home-screen web apps on iPad can hang on to an old copy, so this gives
// players a one-tap way to get the latest version.

export const BUILD_ID: string = __BUILD_ID__;

/** The build id currently published, or null if offline / not found. */
export async function latestBuild(): Promise<string | null> {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { build?: string };
    return data.build ?? null;
  } catch {
    return null;
  }
}

/** Reloads the page with a cache-busting query so Safari fetches the new build. */
export function reloadInto(build: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('v', build);
  window.location.replace(url.toString());
}
