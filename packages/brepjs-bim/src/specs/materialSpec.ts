import { z } from 'zod';
import type { ClassificationReferenceNode } from '../types/classificationTypes.js';

/**
 * Shared Zod schemas for the optional material-layer and classification fields
 * that element specs (wall/slab/beam/column) accept. Centralised here so every
 * spec validates these fields identically.
 */

export const MaterialLayerSchema = z.object({
  name: z.string().min(1),
  thicknessMm: z.number().positive(),
  isVentilated: z.boolean().optional(),
  priority: z.number().int().optional(),
  densityKgM3: z.number().positive().optional(),
});

const referenceFields = {
  code: z.string().min(1),
  description: z.string().optional(),
  referenceDescription: z.string().optional(),
  referenceLocation: z.string().optional(),
};
const parent: z.ZodType<ClassificationReferenceNode> = z.lazy(() =>
  z.object({ ...referenceFields, parent: parent.optional() })
);

export const ClassificationRefSchema = z.object({
  ...referenceFields,
  system: z.string().min(1),
  source: z.string().optional(),
  edition: z.string().optional(),
  editionDate: z.iso.date().optional(),
  location: z.string().optional(),
  systemDescription: z.string().optional(),
  parent: parent.optional(),
});
