// `npm pack --json` reports the packed tarball in two shapes: npm 11 and earlier emit an array
// of entries, npm 12 emits an object keyed by package name. The repo's packageManager pin is
// not enforced (corepack is off in CI's setup action), so contributors run both.
export function packedFilename(packJson: string): string {
  const parsed = JSON.parse(packJson) as Record<string, { filename?: unknown }>;
  const filename = Object.values(parsed)[0]?.filename;
  if (typeof filename !== 'string') {
    throw new Error(`npm pack --json reported no tarball filename: ${packJson.slice(0, 200)}`);
  }
  return filename;
}
