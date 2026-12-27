/** Pages load when they are opened. Tests of the whole app load them first, so that they do not wait for the disk. */
export async function loadAllPages() {
  await Promise.all(Object.values(import.meta.glob(['../pages/*.tsx', '../layouts/AppLayout.tsx'])).map((load) => load()));
}
