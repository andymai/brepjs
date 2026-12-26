import { csg } from 'brepjs';

/**
 * `csg.outputKindOf` returns undefined at runtime for a `kind` that the installed brepjs does not
 * define, and throws for a node without the operand that it reads.
 */
export function isIRNode(v: unknown): v is csg.IRNode {
  if (typeof v !== 'object' || v === null || !('structuralHash' in v) || !('kind' in v)) {
    return false;
  }
  try {
    return typeof csg.outputKindOf(v as csg.IRNode) === 'string';
  } catch {
    return false;
  }
}
