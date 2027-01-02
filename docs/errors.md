# Error Reference

Every fallible operation returns `Result<T, BrepError>`. This page lists the common error codes, what they mean, and how to fix them. `BrepErrorCode` in `src/core/errors.ts` has more codes.

## Error Structure

```typescript
interface BrepError {
  readonly kind: BrepErrorKind;
  readonly code: string;
  readonly message: string;
  readonly suggestion?: string; // actionable recovery advice
  readonly cause?: unknown;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

type BrepErrorKind =
  | 'KERNEL_OPERATION'
  | 'VALIDATION'
  | 'TYPE_CAST'
  | 'SKETCHER_STATE'
  | 'MODULE_INIT'
  | 'COMPUTATION'
  | 'IO'
  | 'QUERY'
  | 'UNSUPPORTED';
```

## Handling Errors

```typescript
import { isOk, isErr, unwrap, match } from 'brepjs';

const result = someOperation();

// Check success
if (isOk(result)) {
  const value = result.value;
}

// Check failure (suggestion field provides actionable recovery advice)
if (isErr(result)) {
  console.error(result.error.code, result.error.message);
  if (result.error.suggestion) console.log('Tip:', result.error.suggestion);
}

// Pattern match
const output = match(result, {
  ok: (value) => processValue(value),
  err: (error) => handleError(error),
});

// Unwrap (throws on error)
const value = unwrap(result);
```

## Error Codes by Kind

### KERNEL_OPERATION

Errors from kernel geometry operations.

