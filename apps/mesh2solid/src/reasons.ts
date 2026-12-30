import type { BrepError } from 'brepjs';
import type { FallbackCategory } from 'brepjs-mesh2solid';
import type { Props } from './analytics.js';
import type { Conversion } from './protocol.js';

/** Why a part has flat triangles, or why there is no part at all. */
export type Reason =
  | FallbackCategory
  /** The browser or the engine could not read a mesh from the file. */
  | 'unreadable-file'
  /** The engine, the kernel or the worker did not load. */
  | 'load-failed'
  /** The kernel could not build even the flat triangles. */
  | 'build-failed'
  | 'other';

/**
 * Every value an event can carry as a reason. An event takes its reason from
 * here only, so it can't hold a file name, a number or a kernel message.
 */
const REASONS: Readonly<Record<Reason, true>> = {
  'open-body': true,
  'no-surface-fit': true,
  'freeform-part': true,
  'arrangement-failed': true,
  'body-not-covered': true,
  'no-smooth-charts': true,
  'chart-not-trimmed': true,
  'faces-do-not-close': true,
  'cavity-not-cut': true,
  'invalid-solid': true,
  'too-far-from-mesh': true,
  crash: true,
  'unreadable-file': true,
  'load-failed': true,
  'build-failed': true,
  other: true,
};

function known(value: string | undefined): Reason {
  return value !== undefined && Object.hasOwn(REASONS, value) ? (value as Reason) : 'other';
}

const REASON_OF_CODE: Readonly<Record<string, Reason>> = {
  MESH_READ_FAILED: 'unreadable-file',
  MESH_CONVERT_FAILED: 'unreadable-file',
  MESH_ENGINE_LOAD_FAILED: 'load-failed',
  MESH_BUILD_EMPTY: 'build-failed',
  MESH_BUILD_UNEXPECTED: 'build-failed',
  STL_IMPORT_FAILED: 'build-failed',
};

/** The reason for an error that `meshToSolid` or `inspectMesh` returned. */
export function reasonOf({ code, cause }: Pick<BrepError, 'code' | 'cause'>): Reason {
  // A trap in the engine comes back under the code of a file it refuses.
  if (cause instanceof WebAssembly.RuntimeError) return 'crash';
  return known(REASON_OF_CODE[code]);
}

/** An error with the message for the page and the reason for the event. */
export class ConversionError extends Error {
  readonly reason: Reason;

  constructor(error: unknown, reason: Reason) {
    super(error instanceof Error ? error.message : String(error));
    this.reason = reason;
  }
}

/** For `catch`: throws the same error with a reason. */
export const failAs = (reason: Reason) => (error: unknown) => {
  throw new ConversionError(error, reason);
};

export function convertedEvent(
  { report, solid }: Pick<Conversion, 'report' | 'solid'>,
  sample: boolean
): Props {
  const why = report.tier1?.fallbackCategory;
  return {
    tier: report.tierReached,
    mesh: report.estimate.kind,
    solid,
    triangles: report.input.rawTriangles,
    seconds: Math.round((report.timings.engineMs + report.timings.buildMs) / 1000),
    sample,
    ...(report.tierReached === 0
      ? { reason: known(why?.analytic), reason_freeform: known(why?.freeform) }
      : {}),
  };
}

export function failedEvent(error: unknown, sample: boolean): Props {
  return { sample, reason: known(error instanceof ConversionError ? error.reason : undefined) };
}
