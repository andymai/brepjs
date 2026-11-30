import { isValid, measureVolume, type ValidSolid } from 'brepjs';
import {
  appendIssues,
  emptyReport,
  issue,
  type ValidationIssue,
  type ValidationReport,
} from './severity.js';

/**
 * Minimum solid volume (mm³) treated as physically meaningful. Real building
 * elements are many orders of magnitude larger; degenerate solids produced by
 * near-zero transforms or collapsed sweeps fall well below this and are
 * reported as zero-volume errors.
 */
const MIN_VOLUME_MM3 = 1e-6;

/**
 * GEOMETRY-VALIDITY gate.
 *
 * Validates one or more brepjs ValidSolids for IFC export readiness:
 *  - Valid topology on the retained solid itself, before geometry is delivered.
 *  - Non-zero volume (measureVolume > MIN_VOLUME_MM3). Zero/negative volume
 *    is an error — such a solid carries no usable geometry.
 *
 * The brand `ValidSolid` only asserts validity at construction time; transforms
 * (scaling, boolean ops, sweeps) can still yield degenerate or invalid results,
 * so the runtime checks here are not redundant with the type.
 *
 * `entity` is the human-readable identifier surfaced on each ValidationIssue.
 * When validating a list it is appended with the element index.
 */
export function checkGeometryValidity(
  solids: ValidSolid | readonly ValidSolid[],
  entity?: string
): ValidationReport {
  const list = Array.isArray(solids) ? (solids as readonly ValidSolid[]) : [solids as ValidSolid];

  let report = emptyReport();
  for (const [index, solid] of list.entries()) {
    const label = labelFor(entity, index, list.length);
    report = appendIssues(report, checkOne(solid, label));
  }
  return report;
}

function labelFor(entity: string | undefined, index: number, count: number): string | undefined {
  if (entity === undefined) return undefined;
  return count > 1 ? `${entity} [${index}]` : entity;
}

function checkOne(solid: ValidSolid, entity: string | undefined): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isValid(solid)) {
    return [
      issue('error', 'INVALID_GEOMETRY', 'The retained solid fails topology validation', entity),
    ];
  }

  const volume = measureVolume(solid);
  if (!volume.ok) {
    issues.push(
      issue(
        'error',
        'VOLUME_FAILED',
        `Volume could not be measured: ${volume.error.message}`,
        entity
      )
    );
    return issues;
  }

  if (!Number.isFinite(volume.value))
    return [issue('error', 'VOLUME_FAILED', 'The kernel returned a nonfinite volume', entity)];
  if (volume.value <= MIN_VOLUME_MM3) {
    issues.push(
      issue(
        'error',
        'ZERO_VOLUME',
        `Solid has zero or negligible volume (${volume.value} mm³); it carries no usable geometry`,
        entity,
        { volumeMm3: volume.value }
      )
    );
  }

  return issues;
}