| Code                      | Description                        | Recovery                                                                                                                                             |
| ------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BSPLINE_FAILED`          | B-spline curve construction failed | Check control points are valid                                                                                                                       |
| `ELLIPSE_FAILED`          | Ellipse construction failed        | Use an axis that is not 0, and an `xDir` that is not parallel to it                                                                                  |
| `FACE_BUILD_FAILED`       | Face construction from wire failed | Ensure wire is closed and planar                                                                                                                     |
| `SWEEP_FAILED`            | Sweep operation failed             | See `error.suggestion`; simplify profile or path                                                                                                     |
| `LOFT_FAILED`             | Loft operation failed              | See `error.suggestion`; ensure compatible profiles                                                                                                   |
| `FUSE_FAILED`             | Boolean fuse operation failed      | See `error.suggestion`; `autoHeal()` an operand if `isValid()` returns `false` for it; set `fuzzyValue` (OCCT kernels only) if faces nearly coincide |
| `CUT_FAILED`              | Boolean cut operation failed       | See `error.suggestion`; `autoHeal()` an operand if `isValid()` returns `false` for it; set `fuzzyValue` (OCCT kernels only) if faces nearly coincide |
| `INTERSECT_FAILED`        | Boolean intersect operation failed | See `error.suggestion`; `autoHeal()` an operand if `isValid()` returns `false` for it; set `fuzzyValue` (OCCT kernels only) if faces nearly coincide |
| `FILLET_FAILED`           | Fillet operation failed            | Reduce radius or check edges                                                                                                                         |
| `FILLET_NOT_3D`           | Fillet result is not a 3D shape    | Check input shape type                                                                                                                               |
| `CHAMFER_FAILED`          | Chamfer operation failed           | Reduce distance or check edges                                                                                                                       |
| `CHAMFER_NOT_3D`          | Chamfer result is not a 3D shape   | Check input shape type                                                                                                                               |
| `SHELL_FAILED`            | Shell operation failed             | Check thickness vs geometry                                                                                                                          |
| `SHELL_RESULT_NOT_3D`     | Shell result is not a 3D shape     | Check input shape type                                                                                                                               |
| `SHELL_NO_EFFECT`         | Wall too thick, input handed back  | Use a thinner wall                                                                                                                                   |
| `SHELL_INVALID_RESULT`    | Shell gave no usable hollow body   | Use a thinner wall; check `metadata.reason`                                                                                                          |
| `OFFSET_INVALID_RESULT`   | Offset consumed or broke the body  | Use a smaller offset; check `metadata.reason`                                                                                                        |
| `REMOVE_FACES_FAILED`     | removeFaces gave no valid solid    | Check the picked faces belong to the shape                                                                                                           |
| `REMOVE_FACES_INCOMPLETE` | A picked face could not be removed | See `metadata.keptFaceIndexes`; remove the whole feature                                                                                             |
| `MOVE_FACES_FAILED`       | moveFaces gave no valid solid      | Use a smaller distance; give tangent faces one distance                                                                                              |
| `MOVE_FACES_NOT_3D`       | moveFaces result is not a 3D shape | Check input shape type                                                                                                                               |
| `STRETCH_FAILED`          | stretch gave no valid solid        | Put the plane in a prism section; use a smaller distance                                                                                             |
| `STRETCH_NOT_3D`          | stretch result is not a 3D shape   | Check input shape type                                                                                                                               |
| `HEAL_SOLID_FAILED`       | Solid healing failed               | Shape may be too damaged                                                                                                                             |
| `HEAL_FACE_FAILED`        | Face healing failed                | Shape may be too damaged                                                                                                                             |
| `HEAL_WIRE_FAILED`        | Wire healing failed                | Shape may be too damaged                                                                                                                             |
| `HEAL_RESULT_NOT_SOLID`   | Healed result is not a solid       | Check input is a solid                                                                                                                               |
| `HEAL_RESULT_NOT_FACE`    | Healed result is not a face        | Check input is a face                                                                                                                                |
| `HEAL_RESULT_NOT_WIRE`    | Healed result is not a wire        | Check input is a wire                                                                                                                                |
| `HEAL_SOLID_INCOMPLETE`   | Healed result still invalid        | Shape may be too damaged to fix                                                                                                                      |
| `HEAL_NO_EFFECT`          | Healing had no effect on shape     | Shape was invalid, healer failed                                                                                                                     |

### VALIDATION

Input validation errors.

| Code                          | Description                            | Recovery                                |
| ----------------------------- | -------------------------------------- | --------------------------------------- |
| `CHAMFER_NO_EDGES`            | Chamfer called with no edges           | Provide at least one edge               |
| `ELLIPSE_RADII`               | Invalid ellipse radii                  | Ensure major >= minor > 0               |
| `FILLET_NO_EDGES`             | Fillet called with no edges            | Provide at least one edge               |
| `FUSE_ALL_EMPTY`              | fuseAll called with empty array        | Provide at least one shape              |
| `POLYGON_MIN_POINTS`          | Polygon requires 3+ points             | Provide at least 3 points               |
| `UNKNOWN_PLANE`               | Unknown named plane                    | Use valid plane name (XY, YZ, ZX, etc.) |
| `UNSUPPORTED_PROFILE`         | Extrusion profile not supported        | Use supported profile type              |
| `INVALID_FILLET_RADIUS`       | Number or pair <= 0 or not finite      | Finite radius > 0 (or one 0 in a pair)  |
| `INVALID_CHAMFER_DISTANCE`    | Number or pair <= 0 or not finite      | Finite distance > 0 (in a pair, both)   |
| `INVALID_THICKNESS`           | Shell wall is not positive and finite  | Use a positive, finite thickness        |
| `THICKEN_INVALID_THICKNESS`   | The thicken thickness is not finite    | Give a finite thickness                 |
| `INVALID_EDGE_SELECTION`      | Fillet/chamfer 2nd arg is not edges    | Call `fillet(shape, edges, radius)`     |
| `NO_FACES`                    | No faces specified for shell           | Provide at least one face               |
| `FACE_NOT_IN_SHAPE`           | A picked face belongs to another shape | Pick faces from the shape being edited  |
| `ZERO_OFFSET`                 | Offset distance cannot be zero         | Use a non-zero offset value             |
| `OFFSET_INVALID_DISTANCE`     | The offset distance is not finite      | Give a finite distance                  |
| `MOVE_FACES_INVALID_DISTANCE` | A moveFaces distance is not finite     | Give each face a finite distance        |
| `STRETCH_INVALID_DISTANCE`    | The stretch distance is not finite     | Give a finite distance                  |
| `EXTRUDE_INVALID_VECTOR`      | Extrusion vector length is not finite  | Give a finite height or vector          |
| `EXTRUDE_INVALID_END_FACTOR`  | The end factor is not finite           | Give a finite end factor                |
| `REVOLVE_INVALID_ANGLE`       | The revolve angle is not finite        | Give a finite angle                     |
| `REVOLVE_INVALID_AXIS`        | The axis or its point is not finite    | Give a finite axis and point            |
| `DRILL_INVALID_DEPTH`         | The drill depth is NaN or -Infinity    | Give a finite depth, or leave it out    |
| `DRILL_INVALID_AXIS`          | The drill axis or point is not finite  | Give a finite `axis` and `at`           |
| `ZERO_LENGTH_EXTRUSION`       | Extrusion vector has zero length       | Use a non-zero extrusion vector         |
| `ZERO_TWIST_ANGLE`            | Twist angle cannot be zero             | Use a non-zero angle                    |
| `TWIST_INVALID_ANGLE`         | The twist angle is not finite          | Give a finite angle                     |
| `LOFT_EMPTY`                  | Loft requires at least one wire        | Provide wire profiles                   |
| `LOFT_INSUFFICIENT_SECTIONS`  | Loft got only one section              | Add a profile, a start or an end point  |
| `NOT_A_SOLID`                 | Input shape is not a solid             | Provide a solid shape                   |
| `NOT_A_FACE`                  | Input shape is not a face              | Provide a face shape                    |
| `NOT_A_WIRE`                  | Input shape is not a wire              | Provide a wire shape                    |
| `PATTERN_INVALID_COUNT`       | Pattern count is < 1 or not finite     | Use a finite count >= 1                 |
| `PATTERN_ZERO_DIRECTION`      | Pattern direction cannot be zero       | Provide non-zero direction vector       |
| `PATTERN_ZERO_AXIS`           | Pattern axis cannot be zero            | Provide non-zero axis vector            |
| `PATTERN_INVALID_DIRECTION`   | The pattern direction is not finite    | Give a finite direction vector          |
| `PATTERN_INVALID_SPACING`     | The pattern spacing is not finite      | Give a finite spacing                   |
| `PATTERN_INVALID_AXIS`        | The pattern axis/center is not finite  | Give a finite axis and center           |
| `PATTERN_INVALID_ANGLE`       | The pattern angle is not finite        | Give a finite angle                     |
| `THREAD_INVALID_TOOTH_WIDTH`  | `toothHalfWidth` is not finite         | Give a finite `toothHalfWidth`          |
| `THREAD_INVALID_SECTIONS`     | `sectionsPerTurn` is not finite        | Give a finite `sectionsPerTurn`         |
| `THREAD_TOO_MANY_SECTIONS`    | The sections reach the kernel's limit  | Use a larger `pitch`, in millimeters    |
| `CAMERA_ZERO_DIRECTION`       | Camera direction is zero-length        | Provide non-zero direction vector       |
| `WIRE_NOT_CLOSED`             | Wire does not form a closed loop       | Ensure start and end points coincide    |

A closed edge, such as the rim of a cylinder, takes one fillet radius. A pair of two different radii gives `INVALID_FILLET_RADIUS`, or `VARIABLE_FILLET_FAILED` from `variableFillet()`, because the start and the end of the edge are one point.

On an open edge, a fillet pair with one 0 passes the check for `INVALID_FILLET_RADIUS`, but not every kernel can build it. On occt-wasm, use `variableFillet()`. On brepkit, use brepkit-wasm 4.12.8 or later.

The limit for `THREAD_TOO_MANY_SECTIONS` depends on the kernel. With a sharp crest, it is 19,000 sections on occt-wasm, 19,500 on occt, 400,000 on manifold and 500,000 on other kernels. With a flat crest, it is 14,500 on occt-wasm and occt, 325,000 on manifold and 400,000 on other kernels. Just below a limit, a thread can still run out of memory: the limits are measured in steps, and other shapes use the same memory.

### TYPE_CAST

Type conversion and shape casting errors.

| Code                     | Description                              | Recovery                           |
| ------------------------ | ---------------------------------------- | ---------------------------------- |
| `NO_WRAPPER`             | Shape has no wrapper object              | Re-cast the shape                  |
| `NULL_SHAPE`             | Shape is null                            | Check upstream operation succeeded |
| `OFFSET_NOT_WIRE`        | Offset result is not a wire              | Check offset parameters            |
| `OFFSET_NOT_3D`          | Offset result is not a 3D shape          | Check offset parameters            |
| `SOLID_BUILD_FAILED`     | Solid construction failed                | Ensure shell is closed             |
| `SWEEP_END_NOT_WIRE`     | Sweep end section is not a wire          | Provide wire for end section       |
| `SWEEP_START_NOT_WIRE`   | Sweep start section is not a wire        | Provide wire for start section     |
| `SWEEP_NOT_3D`           | Sweep did not produce a 3D shape         | Check profile and spine            |
| `REVOLUTION_NOT_3D`      | Revolution did not produce a 3D shape    | Check profile and axis             |
| `LOFT_NOT_3D`            | Loft did not produce a 3D shape          | Check profiles                     |
| `FUSE_NOT_3D`            | Fuse did not produce a 3D shape          | Check input shapes                 |
| `CUT_NOT_3D`             | Cut did not produce a 3D shape           | Check input shapes                 |
| `INTERSECT_NOT_3D`       | Intersect did not produce a 3D shape     | Check input shapes                 |
| `FUSE_ALL_NOT_3D`        | fuseAll did not produce a 3D shape       | Check input shapes                 |
| `CUT_ALL_NOT_3D`         | cutAll did not produce a 3D shape        | Check input shapes                 |
| `UNKNOWN_CURVE_TYPE`     | Unrecognized curve type                  | Check curve is valid               |
| `WELD_NOT_SHELL`         | Weld result is not a shell               | Check faces are compatible         |
| `INTERPOLATE_MIN_POINTS` | Interpolation requires at least 2 points | Provide more points                |
| `INTERPOLATE_NOT_EDGE`   | Interpolation did not produce an edge    | Check input points                 |
| `APPROXIMATE_MIN_POINTS` | Approximation requires at least 2 points | Provide more points                |
| `APPROXIMATE_NOT_EDGE`   | Approximation did not produce an edge    | Check input points                 |
| `PROJECTION_FAILED`      | No projection found on the face          | Check point and face geometry      |

### COMPUTATION

Computational/algorithmic failures.

| Code                       | Description                                | Recovery                |
| -------------------------- | ------------------------------------------ | ----------------------- |
| `INTERSECTION_FAILED`      | Curve/surface intersection failed          | Check geometry validity |
| `PARAMETER_NOT_FOUND`      | Curve parameter not found                  | Check point is on curve |
| `SELF_INTERSECTION_FAILED` | Self-intersection detection failed         | Simplify geometry       |
| `BSPLINE_2D_FAILED`        | 2D B-spline approximation failed           | Check input points      |
| `REPLAY_UNKNOWN_OP`        | Unknown operation type in history replay   | Register the operation  |
| `REPLAY_STEP_NOT_FOUND`    | Step not found during history replay       | Check step ID exists    |
| `REPLAY_STEP_FAILED`       | Operation failed during history replay     | Check operation inputs  |
| `MODIFY_STEP_NOT_FOUND`    | Step not found during history modification | Check step ID exists    |

### IO

File import/export errors.

| Code                   | Description                   | Recovery                          |
| ---------------------- | ----------------------------- | --------------------------------- |
| `STEP_EXPORT_FAILED`   | STEP file export failed       | Check shape is valid              |
| `STEP_FILE_READ_ERROR` | Exported STEP file unreadable | Read `error.cause` for the reason |
| `STEP_IMPORT_FAILED`   | STEP file import failed       | Check file format                 |
| `STL_EXPORT_FAILED`    | STL file export failed        | Check shape has valid mesh        |
| `STL_FILE_READ_ERROR`  | Exported STL file unreadable  | Read `error.cause` for the reason |
| `STL_IMPORT_FAILED`    | STL file import failed        | Check file format                 |
| `IGES_EXPORT_FAILED`   | IGES file export failed       | Check shape is valid              |
| `IGES_IMPORT_FAILED`   | IGES file import failed       | Check file format                 |
| `SVG_IMPORT_FAILED`    | SVG import failed             | Check SVG string is valid         |
| `SVG_EMPTY_PATH`       | SVG path produced no curves   | Check path d attribute            |
| `SVG_PARSE_FAILED`     | SVG path parsing failed       | Check path syntax                 |
| `SVG_NO_PATHS`         | No path elements found in SVG | Ensure SVG contains paths         |

### QUERY

Shape query and finder errors.

| Code                | Description                   | Recovery                               |
| ------------------- | ----------------------------- | -------------------------------------- |
| `FINDER_NOT_UNIQUE` | Finder expected unique result | Refine filters or remove unique option |

## Creating Custom Errors

```typescript
import { validationError, err, ok } from 'brepjs';

function myOperation(value: number): Result<number> {
  if (value < 0) {
    return err(validationError('NEGATIVE_VALUE', 'Value must be non-negative'));
  }
  return ok(value * 2);
}
```

## Debugging Tips

1. **Check the error code first** - it identifies the failure (`error.kind` gives the category)
2. **Read the message** - it often contains specific details
3. **Check the cause** - it may contain the underlying exception
4. **Verify inputs** - most errors result from invalid inputs
5. **Check geometry validity** - use `isValid()` to verify shapes
