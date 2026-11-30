import * as WebIFC from 'web-ifc';
import { isValidIfcGuid } from '../identity/ifcGuid.js';
import { SpfReader } from '../import/spfReader.js';
import {
  appendIssue,
  appendIssues,
  emptyReport,
  issue,
  type ValidationIssue,
  type ValidationReport,
} from './severity.js';

/**
 * EXPRESS/STEP self-validation gate.
 *
 * Re-opens produced IFC bytes with a fresh web-ifc model and checks that:
 *  - the model parses and is non-empty;
 *  - the required roots exist (one IfcProject and a spatial structure element);
 *  - every IfcRoot.GlobalId is a valid 22-character IFC GUID;
 *  - GlobalIds are unique across the model (a collision is an error).
 *
 * The web-ifc model lifecycle is fully owned here: it is always closed before
 * returning, even when a check throws.
 */
export async function checkSchema(bytes: Uint8Array): Promise<ValidationReport> {
  if (bytes.byteLength === 0) {
    return appendIssue(
      emptyReport(),
      issue('error', 'EMPTY_MODEL', 'IFC byte buffer is empty; nothing to validate')
    );
  }

  const opened = await SpfReader.create(bytes);
  if (!opened.ok)
    return appendIssue(emptyReport(), issue('error', 'PARSE_FAILED', opened.error.message));
  using reader = opened.value;
  try {
    const lines = reader.getAllLines();
    if (lines.length === 0) {
      return appendIssue(
        emptyReport(),
        issue('error', 'EMPTY_MODEL', 'Parsed model contains no entities')
      );
    }

    let report = emptyReport();

    const projects = reader.getLinesOfType(WebIFC.IFCPROJECT);
    if (projects.length === 0) {
      report = appendIssue(
        report,
        issue('error', 'MISSING_PROJECT', 'Model has no IfcProject root')
      );
    }

    if (!hasSpatialStructure(reader)) {
      report = appendIssue(
        report,
        issue('warning', 'MISSING_SPATIAL_STRUCTURE', 'Project declares no spatial structure')
      );
    }

    report = appendIssues(report, checkGlobalIds(reader, lines));

    return report;
  } catch (cause) {
    return appendIssue(emptyReport(), issue('error', 'PARSE_FAILED', describeError(cause)));
  }
}

function hasSpatialStructure(reader: SpfReader): boolean {
  const spatialTypes = [
    WebIFC.IFCSITE,
    WebIFC.IFCBUILDING,
    WebIFC.IFCBUILDINGSTOREY,
    WebIFC.IFCBRIDGE,
    WebIFC.IFCBRIDGEPART,
  ];
  return spatialTypes.some((t) => reader.getLinesOfType(t).length > 0);
}

function checkGlobalIds(reader: SpfReader, lines: readonly number[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Map<string, number>();
  for (const expressId of lines) {
    const line = reader.getLine<{ GlobalId?: { value?: unknown } }>(expressId);
    if (!line) {
      issues.push(
        issue('error', 'MISSING_LINE', 'web-ifc could not read a stored IFC line', expressId)
      );
      continue;
    }
    const guid = line.GlobalId?.value;
    // Only IfcRoot subtypes carry a GlobalId; skip everything else.
    if (typeof guid !== 'string') continue;

    if (!isValidIfcGuid(guid)) {
      issues.push(
        issue(
          'error',
          'INVALID_GUID',
          `GlobalId '${guid}' is not a valid 22-character IFC GUID`,
          expressId,
          { guid }
        )
      );
      continue;
    }

    const firstSeenAt = seen.get(guid);
    if (firstSeenAt !== undefined) {
      issues.push(
        issue(
          'error',
          'DUPLICATE_GUID',
          `GlobalId '${guid}' is used by more than one IfcRoot entity`,
          expressId,
          { guid, firstSeenAt }
        )
      );
      continue;
    }
    seen.set(guid, expressId);
  }

  return issues;
}

function describeError(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
