import type * as ifc from 'brepjs-bim/ifc';
import type * as families from 'brepjs-bim/families';
import type * as bcf from 'brepjs-bim/bcf';
import type * as cobie from 'brepjs-bim/cobie';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveProjectPackageEntry } from '../preview/evaluate.js';
import type { ImportedModelLike } from './buildIfc.js';
import { errorMessage, type DiagnosticSeverity } from './records.js';

// Structural views of brepjs-bim: like brepjs-families, it is imported from the user's project at
// runtime, so brepjs-cad carries no dependency on it.

export type BimResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown };

export interface BimIssueLike {
  readonly code: string;
  readonly severity: DiagnosticSeverity;
  readonly message: string;
  readonly entity?: object | string | number | undefined;
}

export interface BimDocumentLike {
  getElement(id: object): { readonly guid: string } | null;
  [Symbol.dispose](): void;
}

export interface FamiliesBimLike {
  readonly model: BimDocumentLike;
  readonly idByKeyPath: ReadonlyMap<string, object>;
}

export interface IfcProjectSpec {
  readonly name: string;
  readonly projectId?: string;
  readonly description?: string;
}

export type BcfVectorLike = readonly [number, number, number];

export type BcfCameraLike =
  | {
      readonly kind: 'ORTHOGONAL';
      readonly viewPoint: BcfVectorLike;
      readonly direction: BcfVectorLike;
      readonly upVector: BcfVectorLike;
      readonly viewToWorldScale: number;
      readonly aspectRatio: number;
    }
  | {
      readonly kind: 'PERSPECTIVE';
      readonly viewPoint: BcfVectorLike;
      readonly direction: BcfVectorLike;
      readonly upVector: BcfVectorLike;
      readonly fieldOfView: number;
      readonly aspectRatio: number;
    };

export interface BcfComponentLike {
  readonly ifcGuid?: string | undefined;
  readonly originatingSystem?: string | undefined;
  readonly authoringToolId?: string | undefined;
}

export interface BcfViewpointLike {
  readonly guid: string;
  readonly viewpointFile?: string | undefined;
  readonly snapshotFile?: string | undefined;
  readonly components?:
    | {
        readonly selection?: readonly BcfComponentLike[] | undefined;
        readonly coloring?:
          | readonly { readonly color: string; readonly components: readonly BcfComponentLike[] }[]
          | undefined;
        readonly visibility?:
          | {
              readonly defaultVisibility: boolean;
              readonly exceptions?: readonly BcfComponentLike[] | undefined;
            }
          | undefined;
      }
    | undefined;
  readonly camera?: BcfCameraLike | undefined;
}

export interface BcfCommentLike {
  readonly guid: string;
  readonly date: string;
  readonly author: string;
  readonly comment: string;
  readonly viewpointRef?: string | undefined;
}

export interface BcfTopicLike {
  readonly guid: string;
  readonly title: string;
  readonly topicType?: string | undefined;
  readonly topicStatus?: string | undefined;
  readonly priority?: string | undefined;
  readonly labels?: readonly string[] | undefined;
  readonly creationDate?: string | undefined;
  readonly creationAuthor?: string | undefined;
  readonly modifiedDate?: string | undefined;
  readonly modifiedAuthor?: string | undefined;
  readonly description?: string | undefined;
  readonly assignedTo?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly comments: readonly BcfCommentLike[];
  readonly viewpoints: readonly BcfViewpointLike[];
  readonly relatedTopics?: readonly string[] | undefined;
}

export interface BcfContainerLike {
  readonly version: { readonly versionId: '3.0' };
  readonly project: { readonly projectId: string; readonly name: string };
  readonly topics: readonly BcfTopicLike[];
}

export interface CobieContactLike {
  readonly email?: string | undefined;
  readonly givenName?: string | undefined;
  readonly familyName?: string | undefined;
  readonly company?: string | undefined;
  readonly phone?: string | undefined;
}

export interface CobieModelLike {
  readonly contact: readonly unknown[];
  readonly facility: readonly unknown[];
  readonly floor: readonly unknown[];
  readonly space: readonly unknown[];
  readonly zone: readonly unknown[];
  readonly type: readonly unknown[];
  readonly component: readonly unknown[];
  readonly system: readonly unknown[];
  readonly attribute: readonly unknown[];
}

