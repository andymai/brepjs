/**
 * Geometry boundary helpers — convert between Vec3 tuples and kernel geometry types.
 *
 * These functions create kernel-internal geometry objects (points, vectors,
 * directions, axes) from Vec3 tuples. They delegate to KernelAdapter methods,
 * and the cleanup depends on the kernel:
 * - occt: a `gp_*` object in WASM memory. The caller must call `delete()`.
 * - occt-wasm: a plain object. Its `delete()` does nothing.
 * - brepkit: a plain object with no `delete()`. A `DisposalScope` ignores that, but
 *   `withKernelVec`, `withKernelPnt` and `withKernelDir` throw after `fn` runs.
 * - manifold: each function that creates an object throws.
 */

import type { Vec3 } from './types.js';
import type { KernelType } from '@/kernel/types.js';
import { getKernel } from '@/kernel/index.js';

// ---------------------------------------------------------------------------
// Direct conversions
// ---------------------------------------------------------------------------

/** Convert Vec3 to a kernel 3D vector. On occt, the caller must delete it. */
export function toKernelVec(v: Vec3): KernelType {
  return getKernel().createVector3d(v[0], v[1], v[2]);
}

/** Convert Vec3 to a kernel 3D point. On occt, the caller must delete it. */
export function toKernelPnt(v: Vec3): KernelType {
  return getKernel().createPoint3d(v[0], v[1], v[2]);
}

/** Convert Vec3 to a kernel 3D direction. On occt, the caller must delete it. */
export function toKernelDir(v: Vec3): KernelType {
  return getKernel().createDirection3d(v[0], v[1], v[2]);
}

// ---------------------------------------------------------------------------
// Extraction from kernel objects
// ---------------------------------------------------------------------------

// opencascade.js hands back gp_* objects with X()/Y()/Z() accessors; occt-wasm
// and brepkit use plain { x, y, z } objects.
function xyzOf(v: KernelType): Vec3 {
  if (typeof v.X === 'function') return [v.X(), v.Y(), v.Z()];
  return [v.x, v.y, v.z];
}

/** Extract Vec3 from a kernel 3D vector */
export function fromKernelVec(ocVec: KernelType): Vec3 {
  return xyzOf(ocVec);
}

/** Extract Vec3 from a kernel 3D point */
export function fromKernelPnt(ocPnt: KernelType): Vec3 {
  return xyzOf(ocPnt);
}

/** Extract Vec3 from a kernel 3D direction */
export function fromKernelDir(ocDir: KernelType): Vec3 {
  return xyzOf(ocDir);
}

// ---------------------------------------------------------------------------
// Scoped conversions
// ---------------------------------------------------------------------------

/** Execute fn with a kernel 3D vector, then delete it. Throws on brepkit and manifold. */
export function withKernelVec<T>(v: Vec3, fn: (ocVec: KernelType) => T): T {
  const ocVec = toKernelVec(v);
  try {
    return fn(ocVec);
  } finally {
    ocVec.delete();
  }
}

/** Execute fn with a kernel 3D point, then delete it. Throws on brepkit and manifold. */
export function withKernelPnt<T>(v: Vec3, fn: (ocPnt: KernelType) => T): T {
  const ocPnt = toKernelPnt(v);
  try {
    return fn(ocPnt);
  } finally {
    ocPnt.delete();
  }
}

/** Execute fn with a kernel 3D direction, then delete it. Throws on brepkit and manifold. */
export function withKernelDir<T>(v: Vec3, fn: (ocDir: KernelType) => T): T {
  const ocDir = toKernelDir(v);
  try {
    return fn(ocDir);
  } finally {
    ocDir.delete();
  }
}

// ---------------------------------------------------------------------------
// Axis construction helpers
// ---------------------------------------------------------------------------

/**
 * Create a kernel 3D axis-1 from point and direction. On occt, the caller must delete it.
 */
export function makeKernelAx1(center: Vec3, dir: Vec3): KernelType {
  return getKernel().createAxis1(center[0], center[1], center[2], dir[0], dir[1], dir[2]);
}

/**
 * Create a kernel 3D axis-2 from origin and z direction (+optional x direction). On occt, the caller must delete it.
 */
export function makeKernelAx2(origin: Vec3, zDir: Vec3, xDir?: Vec3): KernelType {
  if (xDir) {
    return getKernel().createAxis2(
      origin[0],
      origin[1],
      origin[2],
      zDir[0],
      zDir[1],
      zDir[2],
      xDir[0],
      xDir[1],
      xDir[2]
    );
  }
  return getKernel().createAxis2(origin[0], origin[1], origin[2], zDir[0], zDir[1], zDir[2]);
}

/**
 * Create a kernel 3D axis-3 from origin, z direction, and optional x direction. On occt, the caller must delete it.
 */
export function makeKernelAx3(origin: Vec3, zDir: Vec3, xDir?: Vec3): KernelType {
  if (xDir) {
    return getKernel().createAxis3(
      origin[0],
      origin[1],
      origin[2],
      zDir[0],
      zDir[1],
      zDir[2],
      xDir[0],
      xDir[1],
      xDir[2]
    );
  }
  return getKernel().createAxis3(origin[0], origin[1], origin[2], zDir[0], zDir[1], zDir[2]);
}
