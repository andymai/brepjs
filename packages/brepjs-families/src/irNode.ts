import { csg } from 'brepjs';

/** `csg.outputKindOf` returns undefined at runtime for a `kind` that the installed brepjs does not define. */
export function isIRNode(v: unknown): v is csg.IRNode {
  return (
    typeof v === 'object' &&
    v !== null &&
    'structuralHash' in v &&
    'kind' in v &&
    typeof csg.outputKindOf(v as csg.IRNode) === 'string'
  );
}
