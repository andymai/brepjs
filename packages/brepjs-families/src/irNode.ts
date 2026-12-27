import { csg } from 'brepjs';

/**
 * The walk visits every operand. It throws at a node of a `kind` that the installed brepjs does not
 * define, and at a node without the operand that it reads.
 */
export function isIRNode(v: unknown): v is csg.IRNode {
  if (typeof v !== 'object' || v === null || !('structuralHash' in v) || !('kind' in v)) {
    return false;
  }
  try {
    return csg.nodeCount(v as csg.IRNode) > 0;
  } catch {
    return false;
  }
}