export interface BimNs {
  fromIfc(
    bytes: Uint8Array,
    options?: { readonly skipGeometry?: boolean }
  ): Promise<BimResult<ImportedModelLike>>;
  toIfc(
    model: BimDocumentLike,
    meta: { readonly applicationName: string; readonly applicationVersion: string }
  ): Promise<BimResult<Uint8Array>>;
  disposeImportedModel(model: ImportedModelLike): void;
  familiesToBim(
    root: unknown,
    options: {
      readonly project: IfcProjectSpec;
      readonly bodyEvaluator?: unknown;
    }
  ): BimResult<FamiliesBimLike>;
  /** Takes the BimDocument from familiesToBim. */
  checkReferentialIntegrity(model: unknown): { readonly issues: readonly BimIssueLike[] };
  checkSchema(bytes: Uint8Array): Promise<{ readonly issues: readonly BimIssueLike[] }>;
  checkRoundTrip(bytes: Uint8Array): Promise<{ readonly issues: readonly BimIssueLike[] }>;
  checkGherkinRules(bytes: Uint8Array): Promise<readonly BimIssueLike[]>;
  checkGeometryValidity(
    solids: unknown,
    entity?: string
  ): { readonly issues: readonly BimIssueLike[] };
  serializeBcfFiles(data: BcfContainerLike): Map<string, string>;
  /** Takes the BimDocument from familiesToBim. */
  deriveCobieModel(
    model: BimDocumentLike,
    meta?: { readonly contact?: CobieContactLike | undefined }
  ): CobieModelLike;
  serializeCobieToCsv(model: CobieModelLike): Map<string, string>;
  serializeCobieToJson(model: CobieModelLike): unknown;
  parseBcfFiles(files: Map<string, string>): BimResult<BcfContainerLike>;
  toIfcValidated(
    model: BimDocumentLike,
    meta: { readonly applicationName: string; readonly applicationVersion: string }
  ): Promise<
    BimResult<{
      readonly bytes: Uint8Array;
      readonly report: { readonly issues: readonly BimIssueLike[] };
    }>
  >;
}

export const MIN_BIM_VERSION = '0.32.0';

type BimImport =
  | { readonly ok: true; readonly bim: BimNs }
  | {
      readonly ok: false;
      readonly code: 'BIM_MISSING' | 'BIM_OUTDATED' | 'BIM_LOAD_FAILED';
      readonly message: string;
    };

const subpaths = ['./ifc', './families', './bcf', './cobie'] as const;

/**
 * brepjs-bim as installed for the project around `anchorPath` (or the server's cwd).
 * `missingMessage` explains what needs brepjs-bim when it is not installed.
 */
export async function importBim(anchorPath: string, missingMessage: string): Promise<BimImport> {
  let failure: BimImport | undefined;
  anchors: for (const from of [anchorPath, join(process.cwd(), 'package.json')]) {
    if (!resolveProjectPackageEntry('brepjs-bim', from)) continue;
    const modules: object[] = [];
    for (const subpath of subpaths) {
      const path = resolveProjectPackageEntry('brepjs-bim', from, subpath);
      // A failure of the project copy outranks the state of the cwd copy.
      if (!path) return failure ?? outdated();
      try {
        const module: unknown = await import(pathToFileURL(path).href);
        if (typeof module !== 'object' || module === null) return failure ?? outdated();
        modules.push(module);
      } catch (error) {
        // A missing peer (web-ifc, or a brepjs too old for this brepjs-bim) throws here.
        failure ??= {
          ok: false,
          code: 'BIM_LOAD_FAILED',
          message: `brepjs-bim is installed but failed to load: ${errorMessage(error)}`,
        };
        continue anchors;
      }
    }
    // These project-local URLs correspond to the same package's public ESM subpaths.
    const bim = Object.assign({}, ...modules) as typeof ifc &
      typeof families &
      typeof bcf &
      typeof cobie;
    return { ok: true, bim };
  }
  return failure ?? { ok: false, code: 'BIM_MISSING', message: missingMessage };
}

function outdated(): BimImport {
  return {
    ok: false,
    code: 'BIM_OUTDATED',
    message: `brepjs-cad needs brepjs-bim ${MIN_BIM_VERSION} or later (the focused adapter entrypoints); upgrade brepjs-bim in this project`,
  };
}
