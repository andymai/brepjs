import { z } from 'zod';
import { enumerationLabel, STATUS_ENUM_VALUES } from '../psets/psetTemplates.js';

/** Pset_*Common `Status`, stored as its enumeration label. */
export const StatusSchema = z
  .string()
  .refine((value) => enumerationLabel(STATUS_ENUM_VALUES, value) !== undefined, {
    error: `must be one of ${STATUS_ENUM_VALUES.join(', ')}`,
  })
  .transform((value) => enumerationLabel(STATUS_ENUM_VALUES, value) ?? value);
