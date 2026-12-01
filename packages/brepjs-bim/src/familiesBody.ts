import { err, isSolid, ok, type Result, type Solid, type csg } from 'brepjs';
import type { ResolvedElement } from 'brepjs-families';
import { specError, type BimError } from './errors/bimError.js';
import { reportedGeometryCleanup } from './geometryCleanupDiagnostics.js';
import { ownSolidChildren } from './ownedSolidChildren.js';
import {
  cleanupOwnedResources,
  cleanupReport,
  type CleanupReport,
  type OwnedBodyResource,
} from './bodyCleanup.js';
import {
  bodySolids,
  copyBody,
  disposeBody,
  transformBody,
  validateBody,
  type Body,
} from './types/body.js';
import { frameInverse, type RigidFrame } from './placementFrame.js';

export interface FamilyBodyInput {
  readonly element: ResolvedElement;
  readonly category: string;
  readonly items?: readonly csg.IRNode[];
  readonly local?: boolean;
  readonly evaluator: csg.Evaluator;
  readonly productWorldFrame: RigidFrame;
}

/**
 * Borrow evaluator parents, then copy and inverse-localize in item order.
 * Every successful result is AUTHORITATIVE and caller-owned until COMMITTED.
 */
export function prepareFamilyBody(
  input: FamilyBodyInput
): Result<Extract<Body, { kind: 'AUTHORITATIVE' }>, BimError> {
  const extracted: OwnedBodyResource[] = [];
  const prepared = prepareItems(input, extracted);
  const cleanup = cleanupOwnedResources(extracted, { operation: 'prepareFamilyBody' });
  if (cleanup.kind === 'COMPLETE') return prepared;
  if (!prepared.ok)
    return err({
      ...prepared.error,
      metadata: {
        ...prepared.error.metadata,
        cleanup: cleanupReport([
          ...reportedGeometryCleanup(prepared.error, 'prepareFamilyBody'),
          ...cleanup.diagnostics,
        ]),
      },
    });
  const outputCleanup = disposeBody(prepared.value);
  return err(
    bodyError(
      input,
      'FAMILIES_PRODUCT_BODY_CLEANUP_FAILED',
      'extracted Body item cleanup failed before adoption',
      undefined,
      undefined,
      [cleanup, outputCleanup]
    )
  );
}

function prepareItems(
  input: FamilyBodyInput,
  extracted: OwnedBodyResource[]
): Result<Extract<Body, { kind: 'AUTHORITATIVE' }>, BimError> {
  const inverse = frameInverse(input.productWorldFrame);
  if (!inverse.ok)
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_LOCALIZE_FAILED',
        'invalid Product frame',
        inverse.error
      )
    );
  const evaluated = evaluateBody(input, extracted);
  if (!evaluated.ok) return evaluated;
  if (evaluated.value.length === 0)
    return err(bodyError(input, 'FAMILIES_PRODUCT_BODY_EMPTY', 'evaluated to no solid Body items'));
  const borrowed = validateBody({ kind: 'AUTHORITATIVE', solids: evaluated.value });
  if (!borrowed.ok)
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_INVALID',
        'evaluated Body contains an invalid item',
        borrowed.error,
        borrowed.error.itemIndex
      )
    );

  const copied = copyBody(borrowed.value);
  if (!copied.ok)
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_COPY_FAILED',
        'authored Body could not be copied',
        copied.error,
        copied.error.itemIndex
      )
    );
  if (input.local)
    return ok(Object.freeze({ kind: 'AUTHORITATIVE', solids: bodySolids(copied.value) }));
  const localized = transformBody(copied.value, inverse.value);
  // Shared operations own their outputs on failure. Only these successful copies
  // remain ours; failed releases are reported and never retried.
  const copyCleanup = disposeBody(copied.value);
  if (!localized.ok)
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_LOCALIZE_FAILED',
        'authored Body could not be moved into the Product-local frame',
        localized.error,
        localized.error.itemIndex,
        [copyCleanup]
      )
    );
  if (copyCleanup.kind === 'FAILED') {
    const outputCleanup = disposeBody(localized.value);
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_CLEANUP_FAILED',
        'temporary Body cleanup failed before adoption',
        undefined,
        undefined,
        [copyCleanup, outputCleanup]
      )
    );
  }
  return ok(Object.freeze({ kind: 'AUTHORITATIVE', solids: bodySolids(localized.value) }));
}

function evaluateBody(
  input: FamilyBodyInput,
  extracted: OwnedBodyResource[]
): Result<readonly Solid[], BimError> {
  try {
    const solids: Solid[] = [];
    for (const item of input.items ?? [input.element.geometry]) {
      const evaluated = input.evaluator.evaluate(item);
      if (!evaluated.ok)
        return err(
          bodyError(
            input,
            'FAMILIES_PRODUCT_BODY_EVALUATION_FAILED',
            `authored Body evaluation failed: ${evaluated.error.message}`,
            evaluated.error
          )
        );
      if (isSolid(evaluated.value)) {
        solids.push(evaluated.value);
        continue;
      }
      // The evaluator retains its parent. Every extracted child has a separate owner.
      const children = ownSolidChildren(evaluated.value.wrapped, (resource, itemIndex) => {
        extracted.push({ resource, itemIndex });
      });
      if (!children.length)
        return err(
          bodyError(
            input,
            'FAMILIES_PRODUCT_BODY_EMPTY',
            'evaluated to no solid Body items',
            undefined,
            solids.length
          )
        );
      solids.push(...children);
    }
    return ok(solids);
  } catch (cause) {
    return err(
      bodyError(
        input,
        'FAMILIES_PRODUCT_BODY_EVALUATION_FAILED',
        'authored Body evaluation threw',
        cause
      )
    );
  }
}

function bodyError(
  input: FamilyBodyInput,
  code: string,
  detail: string,
  cause?: unknown,
  itemIndex?: number,
  reports: readonly CleanupReport[] = []
): BimError {
  const error = specError(
    code,
    `familiesToBim: '${input.element.keyPath}' (${input.category}) ${detail}`,
    cause
  );
  return {
    ...error,
    metadata: {
      keyPath: input.element.keyPath,
      category: input.category,
      ...(itemIndex === undefined ? {} : { itemIndex }),
      cleanup: cleanupReport([
        ...reportedGeometryCleanup(error, 'prepareFamilyBody'),
        ...reports.flatMap((report) => (report.kind === 'FAILED' ? report.diagnostics : [])),
      ]),
    },
  };
}
