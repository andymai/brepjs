import { z } from 'zod';
import { StatusSchema } from './statusSpec.js';
import type { BimError } from '../errors/bimError.js';
import { specError } from '../errors/bimError.js';
import type { Result } from 'brepjs';
import { ok, err } from 'brepjs';
import type { Profile } from './profile.js';
import { ProfileSchema, parseProfile } from './profile.js';
import type { MaterialLayer } from '../types/materialTypes.js';
import type { ClassificationRef } from '../types/classificationTypes.js';
import { MaterialLayerSchema, ClassificationRefSchema } from './materialSpec.js';

export type BeamPredefinedType =
  | 'BEAM'
  | 'JOIST'
  | 'LINTEL'
  | 'HOLLOWCORE'
  | 'PURLIN'
  | 'RAFTER'
  | 'SPANDREL'
  | 'T_BEAM'
  | 'NOTDEFINED';

// A linear beam: profile extruded along axisX by length.
// All dimensions in mm. axisX defines the extrusion direction (along the beam),
// axisZ defines the profile's "up" direction in world space (typically vertical
// for horizontal beams).
export interface BeamSpec {
  readonly length: number;
  readonly profile: Profile;
  readonly origin: [number, number, number];
  readonly axisX: [number, number, number];
  readonly axisZ: [number, number, number];
  readonly predefinedType?: BeamPredefinedType | undefined;
  readonly materialName: string;

  readonly isExternal?: boolean | undefined;
  readonly loadBearing?: boolean | undefined;
  readonly fireRating?: string | undefined;
  readonly acousticRating?: string | undefined;
  readonly thermalTransmittance?: number | undefined;
  readonly status?: string | undefined;

  /**
   * When present, the beam is associated via a layered IfcMaterialLayerSet built
   * from these layers instead of the bare `materialName` IfcMaterial.
   */
  readonly materialLayers?: readonly MaterialLayer[] | undefined;
  readonly layerSetName?: string | undefined;

  /** When present, associates the beam with an external classification code. */
  readonly classification?: ClassificationRef | undefined;

  readonly manufacturerName?: string | undefined;
  readonly manufacturerModel?: string | undefined;
  readonly manufacturerProductionYear?: number | undefined;

  readonly customProperties?:
    Readonly<Record<string, Readonly<Record<string, string | number | boolean>>>> | undefined;
}

const unitVec = z
  .tuple([z.number(), z.number(), z.number()])
  .refine((v) => Math.abs(v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - 1) < 1e-6, {
    error: 'must be a unit vector',
  });

const BeamSpecSchema = z
  .object({
    length: z.number().positive(),
    profile: ProfileSchema,
    origin: z.tuple([z.number(), z.number(), z.number()]),
    axisX: unitVec,
    axisZ: unitVec,
    predefinedType: z
      .enum([
        'BEAM',
        'JOIST',
        'LINTEL',
        'HOLLOWCORE',
        'PURLIN',
        'RAFTER',
        'SPANDREL',
        'T_BEAM',
        'NOTDEFINED',
      ])
      .optional(),
    materialName: z.string().min(1),

    isExternal: z.boolean().optional(),
    loadBearing: z.boolean().optional(),
    fireRating: z.string().optional(),
    acousticRating: z.string().optional(),
    thermalTransmittance: z.number().positive().optional(),
    status: StatusSchema.optional(),

    materialLayers: z.array(MaterialLayerSchema).optional(),
    layerSetName: z.string().optional(),
    classification: ClassificationRefSchema.optional(),

    manufacturerName: z.string().optional(),
    manufacturerModel: z.string().optional(),
    manufacturerProductionYear: z.number().int().positive().optional(),

    customProperties: z
      .record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])))
      .optional(),
  })
  .superRefine((data, ctx) => {
    const dot =
      data.axisX[0] * data.axisZ[0] + data.axisX[1] * data.axisZ[1] + data.axisX[2] * data.axisZ[2];
    if (Math.abs(dot) > 1e-6) {
      ctx.addIssue({
        code: 'custom',
        message: 'axisX and axisZ must be orthogonal',
        path: ['axisZ'],
      });
    }
  });

export function parseBeamSpec(input: unknown): Result<BeamSpec, BimError> {
  const result = BeamSpecSchema.safeParse(input);
  if (!result.success) {
    return err(specError('INVALID_BEAM_SPEC', result.error.message, result.error));
  }
  // Re-validate the profile to enforce I-beam dimension constraints
  const profileCheck = parseProfile(result.data.profile);
  if (!profileCheck.ok) return err(profileCheck.error);
  return ok(result.data as BeamSpec);
}
