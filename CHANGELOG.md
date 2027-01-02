# Changelog

## [20.34.34](https://github.com/andymai/brepjs/compare/brepjs-v20.34.33...brepjs-v20.34.34) (2027-01-02)


### Bug Fixes

* **manifold:** give the outer wire and the holes of a flat face ([#3185](https://github.com/andymai/brepjs/issues/3185)) ([4f2df07](https://github.com/andymai/brepjs/commit/4f2df07e697e4c2aa452384a59db70d5ffbef97b))

## [20.34.33](https://github.com/andymai/brepjs/compare/brepjs-v20.34.32...brepjs-v20.34.33) (2027-01-02)


### Bug Fixes

* **manifold:** give the area of a flat face ([#3184](https://github.com/andymai/brepjs/issues/3184)) ([8fee775](https://github.com/andymai/brepjs/commit/8fee775421e119cbd267fe0c2166f1142bbaf385))

## [20.34.32](https://github.com/andymai/brepjs/compare/brepjs-v20.34.31...brepjs-v20.34.32) (2027-01-02)


### Bug Fixes

* **kernel:** move to occt-wasm 5.33.1 for equal fillet corners and cuts that touch ([#3178](https://github.com/andymai/brepjs/issues/3178)) ([60647cd](https://github.com/andymai/brepjs/commit/60647cdddbea6bdb7d2a700fc8681d4d32f7bc9e))

## [20.34.31](https://github.com/andymai/brepjs/compare/brepjs-v20.34.30...brepjs-v20.34.31) (2027-01-02)


### Bug Fixes

* **topology:** refuse two different fillet radii on a closed edge ([#3173](https://github.com/andymai/brepjs/issues/3173)) ([2be0909](https://github.com/andymai/brepjs/commit/2be0909b91230a3483a3b4523edcee9f4ce23a93))

## [20.34.30](https://github.com/andymai/brepjs/compare/brepjs-v20.34.29...brepjs-v20.34.30) (2027-01-02)


### Bug Fixes

* **manifold:** give each line, wire, edge and face its own identity ([#3168](https://github.com/andymai/brepjs/issues/3168)) ([1919d43](https://github.com/andymai/brepjs/commit/1919d43366fdb45b3a835c8c1488908e7178b868))

## [20.34.29](https://github.com/andymai/brepjs/compare/brepjs-v20.34.28...brepjs-v20.34.29) (2027-01-02)


### Bug Fixes

* **manifold:** give the UV coordinates of a flat face ([#3169](https://github.com/andymai/brepjs/issues/3169)) ([0143fa7](https://github.com/andymai/brepjs/commit/0143fa7f343bf0017c925fc2e02826a4c3907f2c))

## [20.34.28](https://github.com/andymai/brepjs/compare/brepjs-v20.34.27...brepjs-v20.34.28) (2027-01-01)


### Bug Fixes

* **manifold:** report which face of a result came from which face ([#3164](https://github.com/andymai/brepjs/issues/3164)) ([3dfc8a0](https://github.com/andymai/brepjs/commit/3dfc8a0705520f569a835692e6892de7a9259844))

## [20.34.27](https://github.com/andymai/brepjs/compare/brepjs-v20.34.26...brepjs-v20.34.27) (2027-01-01)


### Bug Fixes

* **manifold:** give a face with three or more loops the correct area ([#3165](https://github.com/andymai/brepjs/issues/3165)) ([accf918](https://github.com/andymai/brepjs/commit/accf918a4d385fe08f633f5f744884dcad1bb7d5))

## [20.34.26](https://github.com/andymai/brepjs/compare/brepjs-v20.34.25...brepjs-v20.34.26) (2027-01-01)


### Bug Fixes

* **occt:** close the curve of interpolateCurve() with the option periodic ([#3161](https://github.com/andymai/brepjs/issues/3161)) ([4d8c772](https://github.com/andymai/brepjs/commit/4d8c77219000e7e383cc3f8c2eb239e1be5210b7))

## [20.34.25](https://github.com/andymai/brepjs/compare/brepjs-v20.34.24...brepjs-v20.34.25) (2027-01-01)


### Bug Fixes

* **manifold:** refuse an edge that is not on the solid, and find each crossing of two curves ([#3159](https://github.com/andymai/brepjs/issues/3159)) ([3ffe74c](https://github.com/andymai/brepjs/commit/3ffe74cf97d7fb26b4fc415fd129f1c3ccbaa898))

## [20.34.24](https://github.com/andymai/brepjs/compare/brepjs-v20.34.23...brepjs-v20.34.24) (2027-01-01)


### Bug Fixes

* **manifold:** turn the solid of revolve() onto the given axis and keep its holes ([#3152](https://github.com/andymai/brepjs/issues/3152)) ([0c9d11d](https://github.com/andymai/brepjs/commit/0c9d11dc72af7b7d4781da1d2e2f6f2502047667))

## [20.34.23](https://github.com/andymai/brepjs/compare/brepjs-v20.34.22...brepjs-v20.34.23) (2027-01-01)


### Bug Fixes

* **topology:** keep the tags and the colors of the faces after offset() ([#3153](https://github.com/andymai/brepjs/issues/3153)) ([22c3234](https://github.com/andymai/brepjs/commit/22c3234ac1566669330dcf9db4ce39b0008800a4))

## [20.34.22](https://github.com/andymai/brepjs/compare/brepjs-v20.34.21...brepjs-v20.34.22) (2027-01-01)


### Bug Fixes

* **brepkit:** give a planar face its own range, and an edge its direction in the wire ([#3147](https://github.com/andymai/brepjs/issues/3147)) ([21f63a0](https://github.com/andymai/brepjs/commit/21f63a0a2ef82f5fe90007e25dea195ea91b6992))

## [20.34.21](https://github.com/andymai/brepjs/compare/brepjs-v20.34.20...brepjs-v20.34.21) (2027-01-01)


### Performance Improvements

* **build:** leave the indentation out of the published files ([#3149](https://github.com/andymai/brepjs/issues/3149)) ([f36ed49](https://github.com/andymai/brepjs/commit/f36ed492d383c3e00667e74441826796f14c50c5))

## [20.34.20](https://github.com/andymai/brepjs/compare/brepjs-v20.34.19...brepjs-v20.34.20) (2027-01-01)


### Bug Fixes

* **topology:** free the shapes that some functions kept in the kernel ([#3146](https://github.com/andymai/brepjs/issues/3146)) ([a0bae88](https://github.com/andymai/brepjs/commit/a0bae8889df56790e73d32a1ad48fc9c74420f24))

## [20.34.19](https://github.com/andymai/brepjs/compare/brepjs-v20.34.18...brepjs-v20.34.19) (2027-01-01)


### Bug Fixes

* **operations:** give a shell for a loft of open wires ([#3141](https://github.com/andymai/brepjs/issues/3141)) ([7905121](https://github.com/andymai/brepjs/commit/79051210c84d28c4dd5a19ba43a1ba7bfeb1bfc8))

## [20.34.18](https://github.com/andymai/brepjs/compare/brepjs-v20.34.17...brepjs-v20.34.18) (2027-01-01)


### Bug Fixes

* **operations:** keep the corners of a convex hull that are near each other ([#3142](https://github.com/andymai/brepjs/issues/3142)) ([6339dc2](https://github.com/andymai/brepjs/commit/6339dc291ca7dc9e82d1acf5fae4ab64ba5636f1))

## [20.34.17](https://github.com/andymai/brepjs/compare/brepjs-v20.34.16...brepjs-v20.34.17) (2027-01-01)


### Bug Fixes

* **measurement:** return the exact closest points of two shapes on occt-wasm ([#3136](https://github.com/andymai/brepjs/issues/3136)) ([ff8efdf](https://github.com/andymai/brepjs/commit/ff8efdf64dca822d64efe869be78cd5831896435))

## [20.34.16](https://github.com/andymai/brepjs/compare/brepjs-v20.34.15...brepjs-v20.34.16) (2027-01-01)


### Performance Improvements

* **build:** leave coverage comments and double helpers out of the bundle ([#3135](https://github.com/andymai/brepjs/issues/3135)) ([c1fac03](https://github.com/andymai/brepjs/commit/c1fac039b09961f7df5433ce5fc3520d52b2f762))

## [20.34.15](https://github.com/andymai/brepjs/compare/brepjs-v20.34.14...brepjs-v20.34.15) (2027-01-01)


### Bug Fixes

* **kernel:** start an arc and an ellipse at the X axis on brepkit and Manifold ([#3132](https://github.com/andymai/brepjs/issues/3132)) ([dd93f26](https://github.com/andymai/brepjs/commit/dd93f26f778fce2430a774c3f17642d9c53300b8))

## [20.34.14](https://github.com/andymai/brepjs/compare/brepjs-v20.34.13...brepjs-v20.34.14) (2027-01-01)


### Bug Fixes

* **occt:** make the fillet for a radius pair with a 0 ([#3131](https://github.com/andymai/brepjs/issues/3131)) ([0c87be9](https://github.com/andymai/brepjs/commit/0c87be97e4fe1210e230aa40cf4dc16e53040d30))

## [20.34.13](https://github.com/andymai/brepjs/compare/brepjs-v20.34.12...brepjs-v20.34.13) (2027-01-01)


### Bug Fixes

* **mesh:** close the mesh at a flat face that is almost 0 wide ([#3129](https://github.com/andymai/brepjs/issues/3129)) ([e5c3bcf](https://github.com/andymai/brepjs/commit/e5c3bcf0e18a7c5f990283812e84b7dd586d4b92))

## [20.34.12](https://github.com/andymai/brepjs/compare/brepjs-v20.34.11...brepjs-v20.34.12) (2026-12-31)


### Bug Fixes

* **2d:** keep an outline with a small corner, and its holes, in offset() ([#3123](https://github.com/andymai/brepjs/issues/3123)) ([97ac0bb](https://github.com/andymai/brepjs/commit/97ac0bb80bf39f542a355546e0d2eb3c1903d435))

## [20.34.11](https://github.com/andymai/brepjs/compare/brepjs-v20.34.10...brepjs-v20.34.11) (2026-12-31)


### Bug Fixes

* **brepkit:** make the offset of a curved outline exact ([#3121](https://github.com/andymai/brepjs/issues/3121)) ([f175016](https://github.com/andymai/brepjs/commit/f1750169409a2307bea76c56e06b2006741b5cf4))

## [20.34.10](https://github.com/andymai/brepjs/compare/brepjs-v20.34.9...brepjs-v20.34.10) (2026-12-31)


### Bug Fixes

* **io:** read arc flags without a separator in an SVG path ([#3118](https://github.com/andymai/brepjs/issues/3118)) ([ed70ff1](https://github.com/andymai/brepjs/commit/ed70ff1cb1d8da745a5e05920e3309250412d902))

## [20.34.9](https://github.com/andymai/brepjs/compare/brepjs-v20.34.8...brepjs-v20.34.9) (2026-12-31)


### Bug Fixes

* **sketching:** close an outline that ends almost at its start ([#3113](https://github.com/andymai/brepjs/issues/3113)) ([45286bf](https://github.com/andymai/brepjs/commit/45286bf20a130c942891096859d96878a44f82ab))

## [20.34.8](https://github.com/andymai/brepjs/compare/brepjs-v20.34.7...brepjs-v20.34.8) (2026-12-31)


### Bug Fixes

* **2d:** give the correct offset of an ellipse, a Bezier curve or a loop ([#3108](https://github.com/andymai/brepjs/issues/3108)) ([a70131c](https://github.com/andymai/brepjs/commit/a70131c01c227b7b68be488ba73528cd1a082d0f))

## [20.34.7](https://github.com/andymai/brepjs/compare/brepjs-v20.34.6...brepjs-v20.34.7) (2026-12-31)


### Performance Improvements

* **2d:** find the holes in an outline with many curves faster ([#3104](https://github.com/andymai/brepjs/issues/3104)) ([ba82eb3](https://github.com/andymai/brepjs/commit/ba82eb3f359f7c7be728793adea3e4d242425ab0))

## [20.34.6](https://github.com/andymai/brepjs/compare/brepjs-v20.34.5...brepjs-v20.34.6) (2026-12-31)


### Bug Fixes

* **2d:** round a corner that needs a whole side or a short closing line ([#3106](https://github.com/andymai/brepjs/issues/3106)) ([55fcddf](https://github.com/andymai/brepjs/commit/55fcddf3dfbd123fc48c3cb59979ba7f2b7c43f6))

## [20.34.5](https://github.com/andymai/brepjs/compare/brepjs-v20.34.4...brepjs-v20.34.5) (2026-12-31)


### Bug Fixes

* **topology:** build a hull from exact corners and use its tolerance ([#3102](https://github.com/andymai/brepjs/issues/3102)) ([edc6248](https://github.com/andymai/brepjs/commit/edc6248d667ad34a995d622c3688aed2eecc7f83))

## [20.34.4](https://github.com/andymai/brepjs/compare/brepjs-v20.34.3...brepjs-v20.34.4) (2026-12-31)


### Bug Fixes

* **topology:** make a face with a hole on a curved face ([#3101](https://github.com/andymai/brepjs/issues/3101)) ([5636588](https://github.com/andymai/brepjs/commit/563658878d09d134c6206b6917acfa3b4a2202a6))

## [20.34.3](https://github.com/andymai/brepjs/compare/brepjs-v20.34.2...brepjs-v20.34.3) (2026-12-31)


### Bug Fixes

* **2d:** make a hole in a box with punchHole() ([#3099](https://github.com/andymai/brepjs/issues/3099)) ([1bae5d5](https://github.com/andymai/brepjs/commit/1bae5d5d8644893b1d42ed7cd86d94816c285746))

## [20.34.2](https://github.com/andymai/brepjs/compare/brepjs-v20.34.1...brepjs-v20.34.2) (2026-12-31)


### Performance Improvements

* **kernel:** share one copy of the 2D functions between the adapters ([#3097](https://github.com/andymai/brepjs/issues/3097)) ([d559a31](https://github.com/andymai/brepjs/commit/d559a31705cf84bf4f8940de53974b27fd86047f))

## [20.34.1](https://github.com/andymai/brepjs/compare/brepjs-v20.34.0...brepjs-v20.34.1) (2026-12-31)


### Bug Fixes

* **topology:** give a solid from the wrapper when a boolean leaves only one ([#3095](https://github.com/andymai/brepjs/issues/3095)) ([3fa55b5](https://github.com/andymai/brepjs/commit/3fa55b5e257af7edb505bd0381bd8f88f1a6a170))

## [20.34.0](https://github.com/andymai/brepjs/compare/brepjs-v20.33.36...brepjs-v20.34.0) (2026-12-31)


### Features

* **io:** make a drawing with its holes from each path of an SVG file ([#3092](https://github.com/andymai/brepjs/issues/3092)) ([05c0803](https://github.com/andymai/brepjs/commit/05c0803b23fd025c16de15032ec2b78d02435617))

## [20.33.36](https://github.com/andymai/brepjs/compare/brepjs-v20.33.35...brepjs-v20.33.36) (2026-12-31)


### Bug Fixes

* **io:** import a mesh that has triangles without area ([#3091](https://github.com/andymai/brepjs/issues/3091)) ([58c9734](https://github.com/andymai/brepjs/commit/58c9734bed7ccd1272aeec9eb8ff7ebda0af58c2))

## [20.33.35](https://github.com/andymai/brepjs/compare/brepjs-v20.33.34...brepjs-v20.33.35) (2026-12-31)


### Bug Fixes

* **operations:** return an error when a transformed sweep is not valid ([#3090](https://github.com/andymai/brepjs/issues/3090)) ([1ae0175](https://github.com/andymai/brepjs/commit/1ae0175802e47935e42a1cef76db301bc72c8d8f))

## [20.33.34](https://github.com/andymai/brepjs/compare/brepjs-v20.33.33...brepjs-v20.33.34) (2026-12-30)


### Bug Fixes

* **operations:** put a roof at the height of its wire ([#3085](https://github.com/andymai/brepjs/issues/3085)) ([4c246e2](https://github.com/andymai/brepjs/commit/4c246e259062fa898c1003881b4666a0f5ef7350))

## [20.33.33](https://github.com/andymai/brepjs/compare/brepjs-v20.33.32...brepjs-v20.33.33) (2026-12-30)


### Bug Fixes

* **operations:** put the first and last section of a sweep on the ends of the spine ([#3081](https://github.com/andymai/brepjs/issues/3081)) ([8a23160](https://github.com/andymai/brepjs/commit/8a2316099f2d9dd56d1deefb2d1537054617ed67))

## [20.33.32](https://github.com/andymai/brepjs/compare/brepjs-v20.33.31...brepjs-v20.33.32) (2026-12-30)


### Bug Fixes

* **core:** free the kernel shapes that a program loses ([#3079](https://github.com/andymai/brepjs/issues/3079)) ([ebedb7b](https://github.com/andymai/brepjs/commit/ebedb7b4145f91ba22d5c3f90a3a1dde9782ab9e))

## [20.33.31](https://github.com/andymai/brepjs/compare/brepjs-v20.33.30...brepjs-v20.33.31) (2026-12-30)


### Bug Fixes

* **topology:** refuse a size of 0 in cylinder, sphere and torus ([#3077](https://github.com/andymai/brepjs/issues/3077)) ([0089337](https://github.com/andymai/brepjs/commit/0089337bf4fddd41038d1c7a995b0d4e4ab8f70b))

## [20.33.30](https://github.com/andymai/brepjs/compare/brepjs-v20.33.29...brepjs-v20.33.30) (2026-12-30)


### Bug Fixes

* **topology:** keep the tag and the color of a drafted face ([#3073](https://github.com/andymai/brepjs/issues/3073)) ([f436a34](https://github.com/andymai/brepjs/commit/f436a34e10aaccb9bc030f37ba5bf5f761ca759d))

## [20.33.29](https://github.com/andymai/brepjs/compare/brepjs-v20.33.28...brepjs-v20.33.29) (2026-12-30)


### Bug Fixes

* **manifold:** let isPlanarWire() refuse a wire that is not planar ([#3072](https://github.com/andymai/brepjs/issues/3072)) ([e34e94b](https://github.com/andymai/brepjs/commit/e34e94b90a2697c008e044d16be881b19e822717))

## [20.33.28](https://github.com/andymai/brepjs/compare/brepjs-v20.33.27...brepjs-v20.33.28) (2026-12-30)


### Bug Fixes

* **operations:** return from roof() for a very small round footprint ([#3070](https://github.com/andymai/brepjs/issues/3070)) ([ada2ca0](https://github.com/andymai/brepjs/commit/ada2ca0020198239ed32bab97af58e3520b2dab7))

## [20.33.27](https://github.com/andymai/brepjs/compare/brepjs-v20.33.26...brepjs-v20.33.27) (2026-12-30)


### Bug Fixes

* **kernel:** return an error from loft() for an end point in line with an edge ([#3068](https://github.com/andymai/brepjs/issues/3068)) ([f301f45](https://github.com/andymai/brepjs/commit/f301f457c9d1690630977597a15281fd7754fc2c))

## [20.33.26](https://github.com/andymai/brepjs/compare/brepjs-v20.33.25...brepjs-v20.33.26) (2026-12-30)


### Bug Fixes

* **topology:** return an error from shell() when a face is not on the solid ([#3066](https://github.com/andymai/brepjs/issues/3066)) ([5d12795](https://github.com/andymai/brepjs/commit/5d127957658a9d49b7d3cec3a95fe5166e8812cf))

## [20.33.25](https://github.com/andymai/brepjs/compare/brepjs-v20.33.24...brepjs-v20.33.25) (2026-12-30)


### Bug Fixes

* **topology:** return an error from solid() when the faces do not close ([#3064](https://github.com/andymai/brepjs/issues/3064)) ([3cab98d](https://github.com/andymai/brepjs/commit/3cab98d5fc7bb6d30314a71dd117143140cd22a8))

## [20.33.24](https://github.com/andymai/brepjs/compare/brepjs-v20.33.23...brepjs-v20.33.24) (2026-12-30)


### Bug Fixes

* **2d:** close the outlines of a boolean when two shapes meet in a different order ([#3061](https://github.com/andymai/brepjs/issues/3061)) ([b44f081](https://github.com/andymai/brepjs/commit/b44f0811913e7141c01c2cff5dfa12da18baa012))

## [20.33.23](https://github.com/andymai/brepjs/compare/brepjs-v20.33.22...brepjs-v20.33.23) (2026-12-30)


### Bug Fixes

* **mesh:** add the triangles of a flat face that the kernel leaves out ([#3059](https://github.com/andymai/brepjs/issues/3059)) ([f90921c](https://github.com/andymai/brepjs/commit/f90921c870fb453c0b769bf246adb2aa8ff29d8f))

## [20.33.22](https://github.com/andymai/brepjs/compare/brepjs-v20.33.21...brepjs-v20.33.22) (2026-12-30)


### Bug Fixes

* **2d:** give the right area when the test line of isInside() touches a corner ([#3057](https://github.com/andymai/brepjs/issues/3057)) ([4db443a](https://github.com/andymai/brepjs/commit/4db443a95296809c17606a4fd37ae8521841a304))

## [20.33.21](https://github.com/andymai/brepjs/compare/brepjs-v20.33.20...brepjs-v20.33.21) (2026-12-30)


### Bug Fixes

* import flatbush by name in the ES files, and add its license notice ([#3056](https://github.com/andymai/brepjs/issues/3056)) ([66c3a0c](https://github.com/andymai/brepjs/commit/66c3a0c3387bfbce308c3c4e4e46ad9ec2d0d9cd))

## [20.33.20](https://github.com/andymai/brepjs/compare/brepjs-v20.33.19...brepjs-v20.33.20) (2026-12-30)


### Bug Fixes

* **2d:** keep the lines and arcs of a face outline exact ([#3046](https://github.com/andymai/brepjs/issues/3046)) ([ea0b872](https://github.com/andymai/brepjs/commit/ea0b87228bec4366eac9b8b0b1914bf4277105b2))
* **topology:** report an edge without a value in filletWithEvolution and chamferWithEvolution ([#3047](https://github.com/andymai/brepjs/issues/3047)) ([4841ce6](https://github.com/andymai/brepjs/commit/4841ce6f75629d91fc71f832f11b642f97e87f96))

## [20.33.19](https://github.com/andymai/brepjs/compare/brepjs-v20.33.18...brepjs-v20.33.19) (2026-12-29)


### Bug Fixes

* **topology:** free the shapes that brepjs makes and does not return ([#3034](https://github.com/andymai/brepjs/issues/3034)) ([c8f375a](https://github.com/andymai/brepjs/commit/c8f375a1908d14b0a31b2134ee63dc281ae38c3b))

## [20.33.18](https://github.com/andymai/brepjs/compare/brepjs-v20.33.17...brepjs-v20.33.18) (2026-12-28)


### Bug Fixes

* **kernel:** revolve an open half section on Manifold without an OCCT kernel ([#3024](https://github.com/andymai/brepjs/issues/3024)) ([de6835f](https://github.com/andymai/brepjs/commit/de6835fa0eb0f263813afc4badfca2e346b51314))

## [20.33.17](https://github.com/andymai/brepjs/compare/brepjs-v20.33.16...brepjs-v20.33.17) (2026-12-28)


### Bug Fixes

* **operations:** build the correct roof for a footprint with more than three corners ([#2997](https://github.com/andymai/brepjs/issues/2997)) ([5a6f7f1](https://github.com/andymai/brepjs/commit/5a6f7f11428a0c75e83b7b6a0ee160932b620bce))

## [20.33.16](https://github.com/andymai/brepjs/compare/brepjs-v20.33.15...brepjs-v20.33.16) (2026-12-28)


### Bug Fixes

* **text:** build a valid solid for a letter whose outlines cross, and keep each hole ([#2979](https://github.com/andymai/brepjs/issues/2979)) ([e6107c9](https://github.com/andymai/brepjs/commit/e6107c99c3619c01e7e83c60279b00c06e050664))

## [20.33.15](https://github.com/andymai/brepjs/compare/brepjs-v20.33.14...brepjs-v20.33.15) (2026-12-28)


### Bug Fixes

* **deps:** update manifold-3d to 4.0.0 and keep version 3 working ([#2961](https://github.com/andymai/brepjs/issues/2961)) ([678dda0](https://github.com/andymai/brepjs/commit/678dda05a18517926401db363edbabf5a6e779fe))

## [20.33.14](https://github.com/andymai/brepjs/compare/brepjs-v20.33.13...brepjs-v20.33.14) (2026-12-28)


### Bug Fixes

* **topology:** return an error when the kernel throws in a boolean with evolution ([#2972](https://github.com/andymai/brepjs/issues/2972)) ([ddd6f04](https://github.com/andymai/brepjs/commit/ddd6f0461d25c40413e89bd9c7ff2771a7cddced))

## [20.33.13](https://github.com/andymai/brepjs/compare/brepjs-v20.33.12...brepjs-v20.33.13) (2026-12-28)


### Bug Fixes

* return an error when a thread has too many sections to build ([#2954](https://github.com/andymai/brepjs/issues/2954)) ([d9ed53e](https://github.com/andymai/brepjs/commit/d9ed53ec7f55813ee70818c5408312a20cf23772))

## [20.33.12](https://github.com/andymai/brepjs/compare/brepjs-v20.33.11...brepjs-v20.33.12) (2026-12-28)


### Bug Fixes

* **deps:** update rhino3dm to 9.2.0 and keep the Rhino 8 file format ([#2953](https://github.com/andymai/brepjs/issues/2953)) ([7748c14](https://github.com/andymai/brepjs/commit/7748c142dab1a2f4e3520f1d3e5d34e9752034c5))

## [20.33.11](https://github.com/andymai/brepjs/compare/brepjs-v20.33.10...brepjs-v20.33.11) (2026-12-28)


### Bug Fixes

* return an error when a fillet or chamfer callback gives a value that is not finite ([#2949](https://github.com/andymai/brepjs/issues/2949)) ([94d776e](https://github.com/andymai/brepjs/commit/94d776ebdb5ae7fa333b3ac5a878e459cb3bd662))

## [20.33.10](https://github.com/andymai/brepjs/compare/brepjs-v20.33.9...brepjs-v20.33.10) (2026-12-28)


### Bug Fixes

* correct the suggestions of fillet, chamfer and variableFillet ([#2945](https://github.com/andymai/brepjs/issues/2945)) ([c5a4a6e](https://github.com/andymai/brepjs/commit/c5a4a6e5c983fa0dbb5d59f11ff94fd11a527ae3))

## [20.33.9](https://github.com/andymai/brepjs/compare/brepjs-v20.33.8...brepjs-v20.33.9) (2026-12-28)


### Bug Fixes

* **playground:** generate the editor types again from the current source ([#2942](https://github.com/andymai/brepjs/issues/2942)) ([c598fdd](https://github.com/andymai/brepjs/commit/c598fdda22e702609e4fa949cac899e99be556c9))

## [20.33.8](https://github.com/andymai/brepjs/compare/brepjs-v20.33.7...brepjs-v20.33.8) (2026-12-28)


### Bug Fixes

* return an error when a pattern, thread or revolve gets a value that is not finite ([#2944](https://github.com/andymai/brepjs/issues/2944)) ([2e6f766](https://github.com/andymai/brepjs/commit/2e6f766490d17754674da05e742aedd78c22cb0c))

## [20.33.7](https://github.com/andymai/brepjs/compare/brepjs-v20.33.6...brepjs-v20.33.7) (2026-12-27)


### Bug Fixes

* return an error when a size is not a finite number ([#2935](https://github.com/andymai/brepjs/issues/2935)) ([977da14](https://github.com/andymai/brepjs/commit/977da14daa707e47be71f033c403a7b4b793095f))

## [20.33.6](https://github.com/andymai/brepjs/compare/brepjs-v20.33.5...brepjs-v20.33.6) (2026-12-27)


### Bug Fixes

* correct the error hints that the code contradicts ([#2932](https://github.com/andymai/brepjs/issues/2932)) ([18d7f91](https://github.com/andymai/brepjs/commit/18d7f91ff58a770a9e172be4b628d39b6cdc81ac))

## [20.33.5](https://github.com/andymai/brepjs/compare/brepjs-v20.33.4...brepjs-v20.33.5) (2026-12-27)


### Bug Fixes

* **topology:** return an error from draft when the solid is not valid ([#2913](https://github.com/andymai/brepjs/issues/2913)) ([f82ff17](https://github.com/andymai/brepjs/commit/f82ff177ea514cadf4b318792a2586cd41479248))

## [20.33.4](https://github.com/andymai/brepjs/compare/brepjs-v20.33.3...brepjs-v20.33.4) (2026-12-27)


### Bug Fixes

* **manifold:** give ellipses and Bezier curves their own type ([#2892](https://github.com/andymai/brepjs/issues/2892)) ([dde74eb](https://github.com/andymai/brepjs/commit/dde74ebbd0af421488341f1c03991daed9dc3422))

## [20.33.3](https://github.com/andymai/brepjs/compare/brepjs-v20.33.2...brepjs-v20.33.3) (2026-12-27)


### Bug Fixes

* **topology:** return an error when the kernel throws in a boolean operation ([#2915](https://github.com/andymai/brepjs/issues/2915)) ([a01f809](https://github.com/andymai/brepjs/commit/a01f809b05e43c0afaadc46c611f67355a335aeb))

## [20.33.2](https://github.com/andymai/brepjs/compare/brepjs-v20.33.1...brepjs-v20.33.2) (2026-12-27)


### Bug Fixes

* **2d:** turn the axes of an ellipse the right way in SVG paths ([#2900](https://github.com/andymai/brepjs/issues/2900)) ([508e25e](https://github.com/andymai/brepjs/commit/508e25eadae3bc0559dc9eb134cf700eea0bcda2))

## [20.33.1](https://github.com/andymai/brepjs/compare/brepjs-v20.33.0...brepjs-v20.33.1) (2026-12-27)


### Bug Fixes

* **kernel:** read the B-spline of a face on occt-wasm ([#2893](https://github.com/andymai/brepjs/issues/2893)) ([73b2437](https://github.com/andymai/brepjs/commit/73b24372cb97f4c9fde218055bbfaf565ee3baec))

## [20.33.0](https://github.com/andymai/brepjs/compare/brepjs-v20.32.8...brepjs-v20.33.0) (2026-12-27)


### Features

* **topology:** add fineAngularTolerance to meshMultiLOD ([#2889](https://github.com/andymai/brepjs/issues/2889)) ([928d902](https://github.com/andymai/brepjs/commit/928d902f6744117403a775d3e8af8c81df97ef55))


### Bug Fixes

* **2d:** keep the arcs and trims of 2D curves correct on every kernel ([#2888](https://github.com/andymai/brepjs/issues/2888)) ([32648ad](https://github.com/andymai/brepjs/commit/32648ad54d3a18ab46651a9d94f4940323ae1295))
* **kernel:** correct three results of the occt-wasm adapter ([#2894](https://github.com/andymai/brepjs/issues/2894)) ([5dad1b0](https://github.com/andymai/brepjs/commit/5dad1b0f5eaf5b3e996afb46a917bb65f6f28bf0))
* **kernel:** say why no kernel loaded ([#2895](https://github.com/andymai/brepjs/issues/2895)) ([9ea565a](https://github.com/andymai/brepjs/commit/9ea565abbf9d652eba8fcc5e69aa0691120bc7dc))
* **occt:** use the tolerance and solid values of loftAll on old kernel builds ([#2890](https://github.com/andymai/brepjs/issues/2890)) ([38c949c](https://github.com/andymai/brepjs/commit/38c949c495c77e120408279fcecfcabb447bfa37))

## [20.32.8](https://github.com/andymai/brepjs/compare/brepjs-v20.32.7...brepjs-v20.32.8) (2026-12-27)


### Bug Fixes

* **operations:** return an error for a loft with one section, and heal the wire in autoHeal ([#2872](https://github.com/andymai/brepjs/issues/2872)) ([1a7335c](https://github.com/andymai/brepjs/commit/1a7335c1f5f5e6eff1d682aeef42a47cc316a5cf))

## [20.32.7](https://github.com/andymai/brepjs/compare/brepjs-v20.32.6...brepjs-v20.32.7) (2026-12-27)


### Bug Fixes

* **topology:** find a large face again after it moves more than 10 units ([#2873](https://github.com/andymai/brepjs/issues/2873)) ([7f65598](https://github.com/andymai/brepjs/commit/7f655980cb1bc4d21c0610caa379ef0c89ea6493))

## [20.32.6](https://github.com/andymai/brepjs/compare/brepjs-v20.32.5...brepjs-v20.32.6) (2026-12-27)


### Bug Fixes

* **2d:** fill the whole face when a sketch uses the bounds scale ([#2865](https://github.com/andymai/brepjs/issues/2865)) ([77011a9](https://github.com/andymai/brepjs/commit/77011a97f07fe99c85dc009d5972887f6cbbd092))
* **kernel:** load one kernel when init() calls overlap ([#2858](https://github.com/andymai/brepjs/issues/2858)) ([9ceab35](https://github.com/andymai/brepjs/commit/9ceab350b4369820d3793164303459d81ef411e2))
* **sketching:** apply the origin when a sketch gets a Plane object ([#2874](https://github.com/andymai/brepjs/issues/2874)) ([00af882](https://github.com/andymai/brepjs/commit/00af882216180bfb5b4b4436f708a10b9b191408))

## [20.32.5](https://github.com/andymai/brepjs/compare/brepjs-v20.32.4...brepjs-v20.32.5) (2026-12-27)


### Bug Fixes

* **topology:** read the positionOnCurve parameter as a fraction of the curve ([#2870](https://github.com/andymai/brepjs/issues/2870)) ([0c1ae02](https://github.com/andymai/brepjs/commit/0c1ae02a1fbf2e0465b584488628ba47caeb662a))

## [20.32.4](https://github.com/andymai/brepjs/compare/brepjs-v20.32.3...brepjs-v20.32.4) (2026-12-27)


### Bug Fixes

* **bim:** reject a door in the voids of a Proxy instead of dropping it ([#2861](https://github.com/andymai/brepjs/issues/2861)) ([c45867f](https://github.com/andymai/brepjs/commit/c45867f71e875aefbeeead7c147e6c021c4da885))

## [20.32.3](https://github.com/andymai/brepjs/compare/brepjs-v20.32.2...brepjs-v20.32.3) (2026-12-22)


### Bug Fixes

* **deps:** move the docs site's vite to 6.4.6 ([#2842](https://github.com/andymai/brepjs/issues/2842)) ([ebd3c98](https://github.com/andymai/brepjs/commit/ebd3c9858b245b11fd29876d83604e3586498ee7))

## [20.32.2](https://github.com/andymai/brepjs/compare/brepjs-v20.32.1...brepjs-v20.32.2) (2026-12-12)


### Bug Fixes

* **manifold:** give a one-operand compound and sew a solid of their own ([#2824](https://github.com/andymai/brepjs/issues/2824)) ([5baece8](https://github.com/andymai/brepjs/commit/5baece8a3181b5e7ce793d9516fdede93d2f559a))

## [20.32.1](https://github.com/andymai/brepjs/compare/brepjs-v20.32.0...brepjs-v20.32.1) (2026-12-08)


### Bug Fixes

* **deps:** clear the OSV findings on main ([#2820](https://github.com/andymai/brepjs/issues/2820)) ([f081d66](https://github.com/andymai/brepjs/commit/f081d66bb59a74fa2243b661b19dc4362dc07a60))

## [20.32.0](https://github.com/andymai/brepjs/compare/brepjs-v20.31.0...brepjs-v20.32.0) (2026-12-08)


### Features

* **topology:** stretch a solid at a plane or behind a face (stretch) ([#2818](https://github.com/andymai/brepjs/issues/2818)) ([93dcbf6](https://github.com/andymai/brepjs/commit/93dcbf6a84c2e3316756abfd266289359d59eef3))

## [20.31.0](https://github.com/andymai/brepjs/compare/brepjs-v20.30.2...brepjs-v20.31.0) (2026-12-07)


### Features

* **topology:** move selected faces of a solid (moveFaces) ([#2808](https://github.com/andymai/brepjs/issues/2808)) ([30905ea](https://github.com/andymai/brepjs/commit/30905eae8fed85e7e3f32638971ce1813e53c000))

## [20.30.2](https://github.com/andymai/brepjs/compare/brepjs-v20.30.1...brepjs-v20.30.2) (2026-12-07)


### Bug Fixes

* **topology:** give occt-wasm shell and offset refusals their own error codes ([#2805](https://github.com/andymai/brepjs/issues/2805)) ([7fc04b6](https://github.com/andymai/brepjs/commit/7fc04b6b1939b0a9ffda33cb63ed107f70a415ef))

## [20.30.1](https://github.com/andymai/brepjs/compare/brepjs-v20.30.0...brepjs-v20.30.1) (2026-12-03)


### Bug Fixes

* **io:** import SVG arcs with the correct sweep, large-arc size, and ellipse shape ([#2792](https://github.com/andymai/brepjs/issues/2792)) ([7abf3a9](https://github.com/andymai/brepjs/commit/7abf3a9476038487f08f2c7e0e1e07999ff4d51c))

## [20.30.0](https://github.com/andymai/brepjs/compare/brepjs-v20.29.0...brepjs-v20.30.0) (2026-12-03)


### Features

* **bim:** isolate document and adapter entrypoints ([#2787](https://github.com/andymai/brepjs/issues/2787)) ([8d1979b](https://github.com/andymai/brepjs/commit/8d1979b7af031fe93df648c9bf9e58c67b979100))

## [20.29.0](https://github.com/andymai/brepjs/compare/brepjs-v20.28.5...brepjs-v20.29.0) (2026-12-02)


### Features

* **core:** export castResultShape from brepjs and brepjs/core ([#2776](https://github.com/andymai/brepjs/issues/2776)) ([2e1dabc](https://github.com/andymai/brepjs/commit/2e1dabc6ff2413377c44ceda80a62cec99bd80ff))

## [20.28.5](https://github.com/andymai/brepjs/compare/brepjs-v20.28.4...brepjs-v20.28.5) (2026-11-25)


### Bug Fixes

* **csg:** match the IFC figures for the Z and trapezium profiles ([#2741](https://github.com/andymai/brepjs/issues/2741)) ([cc7db1c](https://github.com/andymai/brepjs/commit/cc7db1cb6c0c117ad399a7d6caa037393464b6a2))

## [20.28.4](https://github.com/andymai/brepjs/compare/brepjs-v20.28.3...brepjs-v20.28.4) (2026-11-25)


### Bug Fixes

* **manifold:** identify profiles and subshapes at the solid boundary ([#2740](https://github.com/andymai/brepjs/issues/2740)) ([a94b778](https://github.com/andymai/brepjs/commit/a94b778fb1f79dcd130e27d872a8c74e784b1577))

## [20.28.3](https://github.com/andymai/brepjs/compare/brepjs-v20.28.2...brepjs-v20.28.3) (2026-11-17)


### Bug Fixes

* **brepkit:** import each body of a mesh as its own solid or shell ([#2728](https://github.com/andymai/brepjs/issues/2728)) ([26c687c](https://github.com/andymai/brepjs/commit/26c687c86bdf85fde5a40cee50e4a07cc144e329))

## [20.28.2](https://github.com/andymai/brepjs/compare/brepjs-v20.28.1...brepjs-v20.28.2) (2026-11-16)


### Performance Improvements

* **topology:** move a shape by location on a kernel that shares geometry ([#2723](https://github.com/andymai/brepjs/issues/2723)) ([21e3fe7](https://github.com/andymai/brepjs/commit/21e3fe7d785b7a467855aa3af5350a8d4ddc6731))

## [20.28.1](https://github.com/andymai/brepjs/compare/brepjs-v20.28.0...brepjs-v20.28.1) (2026-11-16)


### Bug Fixes

* **topology:** report the evolution of shapes that have no metadata ([#2718](https://github.com/andymai/brepjs/issues/2718)) ([4793711](https://github.com/andymai/brepjs/commit/47937114927ad4dc084b6474f6a801ae0f174473))

## [20.28.0](https://github.com/andymai/brepjs/compare/brepjs-v20.27.3...brepjs-v20.28.0) (2026-11-16)


### Features

* **core:** let a part declare its parameters with defineParams ([#2709](https://github.com/andymai/brepjs/issues/2709)) ([9930728](https://github.com/andymai/brepjs/commit/99307280b0eb43a636dae6ff406f693f4617fb09))

## [20.27.3](https://github.com/andymai/brepjs/compare/brepjs-v20.27.2...brepjs-v20.27.3) (2026-11-15)


### Bug Fixes

* **brepkit:** loft between compound sketches with a hole ([#2690](https://github.com/andymai/brepjs/issues/2690)) ([154d4e5](https://github.com/andymai/brepjs/commit/154d4e5c80eef222a188d991a7c642eeff8109fd))

## [20.27.2](https://github.com/andymai/brepjs/compare/brepjs-v20.27.1...brepjs-v20.27.2) (2026-11-14)


### Bug Fixes

* **operations:** return an error from extrude for a vector in the face plane ([#2681](https://github.com/andymai/brepjs/issues/2681)) ([a1ea328](https://github.com/andymai/brepjs/commit/a1ea328060d60507c82080285e16113f0e2c8457))

## [20.27.1](https://github.com/andymai/brepjs/compare/brepjs-v20.27.0...brepjs-v20.27.1) (2026-11-14)


### Bug Fixes

* **gear:** build the ring gear profile from its tip circle to its root circle ([#2683](https://github.com/andymai/brepjs/issues/2683)) ([1b11a31](https://github.com/andymai/brepjs/commit/1b11a3100ae36b434f785ef999e80f11523c80c1))

## [20.27.0](https://github.com/andymai/brepjs/compare/brepjs-v20.26.0...brepjs-v20.27.0) (2026-11-13)


### Features

* **playground:** add an office building showcase with a steel takeoff and an IFC export ([#2668](https://github.com/andymai/brepjs/issues/2668)) ([d7ec8c4](https://github.com/andymai/brepjs/commit/d7ec8c4ac64412468eedba8760edcb531655bf4e))

## [20.26.0](https://github.com/andymai/brepjs/compare/brepjs-v20.25.0...brepjs-v20.26.0) (2026-11-13)


### Features

* **playground:** add a server chassis showcase that unfolds its sheet metal and nests it for a DXF ([#2665](https://github.com/andymai/brepjs/issues/2665)) ([dd20d5c](https://github.com/andymai/brepjs/commit/dd20d5c7f10ca3b02d5bf2cbcd007ffa5ac00d79))

## [20.25.0](https://github.com/andymai/brepjs/compare/brepjs-v20.24.0...brepjs-v20.25.0) (2026-11-13)


### Features

* **playground:** add a Mars rover showcase with a mass budget that the kernel measures ([#2658](https://github.com/andymai/brepjs/issues/2658)) ([c6cbce3](https://github.com/andymai/brepjs/commit/c6cbce3d74daea67775783c1b667c77ab874c640))

## [20.24.0](https://github.com/andymai/brepjs/compare/brepjs-v20.23.1...brepjs-v20.24.0) (2026-11-13)


### Features

* **playground:** make the pocket-watch example a full watch with dial, hands and case ([#2656](https://github.com/andymai/brepjs/issues/2656)) ([0d255a2](https://github.com/andymai/brepjs/commit/0d255a23011cd8eb34382bf0924a9ec57c0850c8))

## [20.23.1](https://github.com/andymai/brepjs/compare/brepjs-v20.23.0...brepjs-v20.23.1) (2026-11-13)


### Performance Improvements

* **brepkit:** bump brepkit-wasm to 4.11.10 ([#2649](https://github.com/andymai/brepjs/issues/2649)) ([5bc5536](https://github.com/andymai/brepjs/commit/5bc553616942d9bc24047776bea3bb0a5af1b3d9))

## [20.23.0](https://github.com/andymai/brepjs/compare/brepjs-v20.22.2...brepjs-v20.23.0) (2026-11-13)


### Features

* **playground:** add a pocket-watch showcase and a showcase grid on the landing page ([#2648](https://github.com/andymai/brepjs/issues/2648)) ([351997b](https://github.com/andymai/brepjs/commit/351997b3fb358dfd8fb36353f0829ecf2847e19c))
* **playground:** add a pocket-watch showcase and a showcase grid on the landing page ([#2648](https://github.com/andymai/brepjs/issues/2648)) ([19472b5](https://github.com/andymai/brepjs/commit/19472b50e6eedc7750682c848ab8e7ef8faef1ba))

## [20.22.2](https://github.com/andymai/brepjs/compare/brepjs-v20.22.1...brepjs-v20.22.2) (2026-11-13)


### Bug Fixes

* **gear:** start the flank on the root circle when the base circle is inside it ([#2646](https://github.com/andymai/brepjs/issues/2646)) ([896defe](https://github.com/andymai/brepjs/commit/896defeba4d9b8b89c60b81dbb60fd3526bde9f3))

## [20.22.1](https://github.com/andymai/brepjs/compare/brepjs-v20.22.0...brepjs-v20.22.1) (2026-11-13)


### Performance Improvements

* **brepkit:** skip the face signatures of a boolean with no input face hashes ([#2641](https://github.com/andymai/brepjs/issues/2641)) ([b2c1a14](https://github.com/andymai/brepjs/commit/b2c1a148fc25d7ccb01a967e96e6fa70020d9178))

## [20.22.0](https://github.com/andymai/brepjs/compare/brepjs-v20.21.2...brepjs-v20.22.0) (2026-11-13)


### Features

* **playground:** add a turbofan jet engine showcase and lead the README with it ([#2630](https://github.com/andymai/brepjs/issues/2630)) ([2c3374b](https://github.com/andymai/brepjs/commit/2c3374b1f03d044ab48ef0475b2d9f16c72426d0))

## [20.21.2](https://github.com/andymai/brepjs/compare/brepjs-v20.21.1...brepjs-v20.21.2) (2026-11-12)


### Bug Fixes

* **kernel:** make a brepkit shape copy independent of its source ([#2628](https://github.com/andymai/brepjs/issues/2628)) ([d91eaf8](https://github.com/andymai/brepjs/commit/d91eaf8058089c76aeb40e35510f038e91d3ac45))

## [20.21.1](https://github.com/andymai/brepjs/compare/brepjs-v20.21.0...brepjs-v20.21.1) (2026-11-12)


### Bug Fixes

* **brepkit:** bump brepkit-wasm to 4.11.5 for the IGES terminate line ([#2625](https://github.com/andymai/brepjs/issues/2625)) ([e9a744c](https://github.com/andymai/brepjs/commit/e9a744ceb1b57b384fe189050e8daaa76f029891))

## [20.21.0](https://github.com/andymai/brepjs/compare/brepjs-v20.20.0...brepjs-v20.21.0) (2026-11-12)


### Features

* **topology:** set a fillet's corners back or close them with a G2 patch ([#2621](https://github.com/andymai/brepjs/issues/2621)) ([8369d9b](https://github.com/andymai/brepjs/commit/8369d9bba5a42e88e58bb717d61d1c2dfbcf8fe5))

## [20.20.0](https://github.com/andymai/brepjs/compare/brepjs-v20.19.0...brepjs-v20.20.0) (2026-11-12)


### Features

* **topology:** blend, match and fair surfaces with continuity control ([#2619](https://github.com/andymai/brepjs/issues/2619)) ([f0c4ed1](https://github.com/andymai/brepjs/commit/f0c4ed119954d6f7fc4fc5791dedee154876d8f1))

## [20.19.0](https://github.com/andymai/brepjs/compare/brepjs-v20.18.1...brepjs-v20.19.0) (2026-11-12)


### Features

* **operations:** loft along guide rails and under end conditions ([#2618](https://github.com/andymai/brepjs/issues/2618)) ([8ce3995](https://github.com/andymai/brepjs/commit/8ce399566d8015157fdce383678af7602003b6ce))

## [20.18.1](https://github.com/andymai/brepjs/compare/brepjs-v20.18.0...brepjs-v20.18.1) (2026-11-12)


### Bug Fixes

* **brepkit:** split by tool faces and sweep open wires on brepkit-wasm 4.11.4 ([#2616](https://github.com/andymai/brepjs/issues/2616)) ([1dfc62e](https://github.com/andymai/brepjs/commit/1dfc62e0b954516e2326e4270d91df4bbe682073))

## [20.18.0](https://github.com/andymai/brepjs/compare/brepjs-v20.17.0...brepjs-v20.18.0) (2026-11-03)


### Features

* **topology:** build B-spline surfaces exactly from poles and knots (occt-wasm 5.15.0) ([#2603](https://github.com/andymai/brepjs/issues/2603)) ([4b69a24](https://github.com/andymai/brepjs/commit/4b69a2466626d4854bd20cf68120cb087a6acc6c))

## [20.17.0](https://github.com/andymai/brepjs/compare/brepjs-v20.16.0...brepjs-v20.17.0) (2026-11-02)


### Features

* **topology:** fill N-sided faces and lay edges on faces (occt-wasm 5.12.0) ([#2601](https://github.com/andymai/brepjs/issues/2601)) ([5703c49](https://github.com/andymai/brepjs/commit/5703c49f69fd98a0f3b068c94a1ca63cc37d30fe))

## [20.16.0](https://github.com/andymai/brepjs/compare/brepjs-v20.15.0...brepjs-v20.16.0) (2026-11-02)


### Features

* **mesh2solid:** add the /mesh-to-solid page as an undeployed app ([#2598](https://github.com/andymai/brepjs/issues/2598)) ([f740865](https://github.com/andymai/brepjs/commit/f740865c46b9d8a0dad083701d872ef6ea66e586))

## [20.15.0](https://github.com/andymai/brepjs/compare/brepjs-v20.14.0...brepjs-v20.15.0) (2026-11-02)


### Features

* **mesh2cad:** add tier 0 mesh-to-solid conversion ([#2587](https://github.com/andymai/brepjs/issues/2587)) ([65d352e](https://github.com/andymai/brepjs/commit/65d352ee3873c02c781015df9dd0abef4764815e))

## [20.14.0](https://github.com/andymai/brepjs/compare/brepjs-v20.13.6...brepjs-v20.14.0) (2026-10-30)


### Features

* **fillet:** let a fillet radius run to zero at one end of an edge ([#2575](https://github.com/andymai/brepjs/issues/2575)) ([8400cc5](https://github.com/andymai/brepjs/commit/8400cc566e3bef1271713405368ab75123d58cdc))

## [20.13.6](https://github.com/andymai/brepjs/compare/brepjs-v20.13.5...brepjs-v20.13.6) (2026-10-30)


### Bug Fixes

* **brepkit:** fillet along a radius law and twist a sweep on brepkit-wasm 4.6.9 ([#2573](https://github.com/andymai/brepjs/issues/2573)) ([ec163de](https://github.com/andymai/brepjs/commit/ec163deb127d5e9a48953679f3298c761b7246f0))

## [20.13.5](https://github.com/andymai/brepjs/compare/brepjs-v20.13.4...brepjs-v20.13.5) (2026-10-30)


### Bug Fixes

* **brepkit:** split a solid's pieces and project compounds on brepkit-wasm 4.6.7 ([#2571](https://github.com/andymai/brepjs/issues/2571)) ([61d4a7b](https://github.com/andymai/brepjs/commit/61d4a7be0059e17e172942a1425a1fc02447c411))

## [20.13.4](https://github.com/andymai/brepjs/compare/brepjs-v20.13.3...brepjs-v20.13.4) (2026-10-30)


### Bug Fixes

* **brepkit:** bound curved faces by their surface, not only their edges ([#2568](https://github.com/andymai/brepjs/issues/2568)) ([31fea5c](https://github.com/andymai/brepjs/commit/31fea5ccd4473acda346de08df0003ef0d751f9e))

## [20.13.3](https://github.com/andymai/brepjs/compare/brepjs-v20.13.2...brepjs-v20.13.3) (2026-10-30)


### Bug Fixes

* **types:** export ChamferDistAngleEdge and regenerate the playground types ([#2565](https://github.com/andymai/brepjs/issues/2565)) ([544cc7f](https://github.com/andymai/brepjs/commit/544cc7f04f9524bb1f05cbf189b19da60bbf3f22))

## [20.13.2](https://github.com/andymai/brepjs/compare/brepjs-v20.13.1...brepjs-v20.13.2) (2026-10-30)


### Bug Fixes

* **brepkit:** build the right shape or return unsupported where brepkit was silently wrong ([#2563](https://github.com/andymai/brepjs/issues/2563)) ([d4069b4](https://github.com/andymai/brepjs/commit/d4069b456391431fcd991556781961a98067febb))

## [20.13.1](https://github.com/andymai/brepjs/compare/brepjs-v20.13.0...brepjs-v20.13.1) (2026-10-30)


### Bug Fixes

* **io:** keep every part of a model through STEP, IGES, and STL ([#2560](https://github.com/andymai/brepjs/issues/2560)) ([b0beb86](https://github.com/andymai/brepjs/commit/b0beb86e1015198f79e1bf042b5d9df46cc07811))

## [20.13.0](https://github.com/andymai/brepjs/compare/brepjs-v20.12.15...brepjs-v20.13.0) (2026-10-30)


### Features

* **topology:** measure chamfers from a given face and keep their face history ([#2558](https://github.com/andymai/brepjs/issues/2558)) ([b084da9](https://github.com/andymai/brepjs/commit/b084da9be990573575f8f64a58941370be59c057))

## [20.12.15](https://github.com/andymai/brepjs/compare/brepjs-v20.12.14...brepjs-v20.12.15) (2026-10-30)


### Bug Fixes

* **types:** match public types to runtime and align kernel rotation units ([#2556](https://github.com/andymai/brepjs/issues/2556)) ([92e929c](https://github.com/andymai/brepjs/commit/92e929c52e59df887abde917f7cee74339dddd85))

## [20.12.14](https://github.com/andymai/brepjs/compare/brepjs-v20.12.13...brepjs-v20.12.14) (2026-10-30)


### Performance Improvements

* **io:** skip orientation repair for consistently wound meshes ([#2553](https://github.com/andymai/brepjs/issues/2553)) ([d59727f](https://github.com/andymai/brepjs/commit/d59727fe70d983b00545771bc357e5fbdf74f3ee))

## [20.12.13](https://github.com/andymai/brepjs/compare/brepjs-v20.12.12...brepjs-v20.12.13) (2026-10-30)


### Bug Fixes

* **brepkit:** return unsupported instead of averaging asymmetric chamfers ([#2536](https://github.com/andymai/brepjs/issues/2536)) ([c84fd5c](https://github.com/andymai/brepjs/commit/c84fd5cd31028b758485667f6d5b0308aad8bc4d))

## [20.12.12](https://github.com/andymai/brepjs/compare/brepjs-v20.12.11...brepjs-v20.12.12) (2026-10-30)


### Bug Fixes

* **topology:** copy pass-through boolean results and fix two measurements ([#2534](https://github.com/andymai/brepjs/issues/2534)) ([a82b545](https://github.com/andymai/brepjs/commit/a82b5458ba83e8ffb198a0bb4751e5c0febbd7af))

## [20.12.11](https://github.com/andymai/brepjs/compare/brepjs-v20.12.10...brepjs-v20.12.11) (2026-10-29)


### Bug Fixes

* **occt-wasm:** write the STEP schema exportSTEPConfigured asks for ([#2529](https://github.com/andymai/brepjs/issues/2529)) ([1923250](https://github.com/andymai/brepjs/commit/1923250f79a4ef41366d0fb50df0d1b93dc8ad41))

## [20.12.10](https://github.com/andymai/brepjs/compare/brepjs-v20.12.9...brepjs-v20.12.10) (2026-10-29)


### Bug Fixes

* **topology:** apply per-edge distance-angle chamfers from a callback ([4d1fa54](https://github.com/andymai/brepjs/commit/4d1fa54b0e242cd6338818f962dedd34223539c2))

## [20.12.9](https://github.com/andymai/brepjs/compare/brepjs-v20.12.8...brepjs-v20.12.9) (2026-10-29)


### Bug Fixes

* **occt-wasm:** apply per-edge fillets, draft planes, and STEP units ([c6d9a61](https://github.com/andymai/brepjs/commit/c6d9a61cfafb3fb81d5c89783eae8d062b3a5a15))

## [20.12.8](https://github.com/andymai/brepjs/compare/brepjs-v20.12.7...brepjs-v20.12.8) (2026-10-29)


### Bug Fixes

* **io:** import STL, OBJ, 3MF, and SVG as the shapes they describe ([5a4724a](https://github.com/andymai/brepjs/commit/5a4724a6618648d83cc41bf12d910894042bbf2e))

## [20.12.7](https://github.com/andymai/brepjs/compare/brepjs-v20.12.6...brepjs-v20.12.7) (2026-10-29)


### Bug Fixes

* **2d:** handle split edges, shared edges, and nesting in 2D booleans ([6c475ec](https://github.com/andymai/brepjs/commit/6c475ec322f90d7506199bf21ce6c2c7a3f1db66))

## [20.12.6](https://github.com/andymai/brepjs/compare/brepjs-v20.12.5...brepjs-v20.12.6) (2026-10-29)


### Bug Fixes

* **2d:** make offsets, reversal, bounds, and fits exact on occt-wasm ([4200b9e](https://github.com/andymai/brepjs/commit/4200b9e2f953a09623419453a4e77cb59fad27ae))

## [20.12.5](https://github.com/andymai/brepjs/compare/brepjs-v20.12.4...brepjs-v20.12.5) (2026-10-29)


### Bug Fixes

* **operations:** correct 3D modeling, measurement, and type bugs ([54bc0d7](https://github.com/andymai/brepjs/commit/54bc0d707dc825684a694dd05da9a45381cc1af0))

## [20.12.4](https://github.com/andymai/brepjs/compare/brepjs-v20.12.3...brepjs-v20.12.4) (2026-10-29)


### Bug Fixes

* **2d:** find crossings between arcs and other curves in 2D booleans ([69faf4f](https://github.com/andymai/brepjs/commit/69faf4f39d44624d7e11503588422fa52168285d))
* **sketching:** extrude and revolve holed sketches functionally ([f786525](https://github.com/andymai/brepjs/commit/f786525739fa20227ba3769b946fb597775ae637))

## [20.12.3](https://github.com/andymai/brepjs/compare/brepjs-v20.12.2...brepjs-v20.12.3) (2026-10-29)


### Bug Fixes

* **types:** keep the 3D dimension when querying a solid's faces ([0e72017](https://github.com/andymai/brepjs/commit/0e720170357212d787ae6e6fed833ec0b48289dd))

## [20.12.2](https://github.com/andymai/brepjs/compare/brepjs-v20.12.1...brepjs-v20.12.2) (2026-10-29)


### Bug Fixes

* **topology:** make shapeType work on every kernel and accept branded shapes ([c1a305b](https://github.com/andymai/brepjs/commit/c1a305b63b803bef6ea2708ddb5a9e8500039629))

## [20.12.1](https://github.com/andymai/brepjs/compare/brepjs-v20.12.0...brepjs-v20.12.1) (2026-10-29)


### Bug Fixes

* **types:** give finder callbacks the edge and face finder types ([8df3f3b](https://github.com/andymai/brepjs/commit/8df3f3b52ced9afe3669750ddd905d23a2168f8c))

## [20.12.0](https://github.com/andymai/brepjs/compare/brepjs-v20.11.3...brepjs-v20.12.0) (2026-10-28)


### Features

* **text:** add setFallbackFont; brep engraves text without a font file ([#2480](https://github.com/andymai/brepjs/issues/2480)) ([cf05f21](https://github.com/andymai/brepjs/commit/cf05f2190741aac5bf7b737ee7f62a675b4b63af))

## [20.11.3](https://github.com/andymai/brepjs/compare/brepjs-v20.11.2...brepjs-v20.11.3) (2026-10-28)


### Bug Fixes

* **api:** return INVALID_EDGE_SELECTION when fillet/chamfer args are swapped ([#2479](https://github.com/andymai/brepjs/issues/2479)) ([5547be6](https://github.com/andymai/brepjs/commit/5547be6c80e4e28a2029256d483996b45ea415fc))

## [20.11.2](https://github.com/andymai/brepjs/compare/brepjs-v20.11.1...brepjs-v20.11.2) (2026-10-28)


### Bug Fixes

* **occtwasm:** draw meshEdges lines from the face mesh ([#2475](https://github.com/andymai/brepjs/issues/2475)) ([f731fe0](https://github.com/andymai/brepjs/commit/f731fe0f5968e3a82b8c713f76de76de3ab8461a))

## [20.11.1](https://github.com/andymai/brepjs/compare/brepjs-v20.11.0...brepjs-v20.11.1) (2026-10-27)


### Bug Fixes

* **io:** write R12 polylines and read polylines back from DXF ([#2470](https://github.com/andymai/brepjs/issues/2470)) ([a743c4f](https://github.com/andymai/brepjs/commit/a743c4f3aa65ba58073c43a3840f411be2ac1863))

## [20.11.0](https://github.com/andymai/brepjs/compare/brepjs-v20.10.3...brepjs-v20.11.0) (2026-10-25)


### Features

* **deps:** bump the actions-minor-patch group with 3 updates ([#2438](https://github.com/andymai/brepjs/issues/2438)) ([9223438](https://github.com/andymai/brepjs/commit/9223438c5a74bcf3df7f35ad1ca709b579ef3ee9))

## [20.10.3](https://github.com/andymai/brepjs/compare/brepjs-v20.10.2...brepjs-v20.10.3) (2026-10-24)


### Bug Fixes

* **quick:** keep the brepjs/quick auto-init in bundled builds ([#2435](https://github.com/andymai/brepjs/issues/2435)) ([520627f](https://github.com/andymai/brepjs/commit/520627f668d5a98081e42499454aac68d529ae06))

## [20.10.2](https://github.com/andymai/brepjs/compare/brepjs-v20.10.1...brepjs-v20.10.2) (2026-10-24)


### Bug Fixes

* **kernel:** stop webpack stubbing out the optional backend import ([#2433](https://github.com/andymai/brepjs/issues/2433)) ([d93e868](https://github.com/andymai/brepjs/commit/d93e86822304f347c5b0cd99212a9393a40c2396))

## [20.10.1](https://github.com/andymai/brepjs/compare/brepjs-v20.10.0...brepjs-v20.10.1) (2026-10-24)


### Bug Fixes

* **occt-wasm:** honour xDir on ellipses and elliptical arcs ([#2431](https://github.com/andymai/brepjs/issues/2431)) ([6bcf068](https://github.com/andymai/brepjs/commit/6bcf068e68f37285aca41f594c00a409463e6bb3))

## [20.10.0](https://github.com/andymai/brepjs/compare/brepjs-v20.9.0...brepjs-v20.10.0) (2026-10-24)


### Features

* **modifiers:** name the edges a fillet or chamfer failed on ([#2429](https://github.com/andymai/brepjs/issues/2429)) ([6823489](https://github.com/andymai/brepjs/commit/68234893bac022ff170cfdcfbc55968ecbf473fc))

## [20.9.0](https://github.com/andymai/brepjs/compare/brepjs-v20.8.0...brepjs-v20.9.0) (2026-10-23)


### Features

* **modifiers:** add removeFaces to delete faces and close the gap ([#2426](https://github.com/andymai/brepjs/issues/2426)) ([a8aabda](https://github.com/andymai/brepjs/commit/a8aabda0d41297787c7497b3ba72285f429372e2))

## [20.8.0](https://github.com/andymai/brepjs/compare/brepjs-v20.7.0...brepjs-v20.8.0) (2026-10-23)


### Features

* **deps-dev:** bump undici from 8.11.2 to 8.12.3 ([#2420](https://github.com/andymai/brepjs/issues/2420)) ([d304cc3](https://github.com/andymai/brepjs/commit/d304cc39fca84a8737d124c62735627063961cff))

## [20.7.0](https://github.com/andymai/brepjs/compare/brepjs-v20.6.0...brepjs-v20.7.0) (2026-10-23)


### Features

* **deps:** bump fast-uri from 3.1.8 to 3.1.9 ([#2417](https://github.com/andymai/brepjs/issues/2417)) ([03e2ee6](https://github.com/andymai/brepjs/commit/03e2ee682b5a491ff1b0bb99e1fce9011604df7e))


### Bug Fixes

* **modifiers:** reject shell and offset results that are not usable solids ([#2412](https://github.com/andymai/brepjs/issues/2412)) ([7b65eb1](https://github.com/andymai/brepjs/commit/7b65eb182acbfed39f8820dd99bd76affff89bcc))

## [20.6.0](https://github.com/andymai/brepjs/compare/brepjs-v20.5.0...brepjs-v20.6.0) (2026-10-23)


### Features

* **deps-dev:** bump vite from 8.3.4 to 8.3.5 ([#2410](https://github.com/andymai/brepjs/issues/2410)) ([ce33b7b](https://github.com/andymai/brepjs/commit/ce33b7b39a4b82fdad5a70d93ecbd7e1de60db75))
* **deps:** bump actions/setup-node from 7.0.0 to 7.1.0 in the actions-minor-patch group ([#2405](https://github.com/andymai/brepjs/issues/2405)) ([28b866b](https://github.com/andymai/brepjs/commit/28b866b4ca8aae4092e21de89fc166a23efa54d8))
* **deps:** bump dompurify from 3.4.16 to 3.4.17 ([#2407](https://github.com/andymai/brepjs/issues/2407)) ([8cb2c0d](https://github.com/andymai/brepjs/commit/8cb2c0d3682d89af67422a0437764ac4584f5a78))
* **deps:** bump ip-address from 10.7.3 to 10.7.4 ([#2411](https://github.com/andymai/brepjs/issues/2411)) ([1572e33](https://github.com/andymai/brepjs/commit/1572e33e29f05214b8453a7f534c3316ff52f490))
* **deps:** bump markdown-it from 14.3.2 to 14.3.3 ([#2408](https://github.com/andymai/brepjs/issues/2408)) ([09dbb35](https://github.com/andymai/brepjs/commit/09dbb351c58b9dfceca321b35a5790c016586851))
* **deps:** bump the minor-and-patch group with 17 updates ([#2406](https://github.com/andymai/brepjs/issues/2406)) ([20a73d6](https://github.com/andymai/brepjs/commit/20a73d64c84fc90f1fd42490fd356d614e91c7bc))


### Bug Fixes

* **occt-wasm:** release distance witness vertices ([#2413](https://github.com/andymai/brepjs/issues/2413)) ([e50d673](https://github.com/andymai/brepjs/commit/e50d67391fc47a025b7c00a9c28909ae960e25a6))

## [20.5.0](https://github.com/andymai/brepjs/compare/brepjs-v20.4.0...brepjs-v20.5.0) (2026-10-11)


### Features

* **kernel:** bump brepkit-wasm to 4.0.62 ([#2402](https://github.com/andymai/brepjs/issues/2402)) ([937f4f6](https://github.com/andymai/brepjs/commit/937f4f659cc7f7a1fb035b5094a5a857e21298a8))

## [20.4.0](https://github.com/andymai/brepjs/compare/brepjs-v20.3.0...brepjs-v20.4.0) (2026-10-09)


### Features

* **shaperef:** semantic face roles for extrusions ([#2398](https://github.com/andymai/brepjs/issues/2398)) ([56e0743](https://github.com/andymai/brepjs/commit/56e0743952a24b554dc1d635eb4955b0928813ce))

## [20.3.0](https://github.com/andymai/brepjs/compare/brepjs-v20.2.0...brepjs-v20.3.0) (2026-10-08)


### Features

* **measurement:** add principalBoundingBox on the principal axes of inertia ([#2393](https://github.com/andymai/brepjs/issues/2393)) ([fb86710](https://github.com/andymai/brepjs/commit/fb867101d136292f5c31ed456ef2fa36c8d4885a))

## [20.2.0](https://github.com/andymai/brepjs/compare/brepjs-v20.1.5...brepjs-v20.2.0) (2026-10-08)


### Features

* **csg:** add an Extension IR kind for caller-defined operations ([#2394](https://github.com/andymai/brepjs/issues/2394)) ([cba518a](https://github.com/andymai/brepjs/commit/cba518a7a01b45b2c747303e503de5e269f4b50a))

## [20.1.5](https://github.com/andymai/brepjs/compare/brepjs-v20.1.4...brepjs-v20.1.5) (2026-10-08)


### Bug Fixes

* **brepkit:** lift a sketched Bezier from its own poles ([#2390](https://github.com/andymai/brepjs/issues/2390)) ([da54f7e](https://github.com/andymai/brepjs/commit/da54f7eb686ba38125f80d4edc3275f6d59614aa))

## [20.1.4](https://github.com/andymai/brepjs/compare/brepjs-v20.1.3...brepjs-v20.1.4) (2026-10-06)


### Bug Fixes

* **kernel:** read a JS-side compound's solids in brepkit booleans ([#2384](https://github.com/andymai/brepjs/issues/2384)) ([f98b4d5](https://github.com/andymai/brepjs/commit/f98b4d5ba682ce3431b22b5b5bd0d3a1b25c6c4d))

## [20.1.3](https://github.com/andymai/brepjs/compare/brepjs-v20.1.2...brepjs-v20.1.3) (2026-10-06)


### Bug Fixes

* **kernel:** keep one copy of each output when chaining a compound boolean's evolution ([#2379](https://github.com/andymai/brepjs/issues/2379)) ([f1c172e](https://github.com/andymai/brepjs/commit/f1c172ebdcfd3f2bb902dcde31d9f345e5ae575b))

## [20.1.2](https://github.com/andymai/brepjs/compare/brepjs-v20.1.1...brepjs-v20.1.2) (2026-10-03)


### Performance Improvements

* **occt-wasm:** keep a compound of disjoint solids as one boolean operand ([#2371](https://github.com/andymai/brepjs/issues/2371)) ([f2a6de4](https://github.com/andymai/brepjs/commit/f2a6de4bc8fee97c727fe47edfec8745f88632f0))

## [20.1.1](https://github.com/andymai/brepjs/compare/brepjs-v20.1.0...brepjs-v20.1.1) (2026-10-03)


### Bug Fixes

* **patterns:** union overlapping pattern copies correctly ([#2368](https://github.com/andymai/brepjs/issues/2368)) ([38ee72b](https://github.com/andymai/brepjs/commit/38ee72b2137935f1f942f80faf3ca76837562a23))

## [20.1.0](https://github.com/andymai/brepjs/compare/brepjs-v20.0.1...brepjs-v20.1.0) (2026-10-03)


### Features

* **occt-wasm:** honour boolean options and track n-way history via booleanOp ([#2366](https://github.com/andymai/brepjs/issues/2366)) ([45ccabe](https://github.com/andymai/brepjs/commit/45ccabef16e47a49981d0d70713f186b5c4a2be1))

## [20.0.1](https://github.com/andymai/brepjs/compare/brepjs-v20.0.0...brepjs-v20.0.1) (2026-10-03)


### Performance Improvements

* **occt:** build two-operand booleans once on opencascade.js ([#2358](https://github.com/andymai/brepjs/issues/2358)) ([fdabd7f](https://github.com/andymai/brepjs/commit/fdabd7fbb40ec71bb8dce8a7ee6cb548dce76e83))

## [20.0.0](https://github.com/andymai/brepjs/compare/brepjs-v19.0.5...brepjs-v20.0.0) (2026-09-21)

This version contains no changes to `brepjs`. The major bump came from a release attribution error: [#2328](https://github.com/andymai/brepjs/issues/2328) changed `brepjs-bim` (shipped as brepjs-bim 0.24.2) and no source file of `brepjs`, but its pull request still listed root test files from a stacked prerequisite, so release-please credited its breaking marker to the root package. [#2333](https://github.com/andymai/brepjs/issues/2333) excludes `tests/` from the root release train. Upgrading from 19.x needs no code changes.

## [19.0.5](https://github.com/andymai/brepjs/compare/brepjs-v19.0.4...brepjs-v19.0.5) (2026-09-17)


### Bug Fixes

* **core:** release native results when casting or placement fails ([#2318](https://github.com/andymai/brepjs/issues/2318)) ([68b35bd](https://github.com/andymai/brepjs/commit/68b35bda3cdf54236c45836c803896026020be95))

## [19.0.4](https://github.com/andymai/brepjs/compare/brepjs-v19.0.3...brepjs-v19.0.4) (2026-09-14)


### Bug Fixes

* **brepkit:** keep conics exact under similarity transforms and mesh nested compounds ([#2314](https://github.com/andymai/brepjs/issues/2314)) ([8e82dac](https://github.com/andymai/brepjs/commit/8e82dac6e7d5e30d09bb5117e40ee41fe518f00e))

## [19.0.3](https://github.com/andymai/brepjs/compare/brepjs-v19.0.2...brepjs-v19.0.3) (2026-09-11)


### Bug Fixes

* **cad:** read the packed tarball name on npm 12 ([#2308](https://github.com/andymai/brepjs/issues/2308)) ([9764e11](https://github.com/andymai/brepjs/commit/9764e11eb058c75b8510d54b21f48d3e35d4bde8))

## [19.0.2](https://github.com/andymai/brepjs/compare/brepjs-v19.0.1...brepjs-v19.0.2) (2026-09-11)


### Bug Fixes

* **deps:** accept occt-wasm v5 in the peer range ([#2304](https://github.com/andymai/brepjs/issues/2304)) ([6fd4c50](https://github.com/andymai/brepjs/commit/6fd4c509aaef7e5af2811a8cf388feebdbd60106))

## [19.0.1](https://github.com/andymai/brepjs/compare/brepjs-v19.0.0...brepjs-v19.0.1) (2026-09-03)


### Bug Fixes

* **create-brepjs:** track brepjs 19 in the scaffold template ([#2289](https://github.com/andymai/brepjs/issues/2289)) ([66010dd](https://github.com/andymai/brepjs/commit/66010ddfd4c548c035a9bfbb59d8c64b958abb0d))

## [19.0.0](https://github.com/andymai/brepjs/compare/brepjs-v18.164.3...brepjs-v19.0.0) (2026-09-03)


### ⚠ BREAKING CHANGES

* **bim:** preserve authoritative exact Product Bodies ([#2286](https://github.com/andymai/brepjs/issues/2286))

### Bug Fixes

* **bim:** preserve authoritative exact Product Bodies ([#2286](https://github.com/andymai/brepjs/issues/2286)) ([15871a0](https://github.com/andymai/brepjs/commit/15871a0bcb0f7665593196329b8114f3228abe15))

## [18.164.3](https://github.com/andymai/brepjs/compare/brepjs-v18.164.2...brepjs-v18.164.3) (2026-09-03)


### Bug Fixes

* **transform:** keep rounded rotations on the rigid path in applyMatrix ([#2284](https://github.com/andymai/brepjs/issues/2284)) ([ee3b287](https://github.com/andymai/brepjs/commit/ee3b287fd3c79facfc3568626aba92c21ab8193d))

## [18.164.2](https://github.com/andymai/brepjs/compare/brepjs-v18.164.1...brepjs-v18.164.2) (2026-09-02)


### Bug Fixes

* **bim:** import every Product Body representation item ([#2278](https://github.com/andymai/brepjs/issues/2278)) ([747c69b](https://github.com/andymai/brepjs/commit/747c69b8a115126c728a58e68aaa0abb9a9aedf7))

## [18.164.1](https://github.com/andymai/brepjs/compare/brepjs-v18.164.0...brepjs-v18.164.1) (2026-09-02)


### Bug Fixes

* **bim:** keep element placement through the IFC round trip ([#2273](https://github.com/andymai/brepjs/issues/2273)) ([141d919](https://github.com/andymai/brepjs/commit/141d919d6542547db6168dc2f876622b9cb6161d))

## [18.164.0](https://github.com/andymai/brepjs/compare/brepjs-v18.163.0...brepjs-v18.164.0) (2026-08-28)


### Features

* **bim:** fold tRotate into IFC placement for typed products and civil nodes ([#2260](https://github.com/andymai/brepjs/issues/2260)) ([a705ab3](https://github.com/andymai/brepjs/commit/a705ab3bbdb6d278f9e73bd23d488bcd08fffb9a))

## [18.163.0](https://github.com/andymai/brepjs/compare/brepjs-v18.162.0...brepjs-v18.163.0) (2026-08-27)


### Features

* **bim:** add civil semantics and bridge projection ([#2253](https://github.com/andymai/brepjs/issues/2253)) ([3824bc6](https://github.com/andymai/brepjs/commit/3824bc6f2fa0e90616f60b92c777d3acd4652b07))

## [18.162.0](https://github.com/andymai/brepjs/compare/brepjs-v18.161.3...brepjs-v18.162.0) (2026-08-26)


### Features

* **playground:** per-example og cards and unfurl meta ([#2249](https://github.com/andymai/brepjs/issues/2249)) ([8ea7201](https://github.com/andymai/brepjs/commit/8ea7201d4b2226dee511e73c1ad133821e51c7af))

## [18.161.3](https://github.com/andymai/brepjs/compare/brepjs-v18.161.2...brepjs-v18.161.3) (2026-08-26)


### Bug Fixes

* playground example permalinks 404 on vercel ([#2250](https://github.com/andymai/brepjs/issues/2250)) ([f5df1c7](https://github.com/andymai/brepjs/commit/f5df1c798c2634d3ae7fdc81ce05036765593c81))

## [18.161.2](https://github.com/andymai/brepjs/compare/brepjs-v18.161.1...brepjs-v18.161.2) (2026-08-26)


### Bug Fixes

* **ci:** stop executing workflow_run head_sha in docs deploy ([#2245](https://github.com/andymai/brepjs/issues/2245)) ([0a03772](https://github.com/andymai/brepjs/commit/0a03772f8b640ac44aaf639604c4b29e893d65ba))

## [18.161.1](https://github.com/andymai/brepjs/compare/brepjs-v18.161.0...brepjs-v18.161.1) (2026-08-26)


### Bug Fixes

* **brepjs-cad:** quality pass over the preview/loader/3dm/scaffold delta ([#2243](https://github.com/andymai/brepjs/issues/2243)) ([b6ae66e](https://github.com/andymai/brepjs/commit/b6ae66e6a1c4175bfd13846b382972e1d7356adc))

## [18.161.0](https://github.com/andymai/brepjs/compare/brepjs-v18.160.0...brepjs-v18.161.0) (2026-08-26)


### Features

* **brepjs-cad:** brep export --3dm — element-aware Rhino export ([#2236](https://github.com/andymai/brepjs/issues/2236)) ([91b0235](https://github.com/andymai/brepjs/commit/91b02355d9ba005f69dd4c72002a946600179398))

## [18.160.0](https://github.com/andymai/brepjs/compare/brepjs-v18.159.0...brepjs-v18.160.0) (2026-08-26)


### Features

* **create-brepjs:** tsx template with preview, ifc export, tests, and agent docs ([#2237](https://github.com/andymai/brepjs/issues/2237)) ([76ea555](https://github.com/andymai/brepjs/commit/76ea5556bd91dab80430f610e02d78028d20a8fe))

## [18.159.0](https://github.com/andymai/brepjs/compare/brepjs-v18.158.0...brepjs-v18.159.0) (2026-08-26)


### Features

* **brepjs-bim:** route footing, pile, railing, ramp, covering, curtain wall, and space through familiesToBim ([#2232](https://github.com/andymai/brepjs/issues/2232)) ([1971005](https://github.com/andymai/brepjs/commit/1971005db46e51d37f7a688de4872b9334fb56d3))

## [18.158.0](https://github.com/andymai/brepjs/compare/brepjs-v18.157.0...brepjs-v18.158.0) (2026-08-26)


### Features

* **brepjs-cad:** transpiling loader for multi-file TS/TSX projects + working watch ([#2228](https://github.com/andymai/brepjs/issues/2228)) ([980ead6](https://github.com/andymai/brepjs/commit/980ead6508867c31fcec1fd06a683f03bacb1e6f))

## [18.157.0](https://github.com/andymai/brepjs/compare/brepjs-v18.156.0...brepjs-v18.157.0) (2026-08-22)


### Features

* **families:** route BIM export on a declared archetype, not the family name ([#2222](https://github.com/andymai/brepjs/issues/2222)) ([53c90ae](https://github.com/andymai/brepjs/commit/53c90aef092ad24d11483fc2fbbff99b0e8eb285))

## [18.156.0](https://github.com/andymai/brepjs/compare/brepjs-v18.155.0...brepjs-v18.156.0) (2026-08-22)


### Features

* **topology:** scale-relative default mesh deflection on the eager path ([#2219](https://github.com/andymai/brepjs/issues/2219)) ([c4a52f8](https://github.com/andymai/brepjs/commit/c4a52f8ad26769d9b8803c981466375ebe3a9302))

## [18.155.0](https://github.com/andymai/brepjs/compare/brepjs-v18.154.0...brepjs-v18.155.0) (2026-08-22)


### Features

* **csg:** preserve DAG sharing in toJSON via a $ref defs table ([#2216](https://github.com/andymai/brepjs/issues/2216)) ([9e49d41](https://github.com/andymai/brepjs/commit/9e49d4123ce879533f1b58c4f2904c497e78132a))

## [18.154.0](https://github.com/andymai/brepjs/compare/brepjs-v18.153.0...brepjs-v18.154.0) (2026-08-22)


### Features

* **bim:** proxy escape hatch for unrouted families geometry ([#2212](https://github.com/andymai/brepjs/issues/2212)) ([2b45e72](https://github.com/andymai/brepjs/commit/2b45e72e9179c6ca1c82236dbff277d490baf995))

## [18.153.0](https://github.com/andymai/brepjs/compare/brepjs-v18.152.3...brepjs-v18.153.0) (2026-08-22)


### Features

* **families:** typed JSX intrinsics and a compiled-path gate ([#2207](https://github.com/andymai/brepjs/issues/2207)) ([27fd27d](https://github.com/andymai/brepjs/commit/27fd27d0860982edf701d1f0fbbe72b6f89f634b))

## [18.152.3](https://github.com/andymai/brepjs/compare/brepjs-v18.152.2...brepjs-v18.152.3) (2026-08-21)


### Bug Fixes

* **create-brepjs:** ship a scaffold that installs and runs ([#2186](https://github.com/andymai/brepjs/issues/2186)) ([8f12774](https://github.com/andymai/brepjs/commit/8f12774e137a91dec699c4ee18fa971b1ef60ddc))

## [18.152.2](https://github.com/andymai/brepjs/compare/brepjs-v18.152.1...brepjs-v18.152.2) (2026-08-21)


### Bug Fixes

* **voxel:** adopt as_chunks over chunks_exact for constant chunk sizes ([#2198](https://github.com/andymai/brepjs/issues/2198)) ([26647f2](https://github.com/andymai/brepjs/commit/26647f29b0ec27e994fb3794462fc98db95e0ffe))

## [18.152.1](https://github.com/andymai/brepjs/compare/brepjs-v18.152.0...brepjs-v18.152.1) (2026-08-21)


### Bug Fixes

* **families:** give the dome roof a true hemispherical cap ([#2202](https://github.com/andymai/brepjs/issues/2202)) ([0841379](https://github.com/andymai/brepjs/commit/0841379ef59a139f499ae1721c5e46b8f4d76a6b))

## [18.152.0](https://github.com/andymai/brepjs/compare/brepjs-v18.151.2...brepjs-v18.152.0) (2026-08-21)


### Features

* **families:** structural composition — children, hierarchical transforms, rotation ([#2196](https://github.com/andymai/brepjs/issues/2196)) ([f0659e6](https://github.com/andymai/brepjs/commit/f0659e6aaa2d06778eb738f38d525a9fb6c454a3))


### Bug Fixes

* **csg:** linear DAG walks + registry pinned to the installed release ([#2197](https://github.com/andymai/brepjs/issues/2197)) ([4783cbd](https://github.com/andymai/brepjs/commit/4783cbd4dcb04f3c806478885cda0e6f2cae6caa))

## [18.151.2](https://github.com/andymai/brepjs/compare/brepjs-v18.151.1...brepjs-v18.151.2) (2026-08-21)


### Bug Fixes

* **csg:** scale the default mesh deflection with model size ([#2187](https://github.com/andymai/brepjs/issues/2187)) ([461da5e](https://github.com/andymai/brepjs/commit/461da5eb586d0eb1ad3a99088875737012d48bfe))

## [18.151.1](https://github.com/andymai/brepjs/compare/brepjs-v18.151.0...brepjs-v18.151.1) (2026-08-21)


### Bug Fixes

* **bim:** return proxy solids from placedSolids ([#2180](https://github.com/andymai/brepjs/issues/2180)) ([e289cc8](https://github.com/andymai/brepjs/commit/e289cc821d96cb0ff156d505ff7095916d5527b2))

## [18.151.0](https://github.com/andymai/brepjs/compare/brepjs-v18.150.2...brepjs-v18.151.0) (2026-08-21)


### Features

* **playground:** add bim-professional examples, fix placedSolids gaps ([#2177](https://github.com/andymai/brepjs/issues/2177)) ([dbebf82](https://github.com/andymai/brepjs/commit/dbebf82889a428c6ca3883d08be0638e68192e53))

## [18.150.2](https://github.com/andymai/brepjs/compare/brepjs-v18.150.1...brepjs-v18.150.2) (2026-08-21)


### Bug Fixes

* **playground:** correct bim placement defects and cover the mapped catalog ([#2171](https://github.com/andymai/brepjs/issues/2171)) ([9da38fd](https://github.com/andymai/brepjs/commit/9da38fde50f5a884e4d633df5adbee44be197358))

## [18.150.1](https://github.com/andymai/brepjs/compare/brepjs-v18.150.0...brepjs-v18.150.1) (2026-08-19)


### Bug Fixes

* **2d:** geometric ellipse arc flags and honored ellipse-arc trims ([#2168](https://github.com/andymai/brepjs/issues/2168)) ([4bc2b77](https://github.com/andymai/brepjs/commit/4bc2b7738402a3d29f26f66201b23a9a34da4c1d))

## [18.150.0](https://github.com/andymai/brepjs/compare/brepjs-v18.149.0...brepjs-v18.150.0) (2026-08-19)


### Features

* **playground:** families example category with runtime and editor wiring ([#2163](https://github.com/andymai/brepjs/issues/2163)) ([bb31d59](https://github.com/andymai/brepjs/commit/bb31d59449f68d8e5f6caba471344fa863af1d5e))

## [18.149.0](https://github.com/andymai/brepjs/compare/brepjs-v18.148.1...brepjs-v18.149.0) (2026-08-18)


### Features

* **bim:** run the complete official validation rule catalog locally ([#2160](https://github.com/andymai/brepjs/issues/2160)) ([311209c](https://github.com/andymai/brepjs/commit/311209cfae7d0fa61e5873f06e2d8e14a8b040a8))

## [18.148.1](https://github.com/andymai/brepjs/compare/brepjs-v18.148.0...brepjs-v18.148.1) (2026-08-18)


### Bug Fixes

* **bim:** clear the gherkin-layer findings and gate them locally ([#2157](https://github.com/andymai/brepjs/issues/2157)) ([35b51c2](https://github.com/andymai/brepjs/commit/35b51c2926d4ee121ea759d8316fd5122f531fb3))

## [18.148.0](https://github.com/andymai/brepjs/compare/brepjs-v18.147.2...brepjs-v18.148.0) (2026-08-18)


### Features

* **bim:** ids checker passes the full official conformance suite ([#2152](https://github.com/andymai/brepjs/issues/2152)) ([468a6d3](https://github.com/andymai/brepjs/commit/468a6d39727cb259e894b75cfdb432fb3ed325f0))

## [18.147.2](https://github.com/andymai/brepjs/compare/brepjs-v18.147.1...brepjs-v18.147.2) (2026-08-18)


### Bug Fixes

* **bim:** sweep the buildingsmart semantic findings, gate them locally ([#2151](https://github.com/andymai/brepjs/issues/2151)) ([0e54661](https://github.com/andymai/brepjs/commit/0e5466118207de654fb80c6342bb13610f69743b))

## [18.147.1](https://github.com/andymai/brepjs/compare/brepjs-v18.147.0...brepjs-v18.147.1) (2026-08-18)


### Bug Fixes

* **bim:** normalize bare scientific reals to valid step tokens ([#2148](https://github.com/andymai/brepjs/issues/2148)) ([bcb5570](https://github.com/andymai/brepjs/commit/bcb557049ba9be82c92bce7c4b864150f01e9857))

## [18.147.0](https://github.com/andymai/brepjs/compare/brepjs-v18.146.0...brepjs-v18.147.0) (2026-08-18)


### Features

* **bim:** spatial and group adds return Result like the rest of the api ([#2145](https://github.com/andymai/brepjs/issues/2145)) ([d895092](https://github.com/andymai/brepjs/commit/d895092d62756a2ef1784b24564a5a07fcfc6ae0))

## [18.146.0](https://github.com/andymai/brepjs/compare/brepjs-v18.145.0...brepjs-v18.146.0) (2026-08-18)


### Features

* **bim:** accept stable identity keys on every element-minting method ([#2140](https://github.com/andymai/brepjs/issues/2140)) ([32a2c15](https://github.com/andymai/brepjs/commit/32a2c1520a1634bab6af3bb1c1fb0b1e33365dfe))

## [18.145.0](https://github.com/andymai/brepjs/compare/brepjs-v18.144.0...brepjs-v18.145.0) (2026-08-18)


### Features

* **families:** stair mapping with per-flight placement and honest assembly ids ([#2136](https://github.com/andymai/brepjs/issues/2136)) ([bdb2c79](https://github.com/andymai/brepjs/commit/bdb2c79744884e55b2a1554156b443fa8333b53c))

## [18.144.0](https://github.com/andymai/brepjs/compare/brepjs-v18.143.0...brepjs-v18.144.0) (2026-08-18)


### Features

* **families:** roof mapping with shaped geometry, profile-bridge hardening ([#2129](https://github.com/andymai/brepjs/issues/2129)) ([4306fb1](https://github.com/andymai/brepjs/commit/4306fb1358d79ce6fb69463fa634ec5d5e470bc4))

## [18.143.0](https://github.com/andymai/brepjs/compare/brepjs-v18.142.0...brepjs-v18.143.0) (2026-08-18)


### Features

* **families:** beam mapping and the profile bridge for columns and beams ([#2125](https://github.com/andymai/brepjs/issues/2125)) ([705bbbb](https://github.com/andymai/brepjs/commit/705bbbb44baba0b468076e6c8e9897d411cbfb95))

## [18.142.0](https://github.com/andymai/brepjs/compare/brepjs-v18.141.0...brepjs-v18.142.0) (2026-08-18)


### Features

* **families:** map circular columns onto IfcColumn through the adapter ([#2121](https://github.com/andymai/brepjs/issues/2121)) ([c8fc51e](https://github.com/andymai/brepjs/commit/c8fc51eaab8b07bdf4c048c63fd3a313d757b2e0))

## [18.141.0](https://github.com/andymai/brepjs/compare/brepjs-v18.140.2...brepjs-v18.141.0) (2026-08-18)


### Features

* **families:** ship built dist with type declarations ([#2116](https://github.com/andymai/brepjs/issues/2116)) ([7f75bff](https://github.com/andymai/brepjs/commit/7f75bffe9778ab2eabb4f1d679b5d538d0fc00dd))

## [18.140.2](https://github.com/andymai/brepjs/compare/brepjs-v18.140.1...brepjs-v18.140.2) (2026-08-18)


### Bug Fixes

* **release:** remove node-workspace re-pinning and widen the bim pin ([#2113](https://github.com/andymai/brepjs/issues/2113)) ([858cb16](https://github.com/andymai/brepjs/commit/858cb165c6dcfe73cd545f3b81d8e27b5b3ee2ae))

## [18.140.1](https://github.com/andymai/brepjs/compare/brepjs-v18.140.0...brepjs-v18.140.1) (2026-08-18)


### Bug Fixes

* **sheetmetal:** drop the unused brepjs-opencascade devdep ([#2108](https://github.com/andymai/brepjs/issues/2108)) ([6240ab3](https://github.com/andymai/brepjs/commit/6240ab34e158c6058f19034e542155c5d76cedff))

## [18.140.0](https://github.com/andymai/brepjs/compare/brepjs-v18.139.0...brepjs-v18.140.0) (2026-08-18)


### Features

* **families:** add cylinder and geometry intrinsics ([#2102](https://github.com/andymai/brepjs/issues/2102)) ([cce2446](https://github.com/andymai/brepjs/commit/cce24469420efdbcd1a0642471c9f8af01c493c9))

## [18.139.0](https://github.com/andymai/brepjs/compare/brepjs-v18.138.0...brepjs-v18.139.0) (2026-08-18)


### Features

* **ci:** autopublish brepjs-families and create-brepjs via release-please ([#2092](https://github.com/andymai/brepjs/issues/2092)) ([bb14046](https://github.com/andymai/brepjs/commit/bb140464333211d654e771a6dee9d5bbf5613395))
* **cli:** add brepjs add and diff for copy-in family distribution ([#2084](https://github.com/andymai/brepjs/issues/2084)) ([a0b78a8](https://github.com/andymai/brepjs/commit/a0b78a8222db82eab4ade8261d77b0e4b8479339))

## [18.138.0](https://github.com/andymai/brepjs/compare/brepjs-v18.137.0...brepjs-v18.138.0) (2026-08-18)


### Features

* **cli:** add the create-brepjs project scaffold ([#2085](https://github.com/andymai/brepjs/issues/2085)) ([33aff89](https://github.com/andymai/brepjs/commit/33aff89591e244ae028050bd2ca83621bec446e2))

## [18.137.0](https://github.com/andymai/brepjs/compare/brepjs-v18.136.0...brepjs-v18.137.0) (2026-08-17)


### Features

* **families:** add the starter registry with manifest and version markers ([#2080](https://github.com/andymai/brepjs/issues/2080)) ([59a0c8d](https://github.com/andymai/brepjs/commit/59a0c8d90c3f0be149305da54ad2cb718db2b899))

## [18.136.0](https://github.com/andymai/brepjs/compare/brepjs-v18.135.0...brepjs-v18.136.0) (2026-08-17)


### Features

* **bim:** add the declarative families sample building with IfcOpenShell gate ([#2079](https://github.com/andymai/brepjs/issues/2079)) ([f54dd42](https://github.com/andymai/brepjs/commit/f54dd42ed4838d500738ae2a67cd7cb7a8e3a8f5))

## [18.135.0](https://github.com/andymai/brepjs/compare/brepjs-v18.134.0...brepjs-v18.135.0) (2026-08-17)


### Features

* **csg:** add the shell node with serializable face refs ([#2069](https://github.com/andymai/brepjs/issues/2069)) ([ba15ff0](https://github.com/andymai/brepjs/commit/ba15ff00b94dad7c36739cc9447fddda11d7a050))
* **families:** validate props with zod and require keys for identity ([#2074](https://github.com/andymai/brepjs/issues/2074)) ([205f924](https://github.com/andymai/brepjs/commit/205f924d26aee340b9f9b790b80834f680476c9e))

## [18.134.0](https://github.com/andymai/brepjs/compare/brepjs-v18.133.0...brepjs-v18.134.0) (2026-08-17)


### Features

* **bim:** map families openings onto doors, windows, and IfcRelVoids ([#2067](https://github.com/andymai/brepjs/issues/2067)) ([cfe2f76](https://github.com/andymai/brepjs/commit/cfe2f767517b18094bbe0e43671c83a0583b3561))
* **families:** make meshes the primary evaluateModel output ([#2068](https://github.com/andymai/brepjs/issues/2068)) ([24f826a](https://github.com/andymai/brepjs/commit/24f826afa30e5cc86fd5ab36ac1523cee3bfb0e3))

## [18.133.0](https://github.com/andymai/brepjs/compare/brepjs-v18.132.0...brepjs-v18.133.0) (2026-08-17)


### Features

* **bim:** add the families-to-bim adapter with key-path identity ([#2063](https://github.com/andymai/brepjs/issues/2063)) ([93eeacf](https://github.com/andymai/brepjs/commit/93eeacf01c97c583901c35efdef6eb6048dc2366))

## [18.132.0](https://github.com/andymai/brepjs/compare/brepjs-v18.131.0...brepjs-v18.132.0) (2026-08-17)


### Features

* **csg:** add chamfer node mirroring the fillet ref pattern ([#2059](https://github.com/andymai/brepjs/issues/2059)) ([f2d2e54](https://github.com/andymai/brepjs/commit/f2d2e540c2b989c7eece83f56778364323d6d574))

## [18.131.0](https://github.com/andymai/brepjs/compare/brepjs-v18.130.0...brepjs-v18.131.0) (2026-08-17)


### Features

* **csg:** add fillet node carrying an edge lineage ref ([#2055](https://github.com/andymai/brepjs/issues/2055)) ([3d388fe](https://github.com/andymai/brepjs/commit/3d388fe62a3f509048af1389e99b2330795eb40b))

## [18.130.0](https://github.com/andymai/brepjs/compare/brepjs-v18.129.0...brepjs-v18.130.0) (2026-08-17)


### Features

* **families:** scaffold the brepjs-families package ([#2051](https://github.com/andymai/brepjs/issues/2051)) ([11fb885](https://github.com/andymai/brepjs/commit/11fb885bdd6d17bd0b0b43b243f86ea4826db403))

## [18.129.0](https://github.com/andymai/brepjs/compare/brepjs-v18.128.0...brepjs-v18.129.0) (2026-08-17)


### Features

* **csg:** add color node with evaluation-time metadata attachment ([#2047](https://github.com/andymai/brepjs/issues/2047)) ([a8869e0](https://github.com/andymai/brepjs/commit/a8869e0a8a47036e10380f38dfbf1e0f46720559))

## [18.128.0](https://github.com/andymai/brepjs/compare/brepjs-v18.127.0...brepjs-v18.128.0) (2026-08-17)


### Features

* **csg:** add canned bim profile builders ([#2041](https://github.com/andymai/brepjs/issues/2041)) ([f18c44e](https://github.com/andymai/brepjs/commit/f18c44edc70550bbafab3a3ca032713ff5f54975))
* **csg:** add profile node with contours and holes ([#2040](https://github.com/andymai/brepjs/issues/2040)) ([6d77c83](https://github.com/andymai/brepjs/commit/6d77c831509fe835345f0351e4612b27eef3188a))
* **sketching:** add blueprint to contour bridge ([#2042](https://github.com/andymai/brepjs/issues/2042)) ([01b2616](https://github.com/andymai/brepjs/commit/01b2616ab5ce4dd66bc7498b52ccd2f4a28ea734))

## [18.127.0](https://github.com/andymai/brepjs/compare/brepjs-v18.126.0...brepjs-v18.127.0) (2026-08-17)


### Features

* **csg:** add sweep node and bump envelope version ([#2036](https://github.com/andymai/brepjs/issues/2036)) ([519f629](https://github.com/andymai/brepjs/commit/519f629d4b04f989f8ee5072adcb619a7be9b4c5))

## [18.126.0](https://github.com/andymai/brepjs/compare/brepjs-v18.125.0...brepjs-v18.126.0) (2026-08-17)


### Features

* **csg:** add loft node ([#2030](https://github.com/andymai/brepjs/issues/2030)) ([7c73303](https://github.com/andymai/brepjs/commit/7c733036f71faab2039ab92d18fdde144df20a9c))
* **csg:** add path node and segment vocabulary ([#2032](https://github.com/andymai/brepjs/issues/2032)) ([6218671](https://github.com/andymai/brepjs/commit/6218671d4910ba72ba741902380cd5ea2f007ed0))
* **csg:** add revolve node ([#2029](https://github.com/andymai/brepjs/issues/2029)) ([8cbd235](https://github.com/andymai/brepjs/commit/8cbd2350a6f980366c9893073fd1011bb9cb7ba5))


### Bug Fixes

* **csg:** copy input arrays in n-ary builders ([#2031](https://github.com/andymai/brepjs/issues/2031)) ([024ead1](https://github.com/andymai/brepjs/commit/024ead1666cb79350b27c0a6028e0aa6e6b5c7fb))

## [18.125.0](https://github.com/andymai/brepjs/compare/brepjs-v18.124.8...brepjs-v18.125.0) (2026-08-17)


### Features

* **csg:** add extrude node ([#2025](https://github.com/andymai/brepjs/issues/2025)) ([8a174c9](https://github.com/andymai/brepjs/commit/8a174c9631374be689731a18fe3c4dec89382e74))

## [18.124.8](https://github.com/andymai/brepjs/compare/brepjs-v18.124.7...brepjs-v18.124.8) (2026-08-10)


### Bug Fixes

* **brepkit:** accept a compound base in fuse and cut ([#2016](https://github.com/andymai/brepjs/issues/2016)) ([52ef55e](https://github.com/andymai/brepjs/commit/52ef55e07fe1686f7692d2d69bad2fb822d34cdf))

## [18.124.7](https://github.com/andymai/brepjs/compare/brepjs-v18.124.6...brepjs-v18.124.7) (2026-08-10)


### Bug Fixes

* **brepkit:** mesh compound shapes instead of throwing ([#2012](https://github.com/andymai/brepjs/issues/2012)) ([3b5ee8d](https://github.com/andymai/brepjs/commit/3b5ee8db2047ba020e1e5fd3346dc740dc87be48))

## [18.124.6](https://github.com/andymai/brepjs/compare/brepjs-v18.124.5...brepjs-v18.124.6) (2026-08-09)


### Bug Fixes

* **ci:** verify release PRs still install before they auto-merge ([#2010](https://github.com/andymai/brepjs/issues/2010)) ([ed9c213](https://github.com/andymai/brepjs/commit/ed9c2131e5be7911f66f8c7bd22cf6d7f15db0b4))

## [18.124.5](https://github.com/andymai/brepjs/compare/brepjs-v18.124.4...brepjs-v18.124.5) (2026-08-09)


### Bug Fixes

* **ci:** install the playground smoke runner with npm ci ([#2005](https://github.com/andymai/brepjs/issues/2005)) ([4f23083](https://github.com/andymai/brepjs/commit/4f2308316f2796a414c0a7f18da355314a3e6c6f))

## [18.124.4](https://github.com/andymai/brepjs/compare/brepjs-v18.124.3...brepjs-v18.124.4) (2026-08-09)


### Bug Fixes

* **ci:** deploy vercel from npm ci so production matches the tested tree ([#2001](https://github.com/andymai/brepjs/issues/2001)) ([e9928e1](https://github.com/andymai/brepjs/commit/e9928e123305f6dfc67176a0fb0c919647d077f2))

## [18.124.3](https://github.com/andymai/brepjs/compare/brepjs-v18.124.2...brepjs-v18.124.3) (2026-08-09)


### Bug Fixes

* **playground:** hoist @react-three/fiber so vercel builds resolve drei ([#1998](https://github.com/andymai/brepjs/issues/1998)) ([92b1a09](https://github.com/andymai/brepjs/commit/92b1a09c7870f0e437f9d2e2eab6da3259584a8b))

## [18.124.2](https://github.com/andymai/brepjs/compare/brepjs-v18.124.1...brepjs-v18.124.2) (2026-08-09)


### Bug Fixes

* **brepkit:** cutAll accepts a compound base so its output can be chained ([#1996](https://github.com/andymai/brepjs/issues/1996)) ([cf80f24](https://github.com/andymai/brepjs/commit/cf80f24e723c7c2f3c853572a765ae6adcec428d))
* **manifold:** transform profile shapes by baking the matrix into their points ([#1982](https://github.com/andymai/brepjs/issues/1982)) ([2c5ee65](https://github.com/andymai/brepjs/commit/2c5ee65fc271b07c4e38f0dc2b7adb76e10355d4))

## [18.124.1](https://github.com/andymai/brepjs/compare/brepjs-v18.124.0...brepjs-v18.124.1) (2026-08-09)


### Bug Fixes

* **security:** document GHSA-55q2-fjhq-7xh7 as unreachable via monaco ([#1984](https://github.com/andymai/brepjs/issues/1984)) ([42eb540](https://github.com/andymai/brepjs/commit/42eb5403e5926257043edc3d22e6da6ee16cd3b5))

## [18.124.0](https://github.com/andymai/brepjs/compare/brepjs-v18.123.1...brepjs-v18.124.0) (2026-08-09)


### Features

* **manifold:** implement the 2D curve ops natively ([#1978](https://github.com/andymai/brepjs/issues/1978)) ([f7b54a9](https://github.com/andymai/brepjs/commit/f7b54a91c599b5aa841d4df2f38072d0ee7096ea))

## [18.123.1](https://github.com/andymai/brepjs/compare/brepjs-v18.123.0...brepjs-v18.123.1) (2026-08-09)


### Bug Fixes

* **manifold:** sweep along the real spine and trim the extrusion law ([#1974](https://github.com/andymai/brepjs/issues/1974)) ([19cf2b4](https://github.com/andymai/brepjs/commit/19cf2b4caad755726f6621b16dbc05e80cab3d30))

## [18.123.0](https://github.com/andymai/brepjs/compare/brepjs-v18.122.0...brepjs-v18.123.0) (2026-08-09)


### Features

* **kernel:** honour sweep law, support and budget on occt-wasm ([#1970](https://github.com/andymai/brepjs/issues/1970)) ([62cec67](https://github.com/andymai/brepjs/commit/62cec676cb28f2990ee4df10eb677b65410152de))

## [18.122.0](https://github.com/andymai/brepjs/compare/brepjs-v18.121.0...brepjs-v18.122.0) (2026-08-08)


### Features

* **kernel:** route BooleanOptions.simplify through brepkit boolean WithOptions ([#1966](https://github.com/andymai/brepjs/issues/1966)) ([9a27ffa](https://github.com/andymai/brepjs/commit/9a27ffab26142f9f5c7e6aa6d0f286a5ebe766eb))

## [18.121.0](https://github.com/andymai/brepjs/compare/brepjs-v18.120.0...brepjs-v18.121.0) (2026-08-08)


### Features

* **kernel:** route occt-wasm sweeps through sweepAdvanced ([#1963](https://github.com/andymai/brepjs/issues/1963)) ([cecec42](https://github.com/andymai/brepjs/commit/cecec42d9e60d494dc90db666e43854c246513e7))

## [18.120.0](https://github.com/andymai/brepjs/compare/brepjs-v18.119.10...brepjs-v18.120.0) (2026-08-07)


### Features

* **kernel:** bump brepkit-wasm to 3.0.0 ([#1957](https://github.com/andymai/brepjs/issues/1957)) ([3ffe738](https://github.com/andymai/brepjs/commit/3ffe7386d34d029c7e27e9cec79022ff7071b404))

## [18.119.10](https://github.com/andymai/brepjs/compare/brepjs-v18.119.9...brepjs-v18.119.10) (2026-08-07)


### Bug Fixes

* **scripts:** format the generated kernel types in the sync itself ([#1950](https://github.com/andymai/brepjs/issues/1950)) ([096e78f](https://github.com/andymai/brepjs/commit/096e78fd50af97598d751ddf1ef0f864050fb994))

## [18.119.9](https://github.com/andymai/brepjs/compare/brepjs-v18.119.8...brepjs-v18.119.9) (2026-08-06)


### Bug Fixes

* **deps:** bump brepkit-wasm to 2.129.8 ([#1942](https://github.com/andymai/brepjs/issues/1942)) ([6957347](https://github.com/andymai/brepjs/commit/6957347d3c130c76ae637529ba6d661869af254e))

## [18.119.8](https://github.com/andymai/brepjs/compare/brepjs-v18.119.7...brepjs-v18.119.8) (2026-08-04)


### Bug Fixes

* **deps:** bump occt-wasm to 3.8.3 and brepkit-wasm to 2.128.20 ([#1938](https://github.com/andymai/brepjs/issues/1938)) ([7112120](https://github.com/andymai/brepjs/commit/7112120feceb35aa44e9a9eb9293d70c2600dc02))

## [18.119.7](https://github.com/andymai/brepjs/compare/brepjs-v18.119.6...brepjs-v18.119.7) (2026-08-02)


### Bug Fixes

* **brepkit:** transform compounds in applyMatrix ([#1925](https://github.com/andymai/brepjs/issues/1925)) ([da83863](https://github.com/andymai/brepjs/commit/da83863043ec0f7a68399eb5951c3e2f3ef46fb6))

## [18.119.6](https://github.com/andymai/brepjs/compare/brepjs-v18.119.5...brepjs-v18.119.6) (2026-08-01)


### Bug Fixes

* **deps:** clear all remaining OSV findings to get main green ([#1917](https://github.com/andymai/brepjs/issues/1917)) ([2456ef4](https://github.com/andymai/brepjs/commit/2456ef40860129a59027d055978c002004104925))

## [18.119.5](https://github.com/andymai/brepjs/compare/brepjs-v18.119.4...brepjs-v18.119.5) (2026-08-01)


### Bug Fixes

* **deps:** drop redundant brace-expansion override ([#1916](https://github.com/andymai/brepjs/issues/1916)) ([b63686b](https://github.com/andymai/brepjs/commit/b63686bfff611fe753ed63c7ace3586199270499))

## [18.119.4](https://github.com/andymai/brepjs/compare/brepjs-v18.119.3...brepjs-v18.119.4) (2026-07-31)


### Bug Fixes

* **2d:** make Drawing and blueprint containers disposable ([#1912](https://github.com/andymai/brepjs/issues/1912)) ([1d86146](https://github.com/andymai/brepjs/commit/1d86146c7d46f57c5c78dbb33efd3ae8f34421f2))

## [18.119.3](https://github.com/andymai/brepjs/compare/brepjs-v18.119.2...brepjs-v18.119.3) (2026-07-30)


### Bug Fixes

* **2d:** free 2D handles stranded by custom corners ([#1907](https://github.com/andymai/brepjs/issues/1907)) ([f8207f1](https://github.com/andymai/brepjs/commit/f8207f1655bfe5d15472585eb73033a8e5ce1d3d))

## [18.119.2](https://github.com/andymai/brepjs/compare/brepjs-v18.119.1...brepjs-v18.119.2) (2026-07-23)


### Bug Fixes

* **kernel:** expand brepkit edge polylines into segment pairs ([#1896](https://github.com/andymai/brepjs/issues/1896)) ([39102e0](https://github.com/andymai/brepjs/commit/39102e0a8c5035e1d470e1e9fe0afd969fd0e195))

## [18.119.1](https://github.com/andymai/brepjs/compare/brepjs-v18.119.0...brepjs-v18.119.1) (2026-07-23)


### Bug Fixes

* **deps:** bump dompurify to 3.4.12 for GHSA-c2j3-45gr-mqc4 ([#1892](https://github.com/andymai/brepjs/issues/1892)) ([9ea2d5b](https://github.com/andymai/brepjs/commit/9ea2d5ba15da547f33ed911ca3078947e58158ee))

## [18.119.0](https://github.com/andymai/brepjs/compare/brepjs-v18.118.31...brepjs-v18.119.0) (2026-07-20)


### Features

* **kernel:** sketch on indirect cylindrical faces (occt-wasm) ([#1883](https://github.com/andymai/brepjs/issues/1883)) ([58d7f14](https://github.com/andymai/brepjs/commit/58d7f14f42189bfc0aaafc9dfeaba2a584e09f8e))

## [18.118.31](https://github.com/andymai/brepjs/compare/brepjs-v18.118.30...brepjs-v18.118.31) (2026-07-19)


### Bug Fixes

* **topology:** size the section cutting face to the shape's bounding box ([#1876](https://github.com/andymai/brepjs/issues/1876)) ([a99015f](https://github.com/andymai/brepjs/commit/a99015f0c4a80d384b3538420fe1a50b96313795))

## [18.118.30](https://github.com/andymai/brepjs/compare/brepjs-v18.118.29...brepjs-v18.118.30) (2026-07-19)


### Bug Fixes

* **kernel:** implement linear variable fillet on occt-wasm ([#1872](https://github.com/andymai/brepjs/issues/1872)) ([2580795](https://github.com/andymai/brepjs/commit/2580795c0afaffa3d9a7d0fcd724d47fabae9bfc))

## [18.118.29](https://github.com/andymai/brepjs/compare/brepjs-v18.118.28...brepjs-v18.118.29) (2026-07-19)


### Bug Fixes

* **kernel:** reconstruct a real pcurve in occt-wasm extractCurve2dFromEdge ([#1868](https://github.com/andymai/brepjs/issues/1868)) ([07b8793](https://github.com/andymai/brepjs/commit/07b879345fb26862ee301c2246dde0df9985eed8))

## [18.118.28](https://github.com/andymai/brepjs/compare/brepjs-v18.118.27...brepjs-v18.118.28) (2026-07-19)


### Bug Fixes

* plug occt-wasm arena leaks in imports/modifiers and fuseAll pairwise simplify ([#1862](https://github.com/andymai/brepjs/issues/1862)) ([c00728b](https://github.com/andymai/brepjs/commit/c00728b25d168a48ec2cbd02ba03a765e2fc506f))

## [18.118.27](https://github.com/andymai/brepjs/compare/brepjs-v18.118.26...brepjs-v18.118.27) (2026-07-18)


### Bug Fixes

* **kernel:** make manifold copyShape a real copy, not an alias ([#1858](https://github.com/andymai/brepjs/issues/1858)) ([e71c37c](https://github.com/andymai/brepjs/commit/e71c37c9f274fd3c16a0258e0955aba1f1475e94))

## [18.118.26](https://github.com/andymai/brepjs/compare/brepjs-v18.118.25...brepjs-v18.118.26) (2026-07-17)


### Reverts

* restore brepjs-cad brepjs dep floor — "*" did not fix the release churn ([#1854](https://github.com/andymai/brepjs/issues/1854)) ([194caba](https://github.com/andymai/brepjs/commit/194cabaa6c7196ee38a3b3ddaa68a881909ae263))

## [18.118.25](https://github.com/andymai/brepjs/compare/brepjs-v18.118.24...brepjs-v18.118.25) (2026-07-17)


### Performance Improvements

* **metadata:** collect input face hashes via subShapeHashes (no per-face handle) ([#1846](https://github.com/andymai/brepjs/issues/1846)) ([bfe9840](https://github.com/andymai/brepjs/commit/bfe98404d68341c808f960d7132228e5e8ab9ca6))

## [18.118.24](https://github.com/andymai/brepjs/compare/brepjs-v18.118.23...brepjs-v18.118.24) (2026-07-17)


### Performance Improvements

* **topology:** native adjacency for betweenFaces via adjacentFaceHashes ([#1842](https://github.com/andymai/brepjs/issues/1842)) ([e5dcc11](https://github.com/andymai/brepjs/commit/e5dcc117a6ed043a88d60fe3536b6173213964d0))

## [18.118.23](https://github.com/andymai/brepjs/compare/brepjs-v18.118.22...brepjs-v18.118.23) (2026-07-17)


### Performance Improvements

* **measurement:** bulk-free distance scratch in interference checks via checkpoint ([#1838](https://github.com/andymai/brepjs/issues/1838)) ([d88a3a0](https://github.com/andymai/brepjs/commit/d88a3a056b731dacfeb2e9aab3b9f5cdf82b4102))

## [18.118.22](https://github.com/andymai/brepjs/compare/brepjs-v18.118.21...brepjs-v18.118.22) (2026-07-17)


### Performance Improvements

* **topology:** use native subShapeCount/subShapeHashes for handle-free queries ([#1834](https://github.com/andymai/brepjs/issues/1834)) ([597ad0b](https://github.com/andymai/brepjs/commit/597ad0b50e1f2aa17465e80f2e7b525b1e73e50c))

## [18.118.21](https://github.com/andymai/brepjs/compare/brepjs-v18.118.20...brepjs-v18.118.21) (2026-07-17)


### Performance Improvements

* **kernel:** implement occt-wasm arena checkpoint/releaseSince bulk-free ([#1830](https://github.com/andymai/brepjs/issues/1830)) ([5f0c7f8](https://github.com/andymai/brepjs/commit/5f0c7f83ea8e5101445d233438cf396b0f393d36))

## [18.118.20](https://github.com/andymai/brepjs/compare/brepjs-v18.118.19...brepjs-v18.118.20) (2026-07-17)


### Performance Improvements

* **topology:** use the kernel-native sharedEdges when available ([#1824](https://github.com/andymai/brepjs/issues/1824)) ([5dae290](https://github.com/andymai/brepjs/commit/5dae290b8c820a3078442eba1d4db274b3d5639e))

## [18.118.19](https://github.com/andymai/brepjs/compare/brepjs-v18.118.18...brepjs-v18.118.19) (2026-07-16)


### Bug Fixes

* **core:** bump occt-wasm to 3.7.0 with borrowed adjacency handles ([#1821](https://github.com/andymai/brepjs/issues/1821)) ([4b76974](https://github.com/andymai/brepjs/commit/4b76974833f2d9900740fffcec2dd589de952ff9))

## [18.118.18](https://github.com/andymai/brepjs/compare/brepjs-v18.118.17...brepjs-v18.118.18) (2026-07-16)

### Bug Fixes

- **core:** compare by slot id in disposeDowncastSource (occt-wasm 3.7 readiness) ([#1817](https://github.com/andymai/brepjs/issues/1817)) ([a0af631](https://github.com/andymai/brepjs/commit/a0af631a7b378ca143d09718e82791a3d340deb0))

## [18.118.17](https://github.com/andymai/brepjs/compare/brepjs-v18.118.16...brepjs-v18.118.17) (2026-07-16)

### Bug Fixes

- **sketching:** plug arena leaks in the sketch facade extrude/revolve/loft ([#1813](https://github.com/andymai/brepjs/issues/1813)) ([c004841](https://github.com/andymai/brepjs/commit/c0048418430f6d7df62388ccd2db852de45b810c))

## [18.118.16](https://github.com/andymai/brepjs/compare/brepjs-v18.118.15...brepjs-v18.118.16) (2026-07-16)

### Bug Fixes

- **operations:** stop rectangularPattern leaking its translated copies ([#1808](https://github.com/andymai/brepjs/issues/1808)) ([5481460](https://github.com/andymai/brepjs/commit/548146005fdff9906953065f7f65c61d98afee57))

## [18.118.15](https://github.com/andymai/brepjs/compare/brepjs-v18.118.14...brepjs-v18.118.15) (2026-07-16)

### Bug Fixes

- **operations:** stop multiSectionSweep leaking its per-section positioned wires ([#1804](https://github.com/andymai/brepjs/issues/1804)) ([f8b5483](https://github.com/andymai/brepjs/commit/f8b54831924661fa3b45bfb64cb163ce0c583bb6))

## [18.118.14](https://github.com/andymai/brepjs/compare/brepjs-v18.118.13...brepjs-v18.118.14) (2026-07-16)

### Bug Fixes

- plug arena leaks in pocket/boss, mirrorJoin, twist/complexExtrude, blueprint sketches ([#1798](https://github.com/andymai/brepjs/issues/1798)) ([f25b09a](https://github.com/andymai/brepjs/commit/f25b09ae9fa6c977cb7b4cc1f996a7dc455b8c55))
- plug arena leaks in the projection path (makeProjectedEdges, drawProjection) ([#1799](https://github.com/andymai/brepjs/issues/1799)) ([31585f2](https://github.com/andymai/brepjs/commit/31585f2a9777a860f310a0c86c1992dbf4f3bd2e))

## [18.118.13](https://github.com/andymai/brepjs/compare/brepjs-v18.118.12...brepjs-v18.118.13) (2026-07-16)

### Bug Fixes

- **core:** comprehensive occt-wasm arena-leak sweep (wire building, positioned primitives, hull, patterns, gear, section, drill, roof) ([#1794](https://github.com/andymai/brepjs/issues/1794)) ([ca791de](https://github.com/andymai/brepjs/commit/ca791dea0c9978b105bfea15755c227e327a73ef))

## [18.118.12](https://github.com/andymai/brepjs/compare/brepjs-v18.118.11...brepjs-v18.118.12) (2026-07-13)

### Bug Fixes

- **topology:** release healed-result arena slots in healingFns ([#1787](https://github.com/andymai/brepjs/issues/1787)) ([c33b41a](https://github.com/andymai/brepjs/commit/c33b41af99c9be53eb8162f1d40303a4f9b97540))

## [18.118.11](https://github.com/andymai/brepjs/compare/brepjs-v18.118.10...brepjs-v18.118.11) (2026-07-13)

### Bug Fixes

- **topology:** register cache-cleanup onDispose once per shape handle ([#1783](https://github.com/andymai/brepjs/issues/1783)) ([fdc5af4](https://github.com/andymai/brepjs/commit/fdc5af4070f72d2fb07df5df69d3ed5b4a960d0c))

## [18.118.10](https://github.com/andymai/brepjs/compare/brepjs-v18.118.9...brepjs-v18.118.10) (2026-07-13)

### Bug Fixes

- **topology:** release the topology cache when its shape is disposed ([#1779](https://github.com/andymai/brepjs/issues/1779)) ([13c382d](https://github.com/andymai/brepjs/commit/13c382db68431a78d72bb39bbe837696fbfb901f))

## [18.118.9](https://github.com/andymai/brepjs/compare/brepjs-v18.118.8...brepjs-v18.118.9) (2026-07-13)

### Bug Fixes

- **topology:** stop adjacency queries leaking occt-wasm arena slots ([#1775](https://github.com/andymai/brepjs/issues/1775)) ([3a2e6ad](https://github.com/andymai/brepjs/commit/3a2e6ad4c04241f696a4da4f21cc5445971007aa))

## [18.118.8](https://github.com/andymai/brepjs/compare/brepjs-v18.118.7...brepjs-v18.118.8) (2026-07-13)

### Bug Fixes

- **core:** make using/Symbol.dispose reclaim occt-wasm arena slots ([#1768](https://github.com/andymai/brepjs/issues/1768)) ([76cbadf](https://github.com/andymai/brepjs/commit/76cbadff41a58b8a52c4c59e2e55dab4dadc9bc3))

## [18.118.7](https://github.com/andymai/brepjs/compare/brepjs-v18.118.6...brepjs-v18.118.7) (2026-07-13)

### Bug Fixes

- **topology:** clone via a real copyShape, not an aliasing downcast ([#1767](https://github.com/andymai/brepjs/issues/1767)) ([2105a62](https://github.com/andymai/brepjs/commit/2105a62d05e891bec423e2249261376632ade397))

## [18.118.6](https://github.com/andymai/brepjs/compare/brepjs-v18.118.5...brepjs-v18.118.6) (2026-07-13)

### Bug Fixes

- **topology:** complete castResultShape/disposeResultShape migration across remaining ops ([#1755](https://github.com/andymai/brepjs/issues/1755)) ([#1760](https://github.com/andymai/brepjs/issues/1760)) ([6013994](https://github.com/andymai/brepjs/commit/6013994b9f4528be408a095004664b609e004849))

## [18.118.5](https://github.com/andymai/brepjs/compare/brepjs-v18.118.4...brepjs-v18.118.5) (2026-07-13)

### Bug Fixes

- **topology:** plug error-path handle leaks in not-3D reject branches ([#1756](https://github.com/andymai/brepjs/issues/1756)) ([d0a431d](https://github.com/andymai/brepjs/commit/d0a431df0a0ba667f2186a7a6678dc2f665a76be))

## [18.118.4](https://github.com/andymai/brepjs/compare/brepjs-v18.118.3...brepjs-v18.118.4) (2026-07-13)

### Bug Fixes

- **topology:** release orphaned WASM shape handles in boolean/evolution/transform helpers ([#1750](https://github.com/andymai/brepjs/issues/1750)) ([753cb43](https://github.com/andymai/brepjs/commit/753cb4353d0e5ea9431f0f306033081e39c94ad0))

## [18.118.3](https://github.com/andymai/brepjs/compare/brepjs-v18.118.2...brepjs-v18.118.3) (2026-07-04)

### Bug Fixes

- **origins:** recover split coplanar face origins across boolean seams ([#1740](https://github.com/andymai/brepjs/issues/1740)) ([e999c2e](https://github.com/andymai/brepjs/commit/e999c2e97e724e646ead325589706162d7eb94e7))

## [18.118.2](https://github.com/andymai/brepjs/compare/brepjs-v18.118.1...brepjs-v18.118.2) (2026-06-26)

### Bug Fixes

- **kernel:** resolve optional backends via variable specifier ([#1726](https://github.com/andymai/brepjs/issues/1726)) ([#1727](https://github.com/andymai/brepjs/issues/1727)) ([b1fa2dd](https://github.com/andymai/brepjs/commit/b1fa2dd93260f37848ee907e1bd0c37b1ae6e9cc))

## [18.118.1](https://github.com/andymai/brepjs/compare/brepjs-v18.118.0...brepjs-v18.118.1) (2026-06-26)

### Bug Fixes

- **brepkit:** harden rotation/scale matrix builders against non-Vec3 axis/center ([#1720](https://github.com/andymai/brepjs/issues/1720)) ([b9c4e2e](https://github.com/andymai/brepjs/commit/b9c4e2ef1d5af8784346af96f774ba0a783c1ef1))

## [18.118.0](https://github.com/andymai/brepjs/compare/brepjs-v18.117.1...brepjs-v18.118.0) (2026-06-25)

### Features

- **site:** add Vercel Speed Insights to docs and playground ([#1714](https://github.com/andymai/brepjs/issues/1714)) ([c4a1ccb](https://github.com/andymai/brepjs/commit/c4a1ccb7293767cf0c011ef5da916a608242562a))

## [18.117.1](https://github.com/andymai/brepjs/compare/brepjs-v18.117.0...brepjs-v18.117.1) (2026-06-25)

### Bug Fixes

- **bim:** make BCF XML tokenizer linear (polynomial ReDoS) ([#1666](https://github.com/andymai/brepjs/issues/1666)) ([3c93f03](https://github.com/andymai/brepjs/commit/3c93f036827b5daf158e2a339362c38bf3ea2864))
- **release:** unbreak Vercel — repin brepjs-cad to brepjs &gt;=18.0.0 ([#1711](https://github.com/andymai/brepjs/issues/1711)) ([78c780a](https://github.com/andymai/brepjs/commit/78c780a3ab2fcc78f26b32029df72795582e145c))

## [18.117.0](https://github.com/andymai/brepjs/compare/brepjs-v18.116.1...brepjs-v18.117.0) (2026-06-25)

### Features

- **api:** export locate() — placement-only rigid transform ([#1661](https://github.com/andymai/brepjs/issues/1661)) ([8f8014f](https://github.com/andymai/brepjs/commit/8f8014f0e077a7ad17fe7d9f01ec9711d053c85b))

## [18.116.1](https://github.com/andymai/brepjs/compare/brepjs-v18.116.0...brepjs-v18.116.1) (2026-06-25)

### Performance Improvements

- **csg:** rotation-stripped mesh reuse — no re-mesh on a pure rotate ([#1653](https://github.com/andymai/brepjs/issues/1653)) ([92c06f3](https://github.com/andymai/brepjs/commit/92c06f38214060c60d3a949981203274ce62733e))

## [18.116.0](https://github.com/andymai/brepjs/compare/brepjs-v18.115.1...brepjs-v18.116.0) (2026-06-25)

### Features

- **history:** resolve lineage refs in replay so selections survive edits ([a55a179](https://github.com/andymai/brepjs/commit/a55a1792d5f15232a2fd7767b641f5f7978afac8)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.115.1](https://github.com/andymai/brepjs/compare/brepjs-v18.115.0...brepjs-v18.115.1) (2026-06-25)

### Performance Improvements

- **csg:** translation-stripped mesh cache — no re-mesh on a pure move ([6d00273](https://github.com/andymai/brepjs/commit/6d00273c2864ebb9dd941d6594827d352196477b))

## [18.115.0](https://github.com/andymai/brepjs/compare/brepjs-v18.114.0...brepjs-v18.115.0) (2026-06-25)

### Features

- **shaperef:** semantic face roles for cylinder/cone/sphere ([aac3b12](https://github.com/andymai/brepjs/commit/aac3b128389e054f414e98e84a45af5bdf5bc5f9)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.114.0](https://github.com/andymai/brepjs/compare/brepjs-v18.113.0...brepjs-v18.114.0) (2026-06-25)

### Features

- **shaperef:** parametric-replay consumer for lineage refs ([66e60ca](https://github.com/andymai/brepjs/commit/66e60caa640b0de85440a7ac133364cf12f23069)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.113.0](https://github.com/andymai/brepjs/compare/brepjs-v18.112.0...brepjs-v18.113.0) (2026-06-25)

### Features

- **shaperef:** name generated fillet/chamfer faces by lineage ([21eb345](https://github.com/andymai/brepjs/commit/21eb3450767588f201d4e89f7babe4dc0ff31eea)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.112.0](https://github.com/andymai/brepjs/compare/brepjs-v18.111.0...brepjs-v18.112.0) (2026-06-25)

### Features

- **shaperef:** lineage-based vertex references named by adjacent faces ([3b73eef](https://github.com/andymai/brepjs/commit/3b73eefd11f89e82320669f1b7948ba181a0636b)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.111.0](https://github.com/andymai/brepjs/compare/brepjs-v18.110.0...brepjs-v18.111.0) (2026-06-24)

### Features

- **shaperef:** lineage-based edge references named by adjacent faces ([abac0a6](https://github.com/andymai/brepjs/commit/abac0a6b735c3c6c8a3b9fde01c123c557597f3b)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.110.0](https://github.com/andymai/brepjs/compare/brepjs-v18.109.0...brepjs-v18.110.0) (2026-06-24)

### Features

- **shaperef:** track all split-face successors + edit-survival harness ([7668681](https://github.com/andymai/brepjs/commit/766868192abe1f1172375e555492e129a07db238)), closes [#1606](https://github.com/andymai/brepjs/issues/1606)

## [18.109.0](https://github.com/andymai/brepjs/compare/brepjs-v18.108.0...brepjs-v18.109.0) (2026-06-24)

### Features

- **csg:** cheap location-only transforms for rigid moves ([e13c550](https://github.com/andymai/brepjs/commit/e13c5502e192d5a8e7d592b9bfa1a80b0043a8fb))

## [18.108.0](https://github.com/andymai/brepjs/compare/brepjs-v18.107.0...brepjs-v18.108.0) (2026-06-24)

### Features

- **csg:** content-addressed mesh cache via Evaluator.evaluateMesh ([#1631](https://github.com/andymai/brepjs/issues/1631)) ([a748c6f](https://github.com/andymai/brepjs/commit/a748c6f5696e62c65437a60358e988f5f0f5fa6c))

## [18.107.0](https://github.com/andymai/brepjs/compare/brepjs-v18.106.0...brepjs-v18.107.0) (2026-06-24)

### Features

- **meshing:** add progressive (async) LOD refine ([#1628](https://github.com/andymai/brepjs/issues/1628)) ([ec2549d](https://github.com/andymai/brepjs/commit/ec2549dafd751c65650684024aaf8e58cfaba55a))

## [18.106.0](https://github.com/andymai/brepjs/compare/brepjs-v18.105.0...brepjs-v18.106.0) (2026-06-24)

### Features

- **worker:** add batched-op message API ([#1626](https://github.com/andymai/brepjs/issues/1626)) ([a3df661](https://github.com/andymai/brepjs/commit/a3df661aa64ed231f8d2ee4a622a0d36cbf20b11))

## [18.105.0](https://github.com/andymai/brepjs/compare/brepjs-v18.104.0...brepjs-v18.105.0) (2026-06-24)

### Features

- **meshing:** add N-level scale-relative LOD meshing ([#1623](https://github.com/andymai/brepjs/issues/1623)) ([3b08d65](https://github.com/andymai/brepjs/commit/3b08d65471aa92e5efac51759c81e2f571b2b454))

## [18.104.0](https://github.com/andymai/brepjs/compare/brepjs-v18.103.0...brepjs-v18.104.0) (2026-06-24)

### Features

- **worker:** worker pool with least-loaded dispatch ([#1619](https://github.com/andymai/brepjs/issues/1619)) ([1f5ef6c](https://github.com/andymai/brepjs/commit/1f5ef6c21e52aca2ade48be1702c9cb5a3cebf3d))

## [18.103.0](https://github.com/andymai/brepjs/compare/brepjs-v18.102.0...brepjs-v18.103.0) (2026-06-24)

### Features

- **csg:** add an Instance node to the CSG IR ([#1616](https://github.com/andymai/brepjs/issues/1616)) ([46c9a99](https://github.com/andymai/brepjs/commit/46c9a99f34b824efa2c06478d1ff9ad310254a0f))

## [18.102.0](https://github.com/andymai/brepjs/compare/brepjs-v18.101.0...brepjs-v18.102.0) (2026-06-24)

### Features

- **operations:** transform-only instancing layer ([#1613](https://github.com/andymai/brepjs/issues/1613)) ([441ccae](https://github.com/andymai/brepjs/commit/441ccae1346d01ec1eeee8a9e178f6043090c6e9))

## [18.101.0](https://github.com/andymai/brepjs/compare/brepjs-v18.100.3...brepjs-v18.101.0) (2026-06-24)

### Features

- **csg:** add opt-in LRU eviction to the evaluator cache ([#1607](https://github.com/andymai/brepjs/issues/1607)) ([861115d](https://github.com/andymai/brepjs/commit/861115db39a3beedaff43246652369756895edf7))

## [18.100.3](https://github.com/andymai/brepjs/compare/brepjs-v18.100.2...brepjs-v18.100.3) (2026-06-23)

### Bug Fixes

- **tech-debt:** thread kernel error cause through Result.Err builders ([#1593](https://github.com/andymai/brepjs/issues/1593)) ([215c99d](https://github.com/andymai/brepjs/commit/215c99d8090e066af71b6d69a25252596abaac13))

## [18.100.2](https://github.com/andymai/brepjs/compare/brepjs-v18.100.1...brepjs-v18.100.2) (2026-06-23)

### Bug Fixes

- **brepkit:** exact 2D ellipse-arc lift (closes brepkit[#858](https://github.com/andymai/brepjs/issues/858) ellipseTo parity) ([#1588](https://github.com/andymai/brepjs/issues/1588)) ([1b79a89](https://github.com/andymai/brepjs/commit/1b79a8939473242fa4515b2dbb99f912c3203381))

## [18.100.1](https://github.com/andymai/brepjs/compare/brepjs-v18.100.0...brepjs-v18.100.1) (2026-06-22)

### Bug Fixes

- **kernel:** forward angularTolerance to brepkit meshEdges ([#1579](https://github.com/andymai/brepjs/issues/1579)) ([b996be2](https://github.com/andymai/brepjs/commit/b996be2027ae9e0206b5369a234d879e09c4ecb7))

## [18.100.0](https://github.com/andymai/brepjs/compare/brepjs-v18.99.5...brepjs-v18.100.0) (2026-06-22)

### Features

- **operations:** add flat-crest (Acme/trapezoidal) thread profile ([9560053](https://github.com/andymai/brepjs/commit/956005346c4817e3705b505bb96a64044d5a31ce))

## [18.99.5](https://github.com/andymai/brepjs/compare/brepjs-v18.99.4...brepjs-v18.99.5) (2026-06-21)

### Reverts

- **playground:** restore all examples to last known good (pre-[#1567](https://github.com/andymai/brepjs/issues/1567)) ([#1575](https://github.com/andymai/brepjs/issues/1575)) ([1e50000](https://github.com/andymai/brepjs/commit/1e500008a15fc26bde6e748a7277dbc4c31fd637))

## [18.99.4](https://github.com/andymai/brepjs/compare/brepjs-v18.99.3...brepjs-v18.99.4) (2026-06-21)

### Bug Fixes

- **playground:** corpus-wide connectivity gate + fix 8 render-audit defects ([#1572](https://github.com/andymai/brepjs/issues/1572)) ([95b61d3](https://github.com/andymai/brepjs/commit/95b61d374b59f11ff1bd1585859f9e70483a70be))

## [18.99.3](https://github.com/andymai/brepjs/compare/brepjs-v18.99.2...brepjs-v18.99.3) (2026-06-21)

### Bug Fixes

- **playground:** fix fragmented examples found by a verify --metrics audit ([#1569](https://github.com/andymai/brepjs/issues/1569)) ([2712080](https://github.com/andymai/brepjs/commit/27120809d1d959bcc7e93b4d37fd64727bf791ce))

## [18.99.2](https://github.com/andymai/brepjs/compare/brepjs-v18.99.1...brepjs-v18.99.2) (2026-06-21)

### Bug Fixes

- **eval-skill:** rebuild the snapshot viewer when stale, and from the right package ([#1561](https://github.com/andymai/brepjs/issues/1561)) ([8982bf9](https://github.com/andymai/brepjs/commit/8982bf9d26649b4557a0820004be0c05b76d47ad))

## [18.99.1](https://github.com/andymai/brepjs/compare/brepjs-v18.99.0...brepjs-v18.99.1) (2026-06-21)

### Bug Fixes

- **playground:** make worm-gear-drive and three-jaw-chuck functional mechanisms ([#1541](https://github.com/andymai/brepjs/issues/1541)) ([2fab9ed](https://github.com/andymai/brepjs/commit/2fab9ed2fd31c0204525b2979668e9989a0c225a))

## [18.99.0](https://github.com/andymai/brepjs/compare/brepjs-v18.98.0...brepjs-v18.99.0) (2026-06-20)

### Features

- **playground:** add scotch yoke, worm gear, rack & pinion, and 3-jaw chuck examples ([#1536](https://github.com/andymai/brepjs/issues/1536)) ([840c70f](https://github.com/andymai/brepjs/commit/840c70f5c6396fdec82aee109d161e8593c485bc))

## [18.98.0](https://github.com/andymai/brepjs/compare/brepjs-v18.97.2...brepjs-v18.98.0) (2026-06-20)

### Features

- **playground:** add universal joint, Geneva drive, and bench vise examples ([#1532](https://github.com/andymai/brepjs/issues/1532)) ([e22429e](https://github.com/andymai/brepjs/commit/e22429ed4bfd1962638c219ef14bcfd5e901bd5f))

## [18.97.2](https://github.com/andymai/brepjs/compare/brepjs-v18.97.1...brepjs-v18.97.2) (2026-06-20)

### Bug Fixes

- **topology:** generated boolean faces inherit parent origin ([#1521](https://github.com/andymai/brepjs/issues/1521)) ([c788ed7](https://github.com/andymai/brepjs/commit/c788ed7c71997fe360e49c4c555f8abb748fe548))

## [18.97.1](https://github.com/andymai/brepjs/compare/brepjs-v18.97.0...brepjs-v18.97.1) (2026-06-20)

### Bug Fixes

- **brepjs-verify:** heal pen .fillet/.chamfer gap — name customCorner ([#1517](https://github.com/andymai/brepjs/issues/1517)) ([70837c7](https://github.com/andymai/brepjs/commit/70837c7684b2f1d75b3ede4b4c4529cf1540be85))

## [18.97.0](https://github.com/andymai/brepjs/compare/brepjs-v18.96.1...brepjs-v18.97.0) (2026-06-20)

### Features

- **brepjs-verify:** blind LLM-as-judge for the eval design signal ([#1512](https://github.com/andymai/brepjs/issues/1512)) ([ddb09d8](https://github.com/andymai/brepjs/commit/ddb09d8b335f18f7181d74746e92d3491409236a))

## [18.96.1](https://github.com/andymai/brepjs/compare/brepjs-v18.96.0...brepjs-v18.96.1) (2026-06-20)

### Bug Fixes

- **brepjs-verify:** heal 3 eval-surfaced SKILL.md gaps (bounds, finders, materials) ([#1507](https://github.com/andymai/brepjs/issues/1507)) ([5c4ebe3](https://github.com/andymai/brepjs/commit/5c4ebe390bf5b311c431698381ceea9244c49a17))

## [18.96.0](https://github.com/andymai/brepjs/compare/brepjs-v18.95.0...brepjs-v18.96.0) (2026-06-19)

### Features

- **brepjs-verify:** fan out the eval across sharded CI runners ([#1503](https://github.com/andymai/brepjs/issues/1503)) ([8eb1f69](https://github.com/andymai/brepjs/commit/8eb1f690588e418e4b884e1294ba91b679667d61))

## [18.95.0](https://github.com/andymai/brepjs/compare/brepjs-v18.94.0...brepjs-v18.95.0) (2026-06-19)

### Features

- **brepjs-verify:** Langfuse observability foundation ([#1498](https://github.com/andymai/brepjs/issues/1498)) ([78c81f3](https://github.com/andymai/brepjs/commit/78c81f3b3e4890cbd3abc2474fcc5b7e4926bd3e))

## [18.94.0](https://github.com/andymai/brepjs/compare/brepjs-v18.93.1...brepjs-v18.94.0) (2026-06-19)

### Features

- **brepjs-verify:** looped skill eval + Langfuse v5 telemetry ([#1494](https://github.com/andymai/brepjs/issues/1494)) ([06a7e7c](https://github.com/andymai/brepjs/commit/06a7e7c6e882fe795122141dce1e4c04933f3fdc))

## [18.93.1](https://github.com/andymai/brepjs/compare/brepjs-v18.93.0...brepjs-v18.93.1) (2026-06-18)

### Bug Fixes

- **docs:** harden font provisioning (Greptile follow-ups) ([#1489](https://github.com/andymai/brepjs/issues/1489)) ([e9b7443](https://github.com/andymai/brepjs/commit/e9b744388f5e1cc577871c3a20816a5c0fa20a2c))

## [18.93.0](https://github.com/andymai/brepjs/compare/brepjs-v18.92.0...brepjs-v18.93.0) (2026-06-18)

### Features

- **docs:** adopt Signifier as the landing display typeface ([#1486](https://github.com/andymai/brepjs/issues/1486)) ([73e939c](https://github.com/andymai/brepjs/commit/73e939c5765a3144d6aefe8ff17532dd3b9bad9e))

## [18.92.0](https://github.com/andymai/brepjs/compare/brepjs-v18.91.0...brepjs-v18.92.0) (2026-06-18)

### Features

- **brepjs-bim:** real roof shapes, posted railings, placed-geometry accessor ([#1476](https://github.com/andymai/brepjs/issues/1476)) ([d99af0b](https://github.com/andymai/brepjs/commit/d99af0b3a02cc27e8ee1a90e187fb78190cccdfd))

## [18.91.0](https://github.com/andymai/brepjs/compare/brepjs-v18.90.0...brepjs-v18.91.0) (2026-06-18)

### Features

- **playground:** example quality pass — fasteners, geometry, overlays, deep-links, UX ([#1475](https://github.com/andymai/brepjs/issues/1475)) ([9edeac6](https://github.com/andymai/brepjs/commit/9edeac65b585475ccc1143682be6e95e02b94f8f))

## [18.90.0](https://github.com/andymai/brepjs/compare/brepjs-v18.89.0...brepjs-v18.90.0) (2026-06-17)

### Features

- **playground:** full-screen example gallery with hover turntables ([#1470](https://github.com/andymai/brepjs/issues/1470)) ([06ce0de](https://github.com/andymai/brepjs/commit/06ce0dea8b6a97b0ea181756db961088ae48c7d0))

## [18.89.0](https://github.com/andymai/brepjs/compare/brepjs-v18.88.1...brepjs-v18.89.0) (2026-06-17)

### Features

- **bim:** export and download BIM models as IFC from the playground ([#1465](https://github.com/andymai/brepjs/issues/1465)) ([ecc8bca](https://github.com/andymai/brepjs/commit/ecc8bcace766a801113a19955065a95a2e312f4a))

## [18.88.1](https://github.com/andymai/brepjs/compare/brepjs-v18.88.0...brepjs-v18.88.1) (2026-06-17)

### Bug Fixes

- **bim:** spec-conformant IFC GlobalIds + FILE_NAME header (independently validated) ([#1463](https://github.com/andymai/brepjs/issues/1463)) ([cb4301a](https://github.com/andymai/brepjs/commit/cb4301acca129c109067a23c5d738b0d621e042d))

## [18.88.0](https://github.com/andymai/brepjs/compare/brepjs-v18.87.0...brepjs-v18.88.0) (2026-06-17)

### Features

- **sheetmetal:** flat-pattern 2D overlay in the playground ([#1461](https://github.com/andymai/brepjs/issues/1461)) ([0324322](https://github.com/andymai/brepjs/commit/0324322df42dabb3d68e87342368fc2b416d5a9d))

## [18.87.0](https://github.com/andymai/brepjs/compare/brepjs-v18.86.0...brepjs-v18.87.0) (2026-06-17)

### Features

- **bim:** BIM model tree panel + architectural-scale camera ([#1459](https://github.com/andymai/brepjs/issues/1459)) ([df4f51e](https://github.com/andymai/brepjs/commit/df4f51e109b421fd646164e762c82e09448a919f))

## [18.86.0](https://github.com/andymai/brepjs/compare/brepjs-v18.85.0...brepjs-v18.86.0) (2026-06-17)

### Features

- **playground:** showcase BIM and sheet-metal use cases ([#1452](https://github.com/andymai/brepjs/issues/1452)) ([916436b](https://github.com/andymai/brepjs/commit/916436b50fa1ee61f03c3dffd66461cf4876a206))

## [18.85.0](https://github.com/andymai/brepjs/compare/brepjs-v18.84.1...brepjs-v18.85.0) (2026-06-17)

### Features

- unified sketch chainable surface + playground example type-check guard ([#1443](https://github.com/andymai/brepjs/issues/1443)) ([d393271](https://github.com/andymai/brepjs/commit/d393271be66af4525ed269e5e34c611f92106f7e))

## [18.84.1](https://github.com/andymai/brepjs/compare/brepjs-v18.84.0...brepjs-v18.84.1) (2026-06-16)

### Bug Fixes

- **brepkit-adapter:** correct ellipse-arc 2D direction + reverseCurve2d ([#1437](https://github.com/andymai/brepjs/issues/1437)) ([bc640a0](https://github.com/andymai/brepjs/commit/bc640a0a16d54054aef91d7fb57c9f63628ab2bd))

## [18.84.0](https://github.com/andymai/brepjs/compare/brepjs-v18.83.4...brepjs-v18.84.0) (2026-06-16)

### Features

- **occt-wasm:** wire NURBS curve edit/construct + Bézier pole read ([#1434](https://github.com/andymai/brepjs/issues/1434)) ([49dd5e0](https://github.com/andymai/brepjs/commit/49dd5e009a2e203c930caa1cefa71028ad4d13c4))

## [18.83.4](https://github.com/andymai/brepjs/compare/brepjs-v18.83.3...brepjs-v18.83.4) (2026-06-15)

### Bug Fixes

- **brepkit:** build CCW circular arcs as exact Circle edges ([#1413](https://github.com/andymai/brepjs/issues/1413)) ([03f17f9](https://github.com/andymai/brepjs/commit/03f17f94abe9f68fbe56c39ff72f267b55575415))

## [18.83.3](https://github.com/andymai/brepjs/compare/brepjs-v18.83.2...brepjs-v18.83.3) (2026-06-15)

### Bug Fixes

- **ci:** unbreak main — unpin viewer devDep and clear OSV vulns ([#1426](https://github.com/andymai/brepjs/issues/1426)) ([cccd507](https://github.com/andymai/brepjs/commit/cccd50736afb93c78d8a92f79e6d81a2979027f3))

## [18.83.2](https://github.com/andymai/brepjs/compare/brepjs-v18.83.1...brepjs-v18.83.2) (2026-06-15)

### Bug Fixes

- **verify:** unpin brepjs-viewer devDep to workspace wildcard ([#1408](https://github.com/andymai/brepjs/issues/1408)) ([ab1d331](https://github.com/andymai/brepjs/commit/ab1d331908b5fd6d20a1e1cb2ab81aeaf6ad004a))

## [18.83.1](https://github.com/andymai/brepjs/compare/brepjs-v18.83.0...brepjs-v18.83.1) (2026-06-15)

### Bug Fixes

- **kernel:** sync brepkit to 2.112.0, guard empty projection, recover gridfinity tests ([#1392](https://github.com/andymai/brepjs/issues/1392)) ([b9ae309](https://github.com/andymai/brepjs/commit/b9ae30921bfc62e11c79910adb8baef84ff3ce11))

## [18.83.0](https://github.com/andymai/brepjs/compare/brepjs-v18.82.8...brepjs-v18.83.0) (2026-06-15)

### Features

- **kernel:** wire brepkit projectEdges to native HLR ([#1383](https://github.com/andymai/brepjs/issues/1383)) ([e8c7364](https://github.com/andymai/brepjs/commit/e8c73644ca954d794bfc3d48937049a06d6b777a))

## [18.82.8](https://github.com/andymai/brepjs/compare/brepjs-v18.82.7...brepjs-v18.82.8) (2026-06-15)

### Bug Fixes

- **security:** bump esbuild to 0.28.1 outside the vite6/vitepress path ([#1384](https://github.com/andymai/brepjs/issues/1384)) ([d7bddd8](https://github.com/andymai/brepjs/commit/d7bddd8c0d8b8fa9e5d863fd3003b6046f8e4a73))

## [18.82.7](https://github.com/andymai/brepjs/compare/brepjs-v18.82.6...brepjs-v18.82.7) (2026-06-15)

### Performance Improvements

- **brepkit:** use binary grouped tessellation (no JSON marshaling) ([#1377](https://github.com/andymai/brepjs/issues/1377)) ([99ba909](https://github.com/andymai/brepjs/commit/99ba90961ffda0a172405a63a44a1c78bcc27ff0))

## [18.82.6](https://github.com/andymai/brepjs/compare/brepjs-v18.82.5...brepjs-v18.82.6) (2026-06-14)

### Bug Fixes

- **2d:** make stretch2D directional affinity consistent across kernels ([#1374](https://github.com/andymai/brepjs/issues/1374)) ([699b6af](https://github.com/andymai/brepjs/commit/699b6af86ef982879b4b28a6ed591f9c4ec070cc))

## [18.82.5](https://github.com/andymai/brepjs/compare/brepjs-v18.82.4...brepjs-v18.82.5) (2026-06-14)

### Bug Fixes

- **sketching:** build holed twist/profile extrusions by boolean subtraction ([#1368](https://github.com/andymai/brepjs/issues/1368)) ([567307e](https://github.com/andymai/brepjs/commit/567307eab11210729956a657c8ac1782c640c58c))

## [18.82.4](https://github.com/andymai/brepjs/compare/brepjs-v18.82.3...brepjs-v18.82.4) (2026-06-14)

### Bug Fixes

- **measurement:** measureVolume returns 0 for non-solid shapes ([#1362](https://github.com/andymai/brepjs/issues/1362)) ([645e423](https://github.com/andymai/brepjs/commit/645e4230751770df013110466ed6278abbfc103d))

## [18.82.3](https://github.com/andymai/brepjs/compare/brepjs-v18.82.2...brepjs-v18.82.3) (2026-06-14)

### Bug Fixes

- **occt:** delete the rejected solid in simplePipe to avoid a WASM leak ([#1359](https://github.com/andymai/brepjs/issues/1359)) ([1d22e6a](https://github.com/andymai/brepjs/commit/1d22e6ac1ca91ca0975b24007e5697f73518fbe2))

## [18.82.2](https://github.com/andymai/brepjs/compare/brepjs-v18.82.1...brepjs-v18.82.2) (2026-06-14)

### Bug Fixes

- **occt:** don't coerce an open pipe shell into an invalid solid ([#1357](https://github.com/andymai/brepjs/issues/1357)) ([ab75fe1](https://github.com/andymai/brepjs/commit/ab75fe14f7a1efacc3f137ac5aee1e3e7e9e234a))

## [18.82.1](https://github.com/andymai/brepjs/compare/brepjs-v18.82.0...brepjs-v18.82.1) (2026-06-14)

### Bug Fixes

- **occt-wasm:** build 3D curves on helix wires so they can be swept ([#1354](https://github.com/andymai/brepjs/issues/1354)) ([874acb2](https://github.com/andymai/brepjs/commit/874acb2d77559af5cd6a07f9ac3333bde2aaff0a))

## [18.82.0](https://github.com/andymai/brepjs/compare/brepjs-v18.81.1...brepjs-v18.82.0) (2026-06-14)

### Features

- **kinematics:** import/export URDF and Denavit-Hartenberg ([#1346](https://github.com/andymai/brepjs/issues/1346)) ([edf770a](https://github.com/andymai/brepjs/commit/edf770adaadc73f4eb288171c0e213806035af69))

## [18.81.1](https://github.com/andymai/brepjs/compare/brepjs-v18.81.0...brepjs-v18.81.1) (2026-06-13)

### Bug Fixes

- **kinematics:** bound-aware IK Jacobian probe ([#1347](https://github.com/andymai/brepjs/issues/1347)) ([5e9ea00](https://github.com/andymai/brepjs/commit/5e9ea004a6b1bc13f9574cc480354673f184a926))

## [18.81.0](https://github.com/andymai/brepjs/compare/brepjs-v18.80.0...brepjs-v18.81.0) (2026-06-13)

### Features

- **kinematics:** inverse kinematics and joint trajectories ([#1343](https://github.com/andymai/brepjs/issues/1343)) ([daa7a75](https://github.com/andymai/brepjs/commit/daa7a7552354b43d614b02ab7fa9aa19ddc73535))

## [18.80.0](https://github.com/andymai/brepjs/compare/brepjs-v18.79.0...brepjs-v18.80.0) (2026-06-13)

### Features

- **assembly:** non-plane coincident and distance mates ([#1341](https://github.com/andymai/brepjs/issues/1341)) ([05da665](https://github.com/andymai/brepjs/commit/05da665dd0e31af32e9e889c8abe06761e87ff8d))

## [18.79.0](https://github.com/andymai/brepjs/compare/brepjs-v18.78.1...brepjs-v18.79.0) (2026-06-13)

### Features

- **kinematics:** add cylindrical, planar, and spherical joints ([#1339](https://github.com/andymai/brepjs/issues/1339)) ([3db334d](https://github.com/andymai/brepjs/commit/3db334dcbd259f3a9155a45e61975cfcecce784d))

## [18.78.1](https://github.com/andymai/brepjs/compare/brepjs-v18.78.0...brepjs-v18.78.1) (2026-06-13)

### Bug Fixes

- **occt:** derive cylinder data via embind downcast, not GeomAdaptor_Surface ([#1336](https://github.com/andymai/brepjs/issues/1336)) ([25874c2](https://github.com/andymai/brepjs/commit/25874c23a5a8fc011b6b4cb28e0d8134465442c5))

## [18.78.0](https://github.com/andymai/brepjs/compare/brepjs-v18.77.0...brepjs-v18.78.0) (2026-06-13)

### Features

- native thread() operation + maker-breadth skill references ([#1330](https://github.com/andymai/brepjs/issues/1330)) ([1bfc73d](https://github.com/andymai/brepjs/commit/1bfc73d696b0b779230e6ed3542e7b8415426992))

## [18.77.0](https://github.com/andymai/brepjs/compare/brepjs-v18.76.0...brepjs-v18.77.0) (2026-06-13)

### Features

- **mates:** concentric axis extraction for cones, tori, and surfaces of revolution ([#1327](https://github.com/andymai/brepjs/issues/1327)) ([4f266bc](https://github.com/andymai/brepjs/commit/4f266bc592ca948f3aeee8ff5e11d1e7474b96ac))

## [18.76.0](https://github.com/andymai/brepjs/compare/brepjs-v18.75.1...brepjs-v18.76.0) (2026-06-13)

### Features

- **mates:** concentric mates on circular edges ([#1325](https://github.com/andymai/brepjs/issues/1325)) ([275a238](https://github.com/andymai/brepjs/commit/275a2385bd47891538801c44561e104240479118))

## [18.75.1](https://github.com/andymai/brepjs/compare/brepjs-v18.75.0...brepjs-v18.75.1) (2026-06-13)

### Bug Fixes

- **verify:** relax brepjs-viewer devDep to \* so workspace links ([#1320](https://github.com/andymai/brepjs/issues/1320)) ([b26a18d](https://github.com/andymai/brepjs/commit/b26a18d406a051806c72e36d67da0f644588f315))

## [18.75.0](https://github.com/andymai/brepjs/compare/brepjs-v18.74.1...brepjs-v18.75.0) (2026-06-13)

### Features

- **occt-wasm:** derive getSurfaceCylinderData from surface sampling ([#1314](https://github.com/andymai/brepjs/issues/1314)) ([67a6458](https://github.com/andymai/brepjs/commit/67a6458daf95791eb484e20df22ea29788c36ac4)), closes [#1298](https://github.com/andymai/brepjs/issues/1298)

## [18.74.1](https://github.com/andymai/brepjs/compare/brepjs-v18.74.0...brepjs-v18.74.1) (2026-06-13)

### Bug Fixes

- **brepkit:** implement getSurfaceAxis for cylindrical faces ([#1311](https://github.com/andymai/brepjs/issues/1311)) ([2cd2fbb](https://github.com/andymai/brepjs/commit/2cd2fbb2c1f44bb891d548a3711a55528f535afd)), closes [#1297](https://github.com/andymai/brepjs/issues/1297)

## [18.74.0](https://github.com/andymai/brepjs/compare/brepjs-v18.73.0...brepjs-v18.74.0) (2026-06-13)

### Features

- **brepjs-verify:** auto-open browser on --serve + document the MCP server ([#1308](https://github.com/andymai/brepjs/issues/1308)) ([de4272c](https://github.com/andymai/brepjs/commit/de4272c9196f70baec4ff762a33636fccef4c012))

## [18.73.0](https://github.com/andymai/brepjs/compare/brepjs-v18.72.0...brepjs-v18.73.0) (2026-06-13)

### Features

- **assembly:** forward kinematics + mechanism DOF (kinematics Phase 3) ([#1304](https://github.com/andymai/brepjs/issues/1304)) ([df42939](https://github.com/andymai/brepjs/commit/df4293990ef77d323d5f03b9186510ecccbc9968)), closes [#1287](https://github.com/andymai/brepjs/issues/1287)

## [18.72.0](https://github.com/andymai/brepjs/compare/brepjs-v18.71.0...brepjs-v18.72.0) (2026-06-13)

### Features

- **verify:** add MCP server with run_program tool (stdio) ([#1300](https://github.com/andymai/brepjs/issues/1300)) ([e3c2c9e](https://github.com/andymai/brepjs/commit/e3c2c9e678dd719608cea8b6ee38101de9775e5d))

## [18.71.0](https://github.com/andymai/brepjs/compare/brepjs-v18.70.0...brepjs-v18.71.0) (2026-06-13)

### Features

- **assembly:** drivable joint primitives (kinematics Phase 2) ([#1302](https://github.com/andymai/brepjs/issues/1302)) ([0172cfa](https://github.com/andymai/brepjs/commit/0172cfafd39c9b6acc2c9d92537f6eabbe724df1)), closes [#1287](https://github.com/andymai/brepjs/issues/1287)

## [18.70.0](https://github.com/andymai/brepjs/compare/brepjs-v18.69.3...brepjs-v18.70.0) (2026-06-13)

### Features

- **assembly:** rotational mates — concentric + angle (kinematics Phase 1) ([#1296](https://github.com/andymai/brepjs/issues/1296)) ([039dabe](https://github.com/andymai/brepjs/commit/039dabef25816048414f0414b7eaee7aa706aab7))

## [18.69.3](https://github.com/andymai/brepjs/compare/brepjs-v18.69.2...brepjs-v18.69.3) (2026-06-13)

### Bug Fixes

- **assembly:** compose mate constraints down a chain (kinematics Phase 0) ([#1292](https://github.com/andymai/brepjs/issues/1292)) ([735cd3b](https://github.com/andymai/brepjs/commit/735cd3b0348aab2ecd24cb165e53c67bb1f3fade))

## [18.69.2](https://github.com/andymai/brepjs/compare/brepjs-v18.69.1...brepjs-v18.69.2) (2026-06-13)

### Bug Fixes

- **kernel:** thread STL tolerance/angularTolerance through brepkit + occt-wasm ([#1289](https://github.com/andymai/brepjs/issues/1289)) ([2679061](https://github.com/andymai/brepjs/commit/2679061f6d086f9f256b53ad5cbd5d65e0635ff2))

## [18.69.1](https://github.com/andymai/brepjs/compare/brepjs-v18.69.0...brepjs-v18.69.1) (2026-06-13)

### Bug Fixes

- **brepjs-verify:** repair preview viewer + GLB Y-up/materials fidelity ([#1271](https://github.com/andymai/brepjs/issues/1271)) ([2823d21](https://github.com/andymai/brepjs/commit/2823d212e2fc5f79e785911ec2b9f3320bdfdbbf))

## [18.69.0](https://github.com/andymai/brepjs/compare/brepjs-v18.68.0...brepjs-v18.69.0) (2026-06-09)

### Features

- **implicit:** graded + conformal lattices (TPMS + strut) and chamber v1 (Phase 2c) ([#1266](https://github.com/andymai/brepjs/issues/1266)) ([666bfb6](https://github.com/andymai/brepjs/commit/666bfb61372272c3076cbf03dc101c6aa3940d70))
- **implicit:** profile-along-spine sweep operator with RMF frames (Phase 2a) ([#1260](https://github.com/andymai/brepjs/issues/1260)) ([10422ff](https://github.com/andymai/brepjs/commit/10422ff0a5dd2b4fa75242f893d093fedd84ac80))
- **implicit:** scalar-field modulation + position-varying operators (Phase 2b) ([#1264](https://github.com/andymai/brepjs/issues/1264)) ([9b59880](https://github.com/andymai/brepjs/commit/9b598802ed5c653320184f88b003cb6d35e4452f))

## [18.68.0](https://github.com/andymai/brepjs/compare/brepjs-v18.67.0...brepjs-v18.68.0) (2026-06-08)

### Features

- **implicit:** field-first SDF core — primitives, operators, expr tree + TS builder (Phase 1) ([#1256](https://github.com/andymai/brepjs/issues/1256)) ([3ff2eef](https://github.com/andymai/brepjs/commit/3ff2eefa29c55b40d781a634be4cc12d76f94946))

## [18.67.0](https://github.com/andymai/brepjs/compare/brepjs-v18.66.2...brepjs-v18.67.0) (2026-06-08)

### Features

- **voxel:** persistent VoxelField + op-chains + Fast Sweeping reinit ([#1251](https://github.com/andymai/brepjs/issues/1251)) ([91787c4](https://github.com/andymai/brepjs/commit/91787c41d881adefd2c0e0c0e3ba4986d7c55ea1))

### Performance Improvements

- **voxel:** accelerate voxelize distance pass with a BVH ([#1241](https://github.com/andymai/brepjs/issues/1241)) ([6d9a2b7](https://github.com/andymai/brepjs/commit/6d9a2b7c7351ef1e750aa1d50d483ec1900ca192))
- **voxel:** hierarchical Barnes-Hut FWN for the voxelize sign pass ([#1245](https://github.com/andymai/brepjs/issues/1245)) ([1c426ec](https://github.com/andymai/brepjs/commit/1c426ec34688ad696b0e3bef367ad91f369d5b26))
- **voxel:** narrow-band distance via a band-cutoff BVH query ([#1247](https://github.com/andymai/brepjs/issues/1247)) ([67d0840](https://github.com/andymai/brepjs/commit/67d0840a62bd1e3510b3f11054005dd28a5ba392))
- **voxel:** sparse tiled grid + seam-free tiled contouring ([#1249](https://github.com/andymai/brepjs/issues/1249)) ([5d5ec1e](https://github.com/andymai/brepjs/commit/5d5ec1ee5633d597db5c1c3b32a45c3b7df46b1b))

## [18.66.2](https://github.com/andymai/brepjs/compare/brepjs-v18.66.1...brepjs-v18.66.2) (2026-06-05)

### Bug Fixes

- **manifold:** degree contract for composed transforms + implement makeCompound ([#1236](https://github.com/andymai/brepjs/issues/1236)) ([75c9681](https://github.com/andymai/brepjs/commit/75c96811ed34934dec9651b3aeb65ddc2b8914ae))

## [18.66.1](https://github.com/andymai/brepjs/compare/brepjs-v18.66.0...brepjs-v18.66.1) (2026-06-05)

### Bug Fixes

- **manifold:** orient sketch extrudes by full plane basis, not just the axis ([#1234](https://github.com/andymai/brepjs/issues/1234)) ([e149751](https://github.com/andymai/brepjs/commit/e149751e9a583248e08ede39ff9c6830c44acb86))

## [18.66.0](https://github.com/andymai/brepjs/compare/brepjs-v18.65.0...brepjs-v18.66.0) (2026-06-05)

### Features

- **kernel:** capability flags + quality tiers (preview/exact ergonomics) ([#1230](https://github.com/andymai/brepjs/issues/1230)) ([59a751b](https://github.com/andymai/brepjs/commit/59a751b78eea4784b8aca3ecbfde978b0765d237))

## [18.65.0](https://github.com/andymai/brepjs/compare/brepjs-v18.64.0...brepjs-v18.65.0) (2026-06-04)

### Features

- **manifold:** full parity-suite green — rotate fix, empty-shape volume, documented divergences ([#1228](https://github.com/andymai/brepjs/issues/1228)) ([f9e9da3](https://github.com/andymai/brepjs/commit/f9e9da3ab67a803d8d7b3966c3a178b73b5a53b0))

## [18.64.0](https://github.com/andymai/brepjs/compare/brepjs-v18.63.0...brepjs-v18.64.0) (2026-06-04)

### Features

- **manifold:** exact analytic 1D curve queries (full curves parity) ([#1226](https://github.com/andymai/brepjs/issues/1226)) ([3249364](https://github.com/andymai/brepjs/commit/3249364662e84e4e7d45c3fd83050c83d1d92a0c))

## [18.63.0](https://github.com/andymai/brepjs/compare/brepjs-v18.62.1...brepjs-v18.63.0) (2026-06-04)

### Features

- **manifold:** native preview kernel — 2D construction + provenance topology (faceFinder without OCCT) ([#1223](https://github.com/andymai/brepjs/issues/1223)) ([2f6c60b](https://github.com/andymai/brepjs/commit/2f6c60b829e1f7080a91e56f781e37edbc04b9a2))

## [18.62.1](https://github.com/andymai/brepjs/compare/brepjs-v18.62.0...brepjs-v18.62.1) (2026-06-04)

### Bug Fixes

- **manifold:** native shapeType + OCCT-family resolution ([#1220](https://github.com/andymai/brepjs/issues/1220)) ([7730789](https://github.com/andymai/brepjs/commit/7730789b0b430477cd7037a4d9b67cf8dda6a7a6))

## [18.62.0](https://github.com/andymai/brepjs/compare/brepjs-v18.61.0...brepjs-v18.62.0) (2026-06-04)

### Features

- **brepjs-verify:** eval-driven skill, hint, and reference improvements ([#1219](https://github.com/andymai/brepjs/issues/1219)) ([1a9b80f](https://github.com/andymai/brepjs/commit/1a9b80f3d3dbb44d7a8ae2f601ff305b70534efe))

## [18.61.0](https://github.com/andymai/brepjs/compare/brepjs-v18.60.0...brepjs-v18.61.0) (2026-06-04)

### Features

- **brepjs-verify:** live text-to-cad eval flywheel ([#1215](https://github.com/andymai/brepjs/issues/1215)) ([4e81fc4](https://github.com/andymai/brepjs/commit/4e81fc4053491ce3e08182d57d76bd649252ea3c))

## [18.60.0](https://github.com/andymai/brepjs/compare/brepjs-v18.59.1...brepjs-v18.60.0) (2026-06-04)

### Features

- **brepjs-verify:** standalone bundled CLI + rename from brepjs-cad ([#1211](https://github.com/andymai/brepjs/issues/1211)) ([05b3799](https://github.com/andymai/brepjs/commit/05b3799a0e9ee4968d4cac92f3a2ea236e39cd35))

## [18.59.1](https://github.com/andymai/brepjs/compare/brepjs-v18.59.0...brepjs-v18.59.1) (2026-06-04)

### Bug Fixes

- **brepjs-cad:** load .ts parts via native type-stripping ([#1207](https://github.com/andymai/brepjs/issues/1207)) ([198078b](https://github.com/andymai/brepjs/commit/198078becf570614c0cbf61537714fc94c2de43a))

## [18.59.0](https://github.com/andymai/brepjs/compare/brepjs-v18.58.0...brepjs-v18.59.0) (2026-06-04)

### Features

- **brepjs-cad:** CLI subcommands + verify hints + gridfinity examples + eval harness ([#1204](https://github.com/andymai/brepjs/issues/1204)) ([4d57198](https://github.com/andymai/brepjs/commit/4d5719874b5f5e685a4f909fd2d2363c0331770b))

## [18.58.0](https://github.com/andymai/brepjs/compare/brepjs-v18.57.0...brepjs-v18.58.0) (2026-06-04)

### Features

- **brepjs-cad:** rename from brepjs-agent + make npm-publishable (publish held) ([#1201](https://github.com/andymai/brepjs/issues/1201)) ([630bbba](https://github.com/andymai/brepjs/commit/630bbbab4885604bd4d5fb2148584a6572c8d99c))

## [18.57.0](https://github.com/andymai/brepjs/compare/brepjs-v18.56.0...brepjs-v18.57.0) (2026-06-03)

### Features

- **sheetmetal:** true-shape (no-fit-polygon) nesting for interlocking parts ([#1198](https://github.com/andymai/brepjs/issues/1198)) ([aca93cf](https://github.com/andymai/brepjs/commit/aca93cfc84b50cc5c3aad6fc3543f7ed85827385))

## [18.56.0](https://github.com/andymai/brepjs/compare/brepjs-v18.55.0...brepjs-v18.56.0) (2026-06-03)

### Features

- **sheetmetal:** hems (closed/open/teardrop/rolled) + jogs ([#1195](https://github.com/andymai/brepjs/issues/1195)) ([ff8eba6](https://github.com/andymai/brepjs/commit/ff8eba6c27284ac3cb4cb94ae9283b85900877c6))

## [18.55.0](https://github.com/andymai/brepjs/compare/brepjs-v18.54.0...brepjs-v18.55.0) (2026-06-03)

### Features

- **sheetmetal:** bend tables with allowance/deduction lookup + interpolation ([#1193](https://github.com/andymai/brepjs/issues/1193)) ([f050a5b](https://github.com/andymai/brepjs/commit/f050a5b64019c8419e79f3ab04dac6e62392e3f4))

## [18.54.0](https://github.com/andymai/brepjs/compare/brepjs-v18.53.0...brepjs-v18.54.0) (2026-06-03)

### Features

- **sheetmetal:** foreign-solid import & unfold via numerical cylinder fitting ([#1190](https://github.com/andymai/brepjs/issues/1190)) ([65a4c2f](https://github.com/andymai/brepjs/commit/65a4c2f77a76d5fd5046a37afcb5a6dcca960349))

## [18.53.0](https://github.com/andymai/brepjs/compare/brepjs-v18.52.0...brepjs-v18.53.0) (2026-06-03)

### Features

- **sheetmetal:** contour flanges and lofted/ruled transition flanges ([#1188](https://github.com/andymai/brepjs/issues/1188)) ([0bb6268](https://github.com/andymai/brepjs/commit/0bb62682edd0ddd37ee636c767e222ca3d206bd0))

## [18.52.0](https://github.com/andymai/brepjs/compare/brepjs-v18.51.0...brepjs-v18.52.0) (2026-06-03)

### Features

- **sheetmetal:** tabs, tab-and-slot joints, louvers, dimples/embosses ([#1186](https://github.com/andymai/brepjs/issues/1186)) ([44feb8e](https://github.com/andymai/brepjs/commit/44feb8e8c5b91c5b96dae5d83d3bd454fabc4b6f))

## [18.51.0](https://github.com/andymai/brepjs/compare/brepjs-v18.50.0...brepjs-v18.51.0) (2026-06-03)

### Features

- **sheetmetal:** cutouts & holes that survive fold/unfold ([#1184](https://github.com/andymai/brepjs/issues/1184)) ([18007b2](https://github.com/andymai/brepjs/commit/18007b2b95fdaaee52633da9ae3291fa5fe61858))

## [18.50.0](https://github.com/andymai/brepjs/compare/brepjs-v18.49.0...brepjs-v18.50.0) (2026-06-03)

### Features

- **sheetmetal:** corner & bend reliefs for manufacturable multi-bend parts ([#1182](https://github.com/andymai/brepjs/issues/1182)) ([7d1d407](https://github.com/andymai/brepjs/commit/7d1d407d52dc0fd1e73be086f5567c51384306a7))

## [18.49.0](https://github.com/andymai/brepjs/compare/brepjs-v18.48.0...brepjs-v18.49.0) (2026-06-03)

### Features

- **sheetmetal:** flat-pattern→fold inverse with non-circular round-trip oracle ([#1180](https://github.com/andymai/brepjs/issues/1180)) ([ea667f4](https://github.com/andymai/brepjs/commit/ea667f4f44f6dac5523bfa9e51cd385590cacc5a))

## [18.48.0](https://github.com/andymai/brepjs/compare/brepjs-v18.47.0...brepjs-v18.48.0) (2026-06-03)

### Features

- **sheetmetal:** multi-bend authoring, down-bends, closed-box seams ([#1177](https://github.com/andymai/brepjs/issues/1177)) ([298d612](https://github.com/andymai/brepjs/commit/298d6123b431c7abdefc39b199c4de93a16d8e40))

## [18.47.0](https://github.com/andymai/brepjs/compare/brepjs-v18.46.0...brepjs-v18.47.0) (2026-06-03)

### Features

- **kernel:** make occt-wasm the default kernel ([#1176](https://github.com/andymai/brepjs/issues/1176)) ([81d5236](https://github.com/andymai/brepjs/commit/81d5236ba5610e2d2f0d7f65f619567523477069))

## [18.46.0](https://github.com/andymai/brepjs/compare/brepjs-v18.45.0...brepjs-v18.46.0) (2026-06-02)

### Features

- **sheetmetal:** add experimental sheet-metal domain package ([#1172](https://github.com/andymai/brepjs/issues/1172)) ([e86b73c](https://github.com/andymai/brepjs/commit/e86b73c8bb6da20b0f34f18897e5afa366994aa3))

## [18.45.0](https://github.com/andymai/brepjs/compare/brepjs-v18.44.0...brepjs-v18.45.0) (2026-06-02)

### Features

- **bim:** phase 5 certification, IDS, BCF & FM deliverables ([#1160](https://github.com/andymai/brepjs/issues/1160)) ([addc71f](https://github.com/andymai/brepjs/commit/addc71fb34c2862ee38ea36414afd55636be7bbb))

## [18.44.0](https://github.com/andymai/brepjs/compare/brepjs-v18.43.0...brepjs-v18.44.0) (2026-06-02)

### Features

- **bim:** phase 4 IFC import & symmetric round-trip ([#1159](https://github.com/andymai/brepjs/issues/1159)) ([f15ce9b](https://github.com/andymai/brepjs/commit/f15ce9b87260dde01a60809319df2bcccaa04b49))

## [18.43.0](https://github.com/andymai/brepjs/compare/brepjs-v18.42.0...brepjs-v18.43.0) (2026-06-02)

### Features

- **bim:** phase 3 element & profile breadth ([#1158](https://github.com/andymai/brepjs/issues/1158)) ([2dad1aa](https://github.com/andymai/brepjs/commit/2dad1aa07ac8f7ad2ccdb9cdc5527a0c0d7c31de))

## [18.42.0](https://github.com/andymai/brepjs/compare/brepjs-v18.41.1...brepjs-v18.42.0) (2026-06-02)

### Features

- **bim:** phase 2 data conformance + geometry-representation breadth ([#1166](https://github.com/andymai/brepjs/issues/1166)) ([bafb95e](https://github.com/andymai/brepjs/commit/bafb95ea04687a4fb0d2ecb7b55f3f7a1d150a1d))

## [18.41.1](https://github.com/andymai/brepjs/compare/brepjs-v18.41.0...brepjs-v18.41.1) (2026-06-02)

### Bug Fixes

- **occtwasm:** expand wireframe polylines into a line list in meshEdges ([#1163](https://github.com/andymai/brepjs/issues/1163)) ([e4a05d8](https://github.com/andymai/brepjs/commit/e4a05d8670ea8a011d92e4e59bfa860163f7ccd9))

## [18.41.0](https://github.com/andymai/brepjs/compare/brepjs-v18.40.1...brepjs-v18.41.0) (2026-06-02)

### Features

- **bim:** phase 1 foundations — deterministic guids, type layer, mvd, validation gates ([#1156](https://github.com/andymai/brepjs/issues/1156)) ([cf70425](https://github.com/andymai/brepjs/commit/cf70425ac496de7f7b7e822d36f0b653350ad27c))

## [18.40.1](https://github.com/andymai/brepjs/compare/brepjs-v18.40.0...brepjs-v18.40.1) (2026-06-02)

### Bug Fixes

- **occtwasm:** line-mirror transform, STL export adapter, compound boolean tool ([#1161](https://github.com/andymai/brepjs/issues/1161)) ([f25a40d](https://github.com/andymai/brepjs/commit/f25a40d537bf0d3c0f75f8c481385e622f1c25de))

## [18.40.0](https://github.com/andymai/brepjs/compare/brepjs-v18.39.0...brepjs-v18.40.0) (2026-06-02)

### Features

- **voxel:** brep↔voxel interop — robust CSG, offset/shell, shape conveniences ([#1154](https://github.com/andymai/brepjs/issues/1154)) ([5aaf1f2](https://github.com/andymai/brepjs/commit/5aaf1f23f59fd0886d3d6941a6f98f3c04580c82))

## [18.39.0](https://github.com/andymai/brepjs/compare/brepjs-v18.38.0...brepjs-v18.39.0) (2026-06-02)

### Features

- **lattice:** add Layer-3 TPMS lattice domain ([#1152](https://github.com/andymai/brepjs/issues/1152)) ([54e714e](https://github.com/andymai/brepjs/commit/54e714e9ee67019052dc948b698b7594fdc2c346))

## [18.38.0](https://github.com/andymai/brepjs/compare/brepjs-v18.37.0...brepjs-v18.38.0) (2026-06-02)

### Features

- **tooling:** add brepjs-vscode extension package ([#1148](https://github.com/andymai/brepjs/issues/1148)) ([f19a47b](https://github.com/andymai/brepjs/commit/f19a47bc25875296bdd3014ea0c17cfb275b722b))

## [18.37.0](https://github.com/andymai/brepjs/compare/brepjs-v18.36.0...brepjs-v18.37.0) (2026-06-02)

### Features

- **voxel:** Grid/Ops/Contour/Bridge seams (v1 repair slice) ([#1149](https://github.com/andymai/brepjs/issues/1149)) ([3ca84a0](https://github.com/andymai/brepjs/commit/3ca84a016005d28ac4970e197ba1ceb38f043b61))

## [18.36.0](https://github.com/andymai/brepjs/compare/brepjs-v18.35.6...brepjs-v18.36.0) (2026-06-01)

### Features

- **voxel:** add voxel/SDF domain foundation ([#1146](https://github.com/andymai/brepjs/issues/1146)) ([df2de27](https://github.com/andymai/brepjs/commit/df2de272d51deb8d7b9592c5bd3fe6337055fd76))

## [18.35.6](https://github.com/andymai/brepjs/compare/brepjs-v18.35.5...brepjs-v18.35.6) (2026-06-01)

### Bug Fixes

- **security:** clear open Dependabot + CodeQL alerts ([#1144](https://github.com/andymai/brepjs/issues/1144)) ([0ac6411](https://github.com/andymai/brepjs/commit/0ac6411e866df0b88e048db52cae550734a20765))

## [18.35.5](https://github.com/andymai/brepjs/compare/brepjs-v18.35.4...brepjs-v18.35.5) (2026-06-01)

### Bug Fixes

- **kernel:** bump occt-wasm to 3.2.0 and read mesh UVs ([#1141](https://github.com/andymai/brepjs/issues/1141)) ([bafa3cf](https://github.com/andymai/brepjs/commit/bafa3cfc0f7768ad8f6a5dc2396bc5317e901ccf))

## [18.35.4](https://github.com/andymai/brepjs/compare/brepjs-v18.35.3...brepjs-v18.35.4) (2026-06-01)

### Bug Fixes

- **kernel:** close occt-wasm in-repo parity gaps (hull, B-spline, divergences) ([#1139](https://github.com/andymai/brepjs/issues/1139)) ([17986b4](https://github.com/andymai/brepjs/commit/17986b4bee781482c9a7e5b4a548906ee7be864d))

## [18.35.3](https://github.com/andymai/brepjs/compare/brepjs-v18.35.2...brepjs-v18.35.3) (2026-06-01)

### Bug Fixes

- **kernel:** occt-wasm loft vertices, mixed-wire assembly, and XCAF STEP export ([#1137](https://github.com/andymai/brepjs/issues/1137)) ([e219ed2](https://github.com/andymai/brepjs/commit/e219ed29b628166251633aeb0ec55460428bfac5))

## [18.35.2](https://github.com/andymai/brepjs/compare/brepjs-v18.35.1...brepjs-v18.35.2) (2026-06-01)

### Bug Fixes

- **io:** name the offending sub-solid when STEP/STL export aborts on degenerate geometry ([#1133](https://github.com/andymai/brepjs/issues/1133)) ([dccc046](https://github.com/andymai/brepjs/commit/dccc0469e452e9c310c5270001db149032cee1b8))

## [18.35.1](https://github.com/andymai/brepjs/compare/brepjs-v18.35.0...brepjs-v18.35.1) (2026-06-01)

### Bug Fixes

- **io:** guard STEP/STL export against kernel-crashing degenerate geometry ([#1131](https://github.com/andymai/brepjs/issues/1131)) ([56b528e](https://github.com/andymai/brepjs/commit/56b528eeccc52806235e0ce5d43fecf46ccae579))

## [18.35.0](https://github.com/andymai/brepjs/compare/brepjs-v18.34.0...brepjs-v18.35.0) (2026-05-31)

### Features

- **topology:** add getSolids/getShells/getCompSolids extractors ([#1127](https://github.com/andymai/brepjs/issues/1127)) ([d162a17](https://github.com/andymai/brepjs/commit/d162a178beaac33e9372f46db188dbe7550b10d2))

### Bug Fixes

- **io:** report STEP/STL writer crashes accurately instead of as file-read errors ([#1128](https://github.com/andymai/brepjs/issues/1128)) ([cb8f275](https://github.com/andymai/brepjs/commit/cb8f275250c7cdd49abad989ee707126fe86f1fd))

## [18.34.0](https://github.com/andymai/brepjs/compare/brepjs-v18.33.2...brepjs-v18.34.0) (2026-05-31)

### Features

- **kernel:** Manifold mesh/CSG kernel adapter for fast previews ([#1117](https://github.com/andymai/brepjs/issues/1117)) ([0b6ca97](https://github.com/andymai/brepjs/commit/0b6ca97e6a4b47a7a97ab8435d01060ffb11e428))

## [18.33.2](https://github.com/andymai/brepjs/compare/brepjs-v18.33.1...brepjs-v18.33.2) (2026-05-30)

### Bug Fixes

- **occt-wasm:** retain OcctKernel wrapper to prevent GC use-after-free ([#1114](https://github.com/andymai/brepjs/issues/1114)) ([9bc269d](https://github.com/andymai/brepjs/commit/9bc269d76d5f2a10985e25760dfefbfad547c442)), closes [#1091](https://github.com/andymai/brepjs/issues/1091)

## [18.33.1](https://github.com/andymai/brepjs/compare/brepjs-v18.33.0...brepjs-v18.33.1) (2026-05-30)

### Bug Fixes

- **origins:** recover boolean-regenerated faces in propagateOriginsByHash ([#1100](https://github.com/andymai/brepjs/issues/1100)) ([68c25f1](https://github.com/andymai/brepjs/commit/68c25f11198da46e841a51b5c650af8363de6756))

## [18.33.0](https://github.com/andymai/brepjs/compare/brepjs-v18.32.0...brepjs-v18.33.0) (2026-05-29)

### Features

- **playground:** example picker modal with pre-generated thumbnails ([#1099](https://github.com/andymai/brepjs/issues/1099)) ([31d6985](https://github.com/andymai/brepjs/commit/31d6985176ca97c13eb16da2226481f112291204))

## [18.32.0](https://github.com/andymai/brepjs/compare/brepjs-v18.31.0...brepjs-v18.32.0) (2026-05-29)

### Features

- **playground:** scad-derived example library + validation/visual-audit tooling ([#1095](https://github.com/andymai/brepjs/issues/1095)) ([038c4df](https://github.com/andymai/brepjs/commit/038c4df1c5ae7ddddfd6895bdcd5f101443546b3))

## [18.31.0](https://github.com/andymai/brepjs/compare/brepjs-v18.30.0...brepjs-v18.31.0) (2026-05-29)

### Features

- **brepkit:** honor wire-offset join type (offsetWire2D arc/intersection/chamfer) ([#1089](https://github.com/andymai/brepjs/issues/1089)) ([7b82cd4](https://github.com/andymai/brepjs/commit/7b82cd410e81bfe66a3648156779f18f52a29330))

## [18.30.0](https://github.com/andymai/brepjs/compare/brepjs-v18.29.0...brepjs-v18.30.0) (2026-05-29)

### Features

- **brepkit:** wire getNurbsCurveData adapter and un-skip parity test ([#1086](https://github.com/andymai/brepjs/issues/1086)) ([fab2ac0](https://github.com/andymai/brepjs/commit/fab2ac044359a491ce7eda8711ff01f1b2095892))

## [18.29.0](https://github.com/andymai/brepjs/compare/brepjs-v18.28.0...brepjs-v18.29.0) (2026-05-29)

### Features

- **brepkit:** wire type-gated free-form surface data extraction ([#1085](https://github.com/andymai/brepjs/issues/1085)) ([5312f3d](https://github.com/andymai/brepjs/commit/5312f3d1b1c88df782557ad42250ae0abebc6b49))

## [18.28.0](https://github.com/andymai/brepjs/compare/brepjs-v18.27.0...brepjs-v18.28.0) (2026-05-29)

### Features

- **brepkit:** thread mesh angularTolerance to tessellation bindings ([#1080](https://github.com/andymai/brepjs/issues/1080)) ([2fe8468](https://github.com/andymai/brepjs/commit/2fe84682e63acd7b7b28ebe6aeb0d3a26baac168))

## [18.27.0](https://github.com/andymai/brepjs/compare/brepjs-v18.26.0...brepjs-v18.27.0) (2026-05-27)

### Features

- **bim:** beams & columns with profile family — M7 ([#1075](https://github.com/andymai/brepjs/issues/1075)) ([dd27d7f](https://github.com/andymai/brepjs/commit/dd27d7fe5b73f6f1d0cdc913a186e02efdc49a7b))

## [18.26.0](https://github.com/andymai/brepjs/compare/brepjs-v18.25.0...brepjs-v18.26.0) (2026-05-26)

### Features

- **bim:** slab openings — M6 ([#1073](https://github.com/andymai/brepjs/issues/1073)) ([8fec5dd](https://github.com/andymai/brepjs/commit/8fec5dd9a2f9cfe1e4e6ef5097e98e273f965508))

## [18.25.0](https://github.com/andymai/brepjs/compare/brepjs-v18.24.0...brepjs-v18.25.0) (2026-05-26)

### Features

- **bim:** slabs & roofs (IfcSlab + Pset_SlabCommon + Qto) — M5 ([#1071](https://github.com/andymai/brepjs/issues/1071)) ([1a136a6](https://github.com/andymai/brepjs/commit/1a136a6045afa272abb2fa97b7cc3ae39a9364b5))

## [18.24.0](https://github.com/andymai/brepjs/compare/brepjs-v18.23.1...brepjs-v18.24.0) (2026-05-26)

### Features

- **bim:** boolean-cut walls + net quantities — M4 ([#1069](https://github.com/andymai/brepjs/issues/1069)) ([097b62d](https://github.com/andymai/brepjs/commit/097b62d5738c4c6554d8237eb236d79e05f29684))

## [18.23.1](https://github.com/andymai/brepjs/compare/brepjs-v18.23.0...brepjs-v18.23.1) (2026-05-26)

### Bug Fixes

- **security:** patch vitepress nested vite (GHSA-4w7w-66w2-5vf9) ([#1066](https://github.com/andymai/brepjs/issues/1066)) ([65a3921](https://github.com/andymai/brepjs/commit/65a3921a1f5994544edf67d8f4103da50b16dde0))

## [18.23.0](https://github.com/andymai/brepjs/compare/brepjs-v18.22.0...brepjs-v18.23.0) (2026-05-26)

### Features

- **bim:** add Openings, Doors, and Windows — M3 ([#1065](https://github.com/andymai/brepjs/issues/1065)) ([66d1cfe](https://github.com/andymai/brepjs/commit/66d1cfe7cd9c40a94170c3166b8a1c36e89bf9c7))

## [18.22.0](https://github.com/andymai/brepjs/compare/brepjs-v18.21.0...brepjs-v18.22.0) (2026-05-26)

### Features

- **bim:** add Psets, Qtos, and material grouping — M2 ([#1063](https://github.com/andymai/brepjs/issues/1063)) ([277bde0](https://github.com/andymai/brepjs/commit/277bde0eae2440075616ccc6a4bd6bc51ddf51f5))

## [18.21.0](https://github.com/andymai/brepjs/compare/brepjs-v18.20.5...brepjs-v18.21.0) (2026-05-26)

### Features

- **bim:** add brepjs-bim package — IFC4 wall round-trip M1 ([#1061](https://github.com/andymai/brepjs/issues/1061)) ([89112df](https://github.com/andymai/brepjs/commit/89112df15b39a42b8fc3311d3bf3e03a05c3110a))

## [18.20.5](https://github.com/andymai/brepjs/compare/brepjs-v18.20.4...brepjs-v18.20.5) (2026-05-25)

### Bug Fixes

- **security:** patch dompurify/esbuild/brace-expansion and harden eval worker ([#1056](https://github.com/andymai/brepjs/issues/1056)) ([4158650](https://github.com/andymai/brepjs/commit/4158650a8ce1f06189d61af2bbec841e2a3ebaff))

## [18.20.4](https://github.com/andymai/brepjs/compare/brepjs-v18.20.3...brepjs-v18.20.4) (2026-05-25)

### Bug Fixes

- **brepkit:** restore try/catch fallback in resolveContactModeEdge ([#1055](https://github.com/andymai/brepjs/issues/1055) follow-up) ([#1057](https://github.com/andymai/brepjs/issues/1057)) ([f793bdf](https://github.com/andymai/brepjs/commit/f793bdfb2aa8441d212f6552f82ccbe31c742b3b))

## [18.20.3](https://github.com/andymai/brepjs/compare/brepjs-v18.20.2...brepjs-v18.20.3) (2026-05-20)

### Bug Fixes

- **deps:** bump brace-expansion 5.0.4 to 5.0.6 ([#1045](https://github.com/andymai/brepjs/issues/1045)) ([d9a9c23](https://github.com/andymai/brepjs/commit/d9a9c236abca1fc987f0b7da12a0d5d521aa5ad9))

## [18.20.2](https://github.com/andymai/brepjs/compare/brepjs-v18.20.1...brepjs-v18.20.2) (2026-05-20)

### Bug Fixes

- **deps:** bump nested mermaid → dompurify 3.4.2 to 3.4.5 ([#1043](https://github.com/andymai/brepjs/issues/1043)) ([cdb3080](https://github.com/andymai/brepjs/commit/cdb30802f31cccf047503ed42cf6429b25de116b))

## [18.20.1](https://github.com/andymai/brepjs/compare/brepjs-v18.20.0...brepjs-v18.20.1) (2026-05-20)

### Performance Improvements

- **csg:** add benchmarks + assertion-grade perf invariants ([#1039](https://github.com/andymai/brepjs/issues/1039)) ([63231d0](https://github.com/andymai/brepjs/commit/63231d0b493b9dee1bd44c6acb77882c58b4ec16))

## [18.20.0](https://github.com/andymai/brepjs/compare/brepjs-v18.19.0...brepjs-v18.20.0) (2026-05-20)

### Features

- **booleans:** add fuseAllBisect / cutAllBisect with telemetry ([#1040](https://github.com/andymai/brepjs/issues/1040)) ([ecc2408](https://github.com/andymai/brepjs/commit/ecc2408d43506c438bca66fa1ffe43a4dc75006e))

## [18.19.0](https://github.com/andymai/brepjs/compare/brepjs-v18.18.0...brepjs-v18.19.0) (2026-05-20)

### Features

- **csg:** add CSG-as-IR layer with content-addressed evaluator ([#1037](https://github.com/andymai/brepjs/issues/1037)) ([a739839](https://github.com/andymai/brepjs/commit/a7398392e13480f9e535fe9fda5cf8cca27e6701))

## [18.18.0](https://github.com/andymai/brepjs/compare/brepjs-v18.17.0...brepjs-v18.18.0) (2026-05-19)

### Features

- **brepkit:** honor xDir in makeEllipseEdge via native makeEllipseEdgeWithRef ([#1034](https://github.com/andymai/brepjs/issues/1034)) ([6755801](https://github.com/andymai/brepjs/commit/675580129111f7d80e43d9535940050e787c1bf1))

## [18.17.0](https://github.com/andymai/brepjs/compare/brepjs-v18.16.0...brepjs-v18.17.0) (2026-05-19)

### Features

- **brepkit:** bump brepkit-wasm 2.88.0 → 2.88.1 + match new EmptyResult error format ([#1032](https://github.com/andymai/brepjs/issues/1032)) ([58ef0b8](https://github.com/andymai/brepjs/commit/58ef0b8f3299c446d4f156dc3e9591eb918eedcf))

## [18.16.0](https://github.com/andymai/brepjs/compare/brepjs-v18.15.0...brepjs-v18.16.0) (2026-05-19)

### Features

- **brepkit:** handle empty-result boolean operations as identity ([#1030](https://github.com/andymai/brepjs/issues/1030)) ([528c316](https://github.com/andymai/brepjs/commit/528c3166cde24c2aaa0562baffff841884e7d25a))

## [18.15.0](https://github.com/andymai/brepjs/compare/brepjs-v18.14.3...brepjs-v18.15.0) (2026-05-19)

### Features

- **brepkit:** use native makeCircleEdge / makeEllipseEdge bindings ([#1028](https://github.com/andymai/brepjs/issues/1028)) ([f9fa7a4](https://github.com/andymai/brepjs/commit/f9fa7a4295595f3e74b567e69ba33d4b8db70497))

## [18.14.3](https://github.com/andymai/brepjs/compare/brepjs-v18.14.2...brepjs-v18.14.3) (2026-05-18)

### Bug Fixes

- **build:** exclude declaration source maps from npm package ([#1024](https://github.com/andymai/brepjs/issues/1024)) ([83d9252](https://github.com/andymai/brepjs/commit/83d92527bd5e34b5ea0e0d93dbf95223755e0cfa))

## [18.14.2](https://github.com/andymai/brepjs/compare/brepjs-v18.14.1...brepjs-v18.14.2) (2026-05-18)

### Bug Fixes

- **ci:** install tsx directly in docs workflow ([#1022](https://github.com/andymai/brepjs/issues/1022)) ([565ca35](https://github.com/andymai/brepjs/commit/565ca35247105bf5b8ef1f3bf92da6ba7e24c771))

## [18.14.1](https://github.com/andymai/brepjs/compare/brepjs-v18.14.0...brepjs-v18.14.1) (2026-05-18)

### Bug Fixes

- **ci:** pin tsx version in docs workflow to fix npx auto-download failure ([#1020](https://github.com/andymai/brepjs/issues/1020)) ([591c935](https://github.com/andymai/brepjs/commit/591c935c43160f81224cc81423a89a02b285ec57))

## [18.14.0](https://github.com/andymai/brepjs/compare/brepjs-v18.13.0...brepjs-v18.14.0) (2026-05-18)

### Features

- **brepkit:** land H section multi-wire + F evolution close-tied match ([#1016](https://github.com/andymai/brepjs/issues/1016)) ([419078e](https://github.com/andymai/brepjs/commit/419078e5f81b679e2621d290aacf93598b75fabf))

## [18.13.0](https://github.com/andymai/brepjs/compare/brepjs-v18.12.0...brepjs-v18.13.0) (2026-05-17)

### Features

- **docs:** animate exploded Hill-tetrahedron cube in the home hero ([#1007](https://github.com/andymai/brepjs/issues/1007)) ([aa28381](https://github.com/andymai/brepjs/commit/aa28381d062f36a1397092b879b192ee640e772a))

## [18.12.0](https://github.com/andymai/brepjs/compare/brepjs-v18.11.0...brepjs-v18.12.0) (2026-05-17)

### Features

- **playground:** add Hill tetrahedron examples and per-shape coloring ([#1005](https://github.com/andymai/brepjs/issues/1005)) ([2b16fb6](https://github.com/andymai/brepjs/commit/2b16fb64aea8626e0612c807562d58293b15c608))

## [18.11.0](https://github.com/andymai/brepjs/compare/brepjs-v18.10.2...brepjs-v18.11.0) (2026-05-10)

### Features

- **gear:** apply Dolan-Broghamer K_f to Lewis root stress ([#996](https://github.com/andymai/brepjs/issues/996)) ([057f7fd](https://github.com/andymai/brepjs/commit/057f7fd61694bc0c2d6e38822c611507ebd71883))

## [18.10.2](https://github.com/andymai/brepjs/compare/brepjs-v18.10.1...brepjs-v18.10.2) (2026-05-10)

### Bug Fixes

- **gear:** silence Lewis-shift caveat under threshold; reorder metric compute ([#994](https://github.com/andymai/brepjs/issues/994)) ([1d62735](https://github.com/andymai/brepjs/commit/1d627358bb3779c2fa2f07492285e3aa1456e254))

## [18.10.1](https://github.com/andymai/brepjs/compare/brepjs-v18.10.0...brepjs-v18.10.1) (2026-05-10)

### Bug Fixes

- **gear+ci:** hoist threshold const, scope undercut to external, validate samples ([#990](https://github.com/andymai/brepjs/issues/990)) ([1b75299](https://github.com/andymai/brepjs/commit/1b752999cd125a8d60ba55b59c7f13e7579ff052))

## [18.10.0](https://github.com/andymai/brepjs/compare/brepjs-v18.9.0...brepjs-v18.10.0) (2026-05-10)

### Features

- **gear:** add per-gear diagnostics for solo external/internal gears ([#987](https://github.com/andymai/brepjs/issues/987)) ([71dae06](https://github.com/andymai/brepjs/commit/71dae06111a97a615aaa26c8238de438eb4311cc))

## [18.9.0](https://github.com/andymai/brepjs/compare/brepjs-v18.8.1...brepjs-v18.9.0) (2026-05-10)

### Features

- **gear:** add planetPlacements for instanced planet rendering ([#984](https://github.com/andymai/brepjs/issues/984)) ([3766fa6](https://github.com/andymai/brepjs/commit/3766fa6f4f2dfeeeb0ad8b75e179355b7e890f49))

## [18.8.1](https://github.com/andymai/brepjs/compare/brepjs-v18.8.0...brepjs-v18.8.1) (2026-05-10)

### Bug Fixes

- **gear:** dispose sun/planet solids on planetary error paths ([#980](https://github.com/andymai/brepjs/issues/980)) ([e6847a2](https://github.com/andymai/brepjs/commit/e6847a2734157a814b655c9b5899f991a88c9d39))

## [18.8.0](https://github.com/andymai/brepjs/compare/brepjs-v18.7.3...brepjs-v18.8.0) (2026-05-10)

### Features

- **gear:** add planetary gear module with diagnostics and mesh metrics ([#977](https://github.com/andymai/brepjs/issues/977)) ([4900323](https://github.com/andymai/brepjs/commit/4900323e856734537d7ac35ea12a45e83148e5fa))

## [18.7.3](https://github.com/andymai/brepjs/compare/brepjs-v18.7.2...brepjs-v18.7.3) (2026-05-10)

### Bug Fixes

- **playground:** pin @types/three to 0.184.0 to dedupe with transitive copies ([#973](https://github.com/andymai/brepjs/issues/973)) ([28888f7](https://github.com/andymai/brepjs/commit/28888f7ac1edec6dafdb531fbfcb6f8e866c65b5))

## [18.7.2](https://github.com/andymai/brepjs/compare/brepjs-v18.7.1...brepjs-v18.7.2) (2026-05-10)

### Bug Fixes

- **docs/tests:** make doc-test runner actually exercise snippets, switch to opt-in ([#969](https://github.com/andymai/brepjs/issues/969)) ([df31120](https://github.com/andymai/brepjs/commit/df311207f7dfd2a32ffe77b3c4ab814c2225494f))

## [18.7.1](https://github.com/andymai/brepjs/compare/brepjs-v18.7.0...brepjs-v18.7.1) (2026-05-10)

### Bug Fixes

- **sketching:** restore runtime exports for Sketcher classes ([#960](https://github.com/andymai/brepjs/issues/960)) ([96ef7b5](https://github.com/andymai/brepjs/commit/96ef7b57b8d4b7fc6eb7990038cd4d5c05824439))

## [18.7.0](https://github.com/andymai/brepjs/compare/brepjs-v18.6.1...brepjs-v18.7.0) (2026-05-09)

### Features

- **api:** add text and projection subpath barrels ([#945](https://github.com/andymai/brepjs/issues/945)) ([515bff4](https://github.com/andymai/brepjs/commit/515bff420d2f478e97aec7444a502eafb43e6bf0))

## [18.6.1](https://github.com/andymai/brepjs/compare/brepjs-v18.6.0...brepjs-v18.6.1) (2026-05-09)

### Bug Fixes

- **kernel:** revert geometry2d hot-path wasmIndex calls (perf regression) ([#942](https://github.com/andymai/brepjs/issues/942)) ([316d9fc](https://github.com/andymai/brepjs/commit/316d9fcf1a14f4fa16d1e544342b47f7756f0c28))

## [18.6.0](https://github.com/andymai/brepjs/compare/brepjs-v18.5.3...brepjs-v18.6.0) (2026-05-08)

### Features

- **check-patterns:** content-based fingerprints stable under line shifts ([#915](https://github.com/andymai/brepjs/issues/915)) ([5adfb2d](https://github.com/andymai/brepjs/commit/5adfb2d3b357df193a6b51d2ab2ac8adef4dcc64))

## [18.5.3](https://github.com/andymai/brepjs/compare/brepjs-v18.5.2...brepjs-v18.5.3) (2026-05-08)

### Bug Fixes

- **occt-wasm:** lift arcs via 3-point makeArcEdge to share endpoints ([#912](https://github.com/andymai/brepjs/issues/912)) ([92e9c51](https://github.com/andymai/brepjs/commit/92e9c51c3fbde3dbe976d21a33cfd100185bf4de))

## [18.5.2](https://github.com/andymai/brepjs/compare/brepjs-v18.5.1...brepjs-v18.5.2) (2026-05-08)

### Bug Fixes

- **playground:** camera presets in orthographic projection ([#905](https://github.com/andymai/brepjs/issues/905)) ([59e96a2](https://github.com/andymai/brepjs/commit/59e96a2a9dcb2c989c3d9274d2b539718c5dabf4))

## [18.5.1](https://github.com/andymai/brepjs/compare/brepjs-v18.5.0...brepjs-v18.5.1) (2026-05-08)

### Bug Fixes

- **docs:** unwrap measureVolume/Area/Length and break out playground links ([#903](https://github.com/andymai/brepjs/issues/903)) ([0510f42](https://github.com/andymai/brepjs/commit/0510f42eda3bbb4b09ae0fa5a46652792399cbfb))

## [18.5.0](https://github.com/andymai/brepjs/compare/brepjs-v18.4.1...brepjs-v18.5.0) (2026-05-08)

### Features

- **site:** add vercel web analytics to docs and playground ([#901](https://github.com/andymai/brepjs/issues/901)) ([53a67b2](https://github.com/andymai/brepjs/commit/53a67b29b9cc28315bdb79b51d0f84acb60f560f))

## [18.4.1](https://github.com/andymai/brepjs/compare/brepjs-v18.4.0...brepjs-v18.4.1) (2026-05-08)

### Bug Fixes

- **playground:** transpile user TypeScript and stop pinning stale defaults ([#893](https://github.com/andymai/brepjs/issues/893)) ([171f032](https://github.com/andymai/brepjs/commit/171f032a7214cba003a26a9b7036d3e65ab2a8bd))

## [18.4.0](https://github.com/andymai/brepjs/compare/brepjs-v18.3.2...brepjs-v18.4.0) (2026-05-07)

### Features

- **meta:** add OG images and per-page social meta ([#892](https://github.com/andymai/brepjs/issues/892)) ([0e2f88a](https://github.com/andymai/brepjs/commit/0e2f88ae1cf37d504d5fe9f556d424a07a0d4e3f))

## [18.3.2](https://github.com/andymai/brepjs/compare/brepjs-v18.3.1...brepjs-v18.3.2) (2026-05-07)

### Bug Fixes

- **playground:** correct doc links + strict-TS-clean default snippet ([#884](https://github.com/andymai/brepjs/issues/884)) ([68d11d8](https://github.com/andymai/brepjs/commit/68d11d8526735113af3c2881e0ebf695ab4fc267))

## [18.3.1](https://github.com/andymai/brepjs/compare/brepjs-v18.3.0...brepjs-v18.3.1) (2026-05-07)

### Bug Fixes

- **playground:** force HTML revalidation so deploys aren't shadowed by browser cache ([#882](https://github.com/andymai/brepjs/issues/882)) ([b0fb229](https://github.com/andymai/brepjs/commit/b0fb229c7cccd3ad190e207a36441121a8fdc8fa))

## [18.3.0](https://github.com/andymai/brepjs/compare/brepjs-v18.2.0...brepjs-v18.3.0) (2026-05-07)

### Features

- **playground:** studio-style polish for selection, viewport, and shortcuts ([#858](https://github.com/andymai/brepjs/issues/858)) ([fbee21d](https://github.com/andymai/brepjs/commit/fbee21d5db0a248af0c16ad83114aa8aeed65a09))

## [18.2.0](https://github.com/andymai/brepjs/compare/brepjs-v18.1.3...brepjs-v18.2.0) (2026-05-07)

### Features

- **playground:** click a face or edge to copy its finder predicate ([#856](https://github.com/andymai/brepjs/issues/856)) ([05b03fb](https://github.com/andymai/brepjs/commit/05b03fbb59b19d7b272d4894d45a9f47e5094f47))

## [18.1.3](https://github.com/andymai/brepjs/compare/brepjs-v18.1.2...brepjs-v18.1.3) (2026-05-07)

### Bug Fixes

- **playground:** evaluate user code as ES modules so docs links work ([#854](https://github.com/andymai/brepjs/issues/854)) ([9776ba6](https://github.com/andymai/brepjs/commit/9776ba62ade694eeed818bd9a0af1cefd666113d))

## [18.1.2](https://github.com/andymai/brepjs/compare/brepjs-v18.1.1...brepjs-v18.1.2) (2026-05-06)

### Bug Fixes

- **ci:** install Chrome explicitly for smoke ([#840](https://github.com/andymai/brepjs/issues/840)) ([c5e9f07](https://github.com/andymai/brepjs/commit/c5e9f079e0c0d93008f037b2789d0a7329b876bc))

## [18.1.1](https://github.com/andymai/brepjs/compare/brepjs-v18.1.0...brepjs-v18.1.1) (2026-05-06)

### Bug Fixes

- **ci:** skip lifecycle scripts in smoke install ([#838](https://github.com/andymai/brepjs/issues/838)) ([ed532b4](https://github.com/andymai/brepjs/commit/ed532b4164204335e3660797a875e0a8ed9edd2a))

## [18.1.0](https://github.com/andymai/brepjs/compare/brepjs-v18.0.3...brepjs-v18.1.0) (2026-05-06)

### Features

- **ci:** playground smoke check on Vercel deploys + drop hero-mesh ([#836](https://github.com/andymai/brepjs/issues/836)) ([5cb11df](https://github.com/andymai/brepjs/commit/5cb11df948900c755815d90bb337775362e1b96d))

## [18.0.3](https://github.com/andymai/brepjs/compare/brepjs-v18.0.2...brepjs-v18.0.3) (2026-05-06)

### Bug Fixes

- **site:** allow new Function() in playground CSP ([#834](https://github.com/andymai/brepjs/issues/834)) ([fdefd23](https://github.com/andymai/brepjs/commit/fdefd2311fa7e6637d8e11d9bf05571f908a81bb))

## [18.0.2](https://github.com/andymai/brepjs/compare/brepjs-v18.0.1...brepjs-v18.0.2) (2026-05-06)

### Bug Fixes

- **site:** unbreak production playground CSP ([#832](https://github.com/andymai/brepjs/issues/832)) ([851a457](https://github.com/andymai/brepjs/commit/851a457b368c181f29d213f1516dbf23bac1a150))

## [18.0.1](https://github.com/andymai/brepjs/compare/brepjs-v18.0.0...brepjs-v18.0.1) (2026-05-06)

### Bug Fixes

- **playground:** bundled UX pass — worker, viewer, editor, shortcuts ([#828](https://github.com/andymai/brepjs/issues/828)) ([0f34ce2](https://github.com/andymai/brepjs/commit/0f34ce2cb8683e34f67524157998f48cb20d8492))

## [18.0.0](https://github.com/andymai/brepjs/compare/brepjs-v17.0.0...brepjs-v18.0.0) (2026-05-06)

### ⚠ BREAKING CHANGES

- **site:** serve docs-site at root, playground at /playground ([#827](https://github.com/andymai/brepjs/issues/827))

### Features

- **site:** serve docs-site at root, playground at /playground ([#827](https://github.com/andymai/brepjs/issues/827)) ([3607d11](https://github.com/andymai/brepjs/commit/3607d11db9abd8e5f97ac09d50d3f5e04bc4ef24))

## [17.0.0](https://github.com/andymai/brepjs/compare/brepjs-v16.0.0...brepjs-v17.0.0) (2026-05-05)

### ⚠ BREAKING CHANGES

- **occtWasm:** consume occt-wasm 3.0 — close issue #90 parity gap ([#823](https://github.com/andymai/brepjs/issues/823))

### Features

- **occtWasm:** consume occt-wasm 3.0 — close issue [#90](https://github.com/andymai/brepjs/issues/90) parity gap ([#823](https://github.com/andymai/brepjs/issues/823)) ([fb2ff35](https://github.com/andymai/brepjs/commit/fb2ff357efa0f2354c993d1c37fbcf696bb0c288))

### Bug Fixes

- **deps:** update package-lock to occt-wasm@2.0.0 ([#819](https://github.com/andymai/brepjs/issues/819)) ([28341d7](https://github.com/andymai/brepjs/commit/28341d750b9f664a23659b580a531fce7d4e3194))

## [16.0.0](https://github.com/andymai/brepjs/compare/brepjs-v15.7.1...brepjs-v16.0.0) (2026-05-05)

### ⚠ BREAKING CHANGES

- **occt-wasm:** consume occt-wasm 2.0 facade for parity with occt kernel ([#817](https://github.com/andymai/brepjs/issues/817))

### Features

- **occt-wasm:** consume occt-wasm 2.0 facade for parity with occt kernel ([#817](https://github.com/andymai/brepjs/issues/817)) ([d286841](https://github.com/andymai/brepjs/commit/d28684169ac0dc248bc5ea836f594ff46089c3dd))

## [15.7.1](https://github.com/andymai/brepjs/compare/brepjs-v15.7.0...brepjs-v15.7.1) (2026-05-04)

### Bug Fixes

- **deps:** pin opentype.js to 1.3.4 ([#815](https://github.com/andymai/brepjs/issues/815)) ([f2e5550](https://github.com/andymai/brepjs/commit/f2e555047d5ca6209904804424c6d61a8d2500f4))

## [15.7.0](https://github.com/andymai/brepjs/compare/brepjs-v15.6.2...brepjs-v15.7.0) (2026-05-01)

### Features

- **site:** match gridfinity bin-designer 3D preview look-and-feel ([#811](https://github.com/andymai/brepjs/issues/811)) ([4417b9f](https://github.com/andymai/brepjs/commit/4417b9f229268eaa02c6700acf11446d500db841))

## [15.6.2](https://github.com/andymai/brepjs/compare/brepjs-v15.6.1...brepjs-v15.6.2) (2026-04-30)

### Bug Fixes

- **kernel:** real witness points, principal directions, surface centroid in occt-wasm ([#809](https://github.com/andymai/brepjs/issues/809)) ([7df8a3d](https://github.com/andymai/brepjs/commit/7df8a3d3aaa3a56952733ecd38eef5080624f74c))

## [15.6.1](https://github.com/andymai/brepjs/compare/brepjs-v15.6.0...brepjs-v15.6.1) (2026-04-21)

### Bug Fixes

- **kernel:** real per-face evolution in occt-wasm applyComposedTransformWithHistory ([#801](https://github.com/andymai/brepjs/issues/801)) ([569f05c](https://github.com/andymai/brepjs/commit/569f05ccaa5c1adc58aa1e6171cc2254e40f836e))

## [15.6.0](https://github.com/andymai/brepjs/compare/brepjs-v15.5.0...brepjs-v15.6.0) (2026-04-21)

### Features

- **kernel:** implement createPoint2d/Direction2d/Vector2d on occt-wasm ([#798](https://github.com/andymai/brepjs/issues/798)) ([dab2992](https://github.com/andymai/brepjs/commit/dab2992d9b76ac2fa96b0ea917d9d100a3e55f60))

## [15.5.0](https://github.com/andymai/brepjs/compare/brepjs-v15.4.0...brepjs-v15.5.0) (2026-04-21)

### Features

- **kernel:** implement exportGLB on occt-wasm ([#796](https://github.com/andymai/brepjs/issues/796)) ([0a38eeb](https://github.com/andymai/brepjs/commit/0a38eebb3a2fd788219f2c581dc26a7856a33e2c))
- **kernel:** implement exportPLY on occt-wasm ([#794](https://github.com/andymai/brepjs/issues/794)) ([4b1e9c5](https://github.com/andymai/brepjs/commit/4b1e9c5f03c511c9eaa60d623c807431206b9875))

## [15.4.0](https://github.com/andymai/brepjs/compare/brepjs-v15.3.0...brepjs-v15.4.0) (2026-04-21)

### Features

- **kernel:** implement exportOBJ on occt-wasm ([#792](https://github.com/andymai/brepjs/issues/792)) ([cabaf66](https://github.com/andymai/brepjs/commit/cabaf6676f5f2eec6affbcdf18b2f323866afe15))

## [15.3.0](https://github.com/andymai/brepjs/compare/brepjs-v15.2.12...brepjs-v15.3.0) (2026-04-21)

### Features

- **kernel:** implement exportSTEP{Assembly,Configured} on occt-wasm ([#790](https://github.com/andymai/brepjs/issues/790)) ([99676ba](https://github.com/andymai/brepjs/commit/99676ba93f42c35e70f34bfd11e1862dbdbd0bc5))

## [15.2.12](https://github.com/andymai/brepjs/compare/brepjs-v15.2.11...brepjs-v15.2.12) (2026-04-21)

### Bug Fixes

- **kernel:** apply direction rotation in occt-wasm makeCone/makeTorus ([#788](https://github.com/andymai/brepjs/issues/788)) ([2d19802](https://github.com/andymai/brepjs/commit/2d19802648a6327b49d04599e293c2325115a103))

## [15.2.11](https://github.com/andymai/brepjs/compare/brepjs-v15.2.10...brepjs-v15.2.11) (2026-04-13)

### Bug Fixes

- **operations:** fix pocket/boss positioning and extrude validation ([#783](https://github.com/andymai/brepjs/issues/783)) ([b6e916c](https://github.com/andymai/brepjs/commit/b6e916ca25edabc3bf6b1202e607660a6cfd6a51))

## [15.2.10](https://github.com/andymai/brepjs/compare/brepjs-v15.2.9...brepjs-v15.2.10) (2026-04-13)

### Bug Fixes

- **operations:** fix geometry bugs in sweep and loft pipeline ([#781](https://github.com/andymai/brepjs/issues/781)) ([99fb83f](https://github.com/andymai/brepjs/commit/99fb83fd47799699304a10be884fe57f49b21942))

## [15.2.9](https://github.com/andymai/brepjs/compare/brepjs-v15.2.8...brepjs-v15.2.9) (2026-04-13)

### Bug Fixes

- **operations:** use consistent 1e-10 threshold in buildLawFromProfile ([#779](https://github.com/andymai/brepjs/issues/779)) ([3c5b4b6](https://github.com/andymai/brepjs/commit/3c5b4b64f4fd3ed1e9418a260a488784bb481c22))

## [15.2.8](https://github.com/andymai/brepjs/compare/brepjs-v15.2.7...brepjs-v15.2.8) (2026-04-13)

### Bug Fixes

- improve error handling across operations and queries ([#777](https://github.com/andymai/brepjs/issues/777)) ([05caf20](https://github.com/andymai/brepjs/commit/05caf207b0de06eb9971a564d4530105be16d7a9))

## [15.2.7](https://github.com/andymai/brepjs/compare/brepjs-v15.2.6...brepjs-v15.2.7) (2026-04-13)

### Bug Fixes

- **sketching:** remove redundant Math.abs() on positive radii ([#775](https://github.com/andymai/brepjs/issues/775)) ([1005c17](https://github.com/andymai/brepjs/commit/1005c17df5b75c87aed1d9c278f70b847692f9ed))

## [15.2.6](https://github.com/andymai/brepjs/compare/brepjs-v15.2.5...brepjs-v15.2.6) (2026-04-13)

### Bug Fixes

- replace exact float equality with tolerance-based geometry checks ([#773](https://github.com/andymai/brepjs/issues/773)) ([2a86f92](https://github.com/andymai/brepjs/commit/2a86f9267c639cf5428c25e7a254f235b894ef77))

## [15.2.5](https://github.com/andymai/brepjs/compare/brepjs-v15.2.4...brepjs-v15.2.5) (2026-04-07)

### Bug Fixes

- **site:** unbreak Monaco type checking in playground ([#761](https://github.com/andymai/brepjs/issues/761) follow-up) ([#767](https://github.com/andymai/brepjs/issues/767)) ([e3399e6](https://github.com/andymai/brepjs/commit/e3399e6eade5f809d0abd24051bdc9c0aa6ac5b9))

## [15.2.4](https://github.com/andymai/brepjs/compare/brepjs-v15.2.3...brepjs-v15.2.4) (2026-03-30)

### Bug Fixes

- **sketching:** revert sweepSketch xDir sign to restore gridfinity lip geometry ([#759](https://github.com/andymai/brepjs/issues/759)) ([292bcb2](https://github.com/andymai/brepjs/commit/292bcb2dc5ac31d47400506fcbddfd1de3a89796))

## [15.2.3](https://github.com/andymai/brepjs/compare/brepjs-v15.2.2...brepjs-v15.2.3) (2026-03-30)

### Bug Fixes

- **sketching:** revert sweepSketch xDir sign that broke lip geometry ([#757](https://github.com/andymai/brepjs/issues/757)) ([7bbad86](https://github.com/andymai/brepjs/commit/7bbad861881e9611a8a84698f79e9f5f18809e7d))

## [15.2.2](https://github.com/andymai/brepjs/compare/brepjs-v15.2.1...brepjs-v15.2.2) (2026-03-30)

### Bug Fixes

- **sketching:** correct sweepSketch xDir to sweep profiles inward ([#754](https://github.com/andymai/brepjs/issues/754)) ([839dca4](https://github.com/andymai/brepjs/commit/839dca45d531ba8540e2dcb58c87742f201f5c3f)), closes [#753](https://github.com/andymai/brepjs/issues/753)

## [15.2.1](https://github.com/andymai/brepjs/compare/brepjs-v15.2.0...brepjs-v15.2.1) (2026-03-30)

### Bug Fixes

- **kernel:** restore pure-TS geometry2d for OCCT 2D ops ([#751](https://github.com/andymai/brepjs/issues/751)) ([954cc2e](https://github.com/andymai/brepjs/commit/954cc2e322641b6a4c388a09438213ec754a6609))

## [15.2.0](https://github.com/andymai/brepjs/compare/brepjs-v15.1.13...brepjs-v15.2.0) (2026-03-30)

### Features

- **ci:** add performance regression gate ([#748](https://github.com/andymai/brepjs/issues/748)) ([ebf99eb](https://github.com/andymai/brepjs/commit/ebf99ebeb2e8d6a23831cc20f63e4bf616107266))

## [15.1.13](https://github.com/andymai/brepjs/compare/brepjs-v15.1.12...brepjs-v15.1.13) (2026-03-30)

### Bug Fixes

- **sketching:** handle Sketches return in sweepSketch callback ([#746](https://github.com/andymai/brepjs/issues/746)) ([b3294e5](https://github.com/andymai/brepjs/commit/b3294e512d864e52a03cd1a12b40f5147555cbe4)), closes [#744](https://github.com/andymai/brepjs/issues/744)

## [15.1.12](https://github.com/andymai/brepjs/compare/brepjs-v15.1.11...brepjs-v15.1.12) (2026-03-30)

### Bug Fixes

- **perf:** revert [#700](https://github.com/andymai/brepjs/issues/700) and [#701](https://github.com/andymai/brepjs/issues/701) to resolve 33% regression ([#742](https://github.com/andymai/brepjs/issues/742)) ([54374a7](https://github.com/andymai/brepjs/commit/54374a729a1472949d9c3718635cafe30c6d139f)), closes [#740](https://github.com/andymai/brepjs/issues/740)

## [15.1.11](https://github.com/andymai/brepjs/compare/brepjs-v15.1.10...brepjs-v15.1.11) (2026-03-30)

### Bug Fixes

- **boolean:** retry without history when OCCT boolean produces null result ([#738](https://github.com/andymai/brepjs/issues/738)) ([53bb3f1](https://github.com/andymai/brepjs/commit/53bb3f1499b80af5e40704ab5ae1a67a0d099509))

## [15.1.10](https://github.com/andymai/brepjs/compare/brepjs-v15.1.9...brepjs-v15.1.10) (2026-03-29)

### Bug Fixes

- **2d:** remaining correctness, performance, and API fixes ([#736](https://github.com/andymai/brepjs/issues/736)) ([fd57968](https://github.com/andymai/brepjs/commit/fd57968e97e83c3d4d1335ae01ef09e21f9d658c))

## [15.1.9](https://github.com/andymai/brepjs/compare/brepjs-v15.1.8...brepjs-v15.1.9) (2026-03-29)

### Bug Fixes

- **2d:** correctness, performance, and robustness fixes for 2D geometry ([#734](https://github.com/andymai/brepjs/issues/734)) ([18e7866](https://github.com/andymai/brepjs/commit/18e7866b46ecddca9b8210facb0d627f796a8519))

## [15.1.8](https://github.com/andymai/brepjs/compare/brepjs-v15.1.7...brepjs-v15.1.8) (2026-03-29)

### Bug Fixes

- **build:** emit OcctWasmAdapter JS and add initFromOcctWasm ([#732](https://github.com/andymai/brepjs/issues/732)) ([57e574b](https://github.com/andymai/brepjs/commit/57e574b81848c196bc53901e477ad41989961583))

## [15.1.7](https://github.com/andymai/brepjs/compare/brepjs-v15.1.6...brepjs-v15.1.7) (2026-03-29)

### Bug Fixes

- **boolean:** accept OCCT boolean results with warnings ([#725](https://github.com/andymai/brepjs/issues/725)) ([f365e2c](https://github.com/andymai/brepjs/commit/f365e2c2991127cc08b6e10ca5b14188b2d77147)), closes [#724](https://github.com/andymai/brepjs/issues/724)

## [15.1.6](https://github.com/andymai/brepjs/compare/brepjs-v15.1.5...brepjs-v15.1.6) (2026-03-29)

### Bug Fixes

- **2d:** filter degenerate curves in boolean pipeline; widen occt-wasm peer dep ([#721](https://github.com/andymai/brepjs/issues/721)) ([909d1eb](https://github.com/andymai/brepjs/commit/909d1eb8419dfd01a5fc907d23fe695a6e8b748a)), closes [#719](https://github.com/andymai/brepjs/issues/719) [#720](https://github.com/andymai/brepjs/issues/720)

## [15.1.5](https://github.com/andymai/brepjs/compare/brepjs-v15.1.4...brepjs-v15.1.5) (2026-03-28)

### Bug Fixes

- **2d:** match reversed common segments in rotateToStartAtSegment ([#717](https://github.com/andymai/brepjs/issues/717)) ([fdf2e75](https://github.com/andymai/brepjs/commit/fdf2e75b9e92002df06ebca1e3bc7f8154be0049))

## [15.1.4](https://github.com/andymai/brepjs/compare/brepjs-v15.1.3...brepjs-v15.1.4) (2026-03-28)

### Bug Fixes

- **2d:** add tolerance fallback for hash-based curve lookup ([#715](https://github.com/andymai/brepjs/issues/715)) ([e94089e](https://github.com/andymai/brepjs/commit/e94089eaea23410c5a91db6ab4ee93e887aa6a92))

## [15.1.3](https://github.com/andymai/brepjs/compare/brepjs-v15.1.2...brepjs-v15.1.3) (2026-03-28)

### Bug Fixes

- **kernel:** return trimmed arcs from occt-wasm adapter ([#713](https://github.com/andymai/brepjs/issues/713)) ([cc48e4d](https://github.com/andymai/brepjs/commit/cc48e4db982ca417a3f61dff9babeb585825aafc))

## [15.1.2](https://github.com/andymai/brepjs/compare/brepjs-v15.1.1...brepjs-v15.1.2) (2026-03-28)

### Bug Fixes

- **tests:** resolve brepkit 2.43.1 test compatibility issues ([#709](https://github.com/andymai/brepjs/issues/709)) ([4310da6](https://github.com/andymai/brepjs/commit/4310da6ce9b831ceba3615ccd1c84b45c3f8b2fb))

## [15.1.1](https://github.com/andymai/brepjs/compare/brepjs-v15.1.0...brepjs-v15.1.1) (2026-03-28)

### Performance Improvements

- cache vertex positions and hash codes across WASM boundary ([#701](https://github.com/andymai/brepjs/issues/701)) ([bc8b046](https://github.com/andymai/brepjs/commit/bc8b04615241bc03bdc5f9bd22e90452b6b065cd))

## [15.1.0](https://github.com/andymai/brepjs/compare/brepjs-v15.0.0...brepjs-v15.1.0) (2026-03-28)

### Features

- **kernel:** promote occt-wasm to supported secondary kernel ([#697](https://github.com/andymai/brepjs/issues/697)) ([4ebfadf](https://github.com/andymai/brepjs/commit/4ebfadfaf0b379fa151c852360cb881e0de9bc83))

## [15.0.0](https://github.com/andymai/brepjs/compare/brepjs-v14.8.1...brepjs-v15.0.0) (2026-03-28)

### ⚠ BREAKING CHANGES

- **api:** `clone()`, `simplify()`, and `toBREP()` now return `Result<T>` instead of `T`. Use `unwrap()` to extract values.
- **types:** branded types Phase 3 — ValidSolid consumers + PlanarFace/PlanarWire ([#560](https://github.com/andymai/brepjs/issues/560))
- remove JS mesh fallback, require C++ MeshExtractor ([#429](https://github.com/andymai/brepjs/issues/429))
- topological validity phantom types for compile-time safety ([#416](https://github.com/andymai/brepjs/issues/416))
- phantom dimension types for compile-time 2D/3D safety ([#414](https://github.com/andymai/brepjs/issues/414))
- remove deprecated gcWithScope, gcWithObject, localGC ([#331](https://github.com/andymai/brepjs/issues/331))
- remove deprecated APIs and legacy types for v8.0.0

### Features

- **2d:** add functional 2D curve geometry API ([#570](https://github.com/andymai/brepjs/issues/570)) ([37b7581](https://github.com/andymai/brepjs/commit/37b75819ca95930ec307a41ad28723943d5d73ed))
- accept ShapeFinder directly in fillet/chamfer/shell ([ac5a0f5](https://github.com/andymai/brepjs/commit/ac5a0f5c207236e033cd03a79ea4d9f9b3760914))
- add .done() method to wrapper as alias for .val ([042771f](https://github.com/andymai/brepjs/commit/042771fc78bf6e9eb7901f86d94e2947e4e9e087))
- add applyMatrix for 4x4 affine transforms ([#245](https://github.com/andymai/brepjs/issues/245)) ([ea70442](https://github.com/andymai/brepjs/commit/ea70442ac7647306f3a2c79735188efdb1d125f1))
- add chamfer join type to offsetWire2D ([0612820](https://github.com/andymai/brepjs/commit/06128209d5fffd6eec704a06f62b39efd8010554))
- add composeTransforms and transformCopy API ([#231](https://github.com/andymai/brepjs/issues/231)) ([b4acf4e](https://github.com/andymai/brepjs/commit/b4acf4e1a7da25de6ad3ccc6a329eb8ace138e1d))
- add DXF import for LINE, CIRCLE, ARC entities ([57e664a](https://github.com/andymai/brepjs/commit/57e664a1cf10bb4b4ba25ae02ca36ca3309b1cff))
- add face origin provenance tracking ([#248](https://github.com/andymai/brepjs/issues/248)) ([f01e856](https://github.com/andymai/brepjs/commit/f01e8569e627795440e40983cc2b0d87293041f6))
- add fill, section, imports, text metrics, roof, and heightmap ([#256](https://github.com/andymai/brepjs/issues/256)) ([8a55157](https://github.com/andymai/brepjs/commit/8a5515733349932f08b144f570d467046f8b5782))
- add hull and minkowski operations ([#251](https://github.com/andymai/brepjs/issues/251)) ([a5571fd](https://github.com/andymai/brepjs/commit/a5571fda422cd6781e1b16bd16deabdd379dc551))
- add OCCT error translation layer ([7c665c3](https://github.com/andymai/brepjs/commit/7c665c36f77b2d99747cfec8b221afb85a73ed56))
- add polyhedron, sweep extensions, face tags, assembly mates ([#253](https://github.com/andymai/brepjs/issues/253)) ([3e07a16](https://github.com/andymai/brepjs/commit/3e07a1647c59a32da6de45d9729dbd5b48aca823))
- add resize() for dimension-based scaling ([89344ad](https://github.com/andymai/brepjs/commit/89344ad81a8e29b43c01b348826db13bd95c60e9))
- add shape-attached colors with propagation ([06b9ca7](https://github.com/andymai/brepjs/commit/06b9ca71599f06a67fffc38e7e2a863ae1b94412))
- add suggestion field to BrepError ([781ecc9](https://github.com/andymai/brepjs/commit/781ecc9ce9b1a2eecff395d6aec4dc5748869dd4))
- add surfaceFromGrid for height-map surfaces ([bca5d9f](https://github.com/andymai/brepjs/commit/bca5d9fcfcfe958899d12e931155b90f1e76846c))
- add volumeProps() and surfaceProps() to wrapper ([85c6f41](https://github.com/andymai/brepjs/commit/85c6f41960096a7875689a32fa7f552efce0cdd5))
- API ergonomics quick wins (init, Disposable, error suggestions) ([#545](https://github.com/andymai/brepjs/issues/545)) ([b989112](https://github.com/andymai/brepjs/commit/b9891127a1a97fedb8673fa6b12c8a9e0d8b9992))
- **api:** API ergonomics quick wins — error suggestions, Result migrations, namespace re-exports ([#572](https://github.com/andymai/brepjs/issues/572)) ([4edd7ea](https://github.com/andymai/brepjs/commit/4edd7ea21c6288281eba31f2ab05789eb9731f48))
- batch C++ extractors + perf instrumentation for OCCT ([#587](https://github.com/andymai/brepjs/issues/587)) ([1d26fdc](https://github.com/andymai/brepjs/commit/1d26fdcdf7ea3d4956ee639da11bb689ee21941a))
- **bench:** support all kernels in benchmark harness ([#692](https://github.com/andymai/brepjs/issues/692)) ([8edb6cc](https://github.com/andymai/brepjs/commit/8edb6cc70cd3507e591c953ac0a18312eb7a6b3d))
- **boolean:** add booleanPipeline() for chained operations ([#632](https://github.com/andymai/brepjs/issues/632)) ([7dc239a](https://github.com/andymai/brepjs/commit/7dc239afeacb781b832fd41686e987b3bb648adb))
- **booleans:** add boolean diagnostics and pre-validation ([#562](https://github.com/andymai/brepjs/issues/562)) ([9700db0](https://github.com/andymai/brepjs/commit/9700db0d52cabab8c13de51ff66775fe2d5f1379))
- **box:** add `at` and `centered` options, deprecate `center` ([#216](https://github.com/andymai/brepjs/issues/216)) ([9c2496e](https://github.com/andymai/brepjs/commit/9c2496e8236a461f576b7eb89732ca2dc633e3a4))
- **brepkit:** unblock boolean, modifier, and compound ops tests ([#478](https://github.com/andymai/brepjs/issues/478)) ([700fd33](https://github.com/andymai/brepjs/commit/700fd33867925328398fa4bffb7c21e2af2f2c34))
- **build:** add bundle size tracking with size-limit ([#283](https://github.com/andymai/brepjs/issues/283)) ([ce0daf8](https://github.com/andymai/brepjs/commit/ce0daf8708db2cdf15db43b75260107c1c59e1b7))
- **errors:** add UNSUPPORTED error kind for capability gaps ([#424](https://github.com/andymai/brepjs/issues/424)) ([168e900](https://github.com/andymai/brepjs/commit/168e9004ecfbda44a62244cc0b513f61ec74033b))
- **evolution:** expose shape evolution API for face tracking ([#564](https://github.com/andymai/brepjs/issues/564)) ([43b9309](https://github.com/andymai/brepjs/commit/43b930900e614a7f1f6b334e0f771aa388a54375))
- expose hidden kernel capabilities (quick wins) ([#563](https://github.com/andymai/brepjs/issues/563)) ([eccc66b](https://github.com/andymai/brepjs/commit/eccc66bf4ec72bd50d216ed5d8d13986fa4a952d))
- **io:** 3MF color/material round-trip, stress tests, concurrent export safety ([#542](https://github.com/andymai/brepjs/issues/542)) ([aacaa74](https://github.com/andymai/brepjs/commit/aacaa7444b2529476995bee1e91d4ee23e3c46b9))
- **kernel:** add BrepkitAdapter for brepkit WASM kernel ([#334](https://github.com/andymai/brepjs/issues/334)) ([e015434](https://github.com/andymai/brepjs/commit/e0154349be8fe4569f3c88344d1878d5bd35220c))
- **kernel:** add BrepkitKernel type interface for WASM exports ([#336](https://github.com/andymai/brepjs/issues/336)) ([b57ebab](https://github.com/andymai/brepjs/commit/b57ebabbbd1bd405f43f3e2c09eb1ec890d96ba7))
- **kernel:** add one-time warnings for brepkit silent degradations (ADR-0006) ([#435](https://github.com/andymai/brepjs/issues/435)) ([37b8437](https://github.com/andymai/brepjs/commit/37b843774bb812d199dd8fdd5d0f374ad700b01f))
- **kernel:** close brepkit parity gaps and unblock 118 tests ([#523](https://github.com/andymai/brepjs/issues/523)) ([0461846](https://github.com/andymai/brepjs/commit/046184655f35a6d2c8c2672a4077c439fa8698d7))
- **kernel:** delegate makeTangentArc to brepkit-wasm 1.1.0 ([#507](https://github.com/andymai/brepjs/issues/507)) ([6cec1a7](https://github.com/andymai/brepjs/commit/6cec1a7d5b123b03459495467dcfdc6d34321b19))
- **kernel:** integrate brepkit-wasm 0.4.3 ([#381](https://github.com/andymai/brepjs/issues/381)) ([3986ec4](https://github.com/andymai/brepjs/commit/3986ec41c16c1737619ef0df4a6ce73b74696f20))
- **kernel:** integrate brepkit-wasm 0.5.2 — 89 remaining failures ([#389](https://github.com/andymai/brepjs/issues/389)) ([a93e336](https://github.com/andymai/brepjs/commit/a93e3360c1a56c3e05595b5402d389e332d61097))
- **kernel:** promote batch ops to KernelAdapter, upgrade brepkit-wasm 2.5.0 ([#536](https://github.com/andymai/brepjs/issues/536)) ([e6c7f84](https://github.com/andymai/brepjs/commit/e6c7f84d400d814b1fc8c03e3dc2251033a4d4de))
- **kernel:** wire remaining brepkit-wasm 1.0.5 capabilities ([#467](https://github.com/andymai/brepjs/issues/467)) ([48fc97b](https://github.com/andymai/brepjs/commit/48fc97b4206d41f3c7abde563a58a0630ac11c94))
- **kernel:** wire remaining brepkit-wasm capabilities ([#464](https://github.com/andymai/brepjs/issues/464)) ([fdcbd57](https://github.com/andymai/brepjs/commit/fdcbd574f206020afe95b0b516bce2babec11eca))
- **mesh:** progressive LOD + batch mesh C++ class ([#641](https://github.com/andymai/brepjs/issues/641)) ([fb78946](https://github.com/andymai/brepjs/commit/fb789467f995311e904748871496856f8154ea11))
- **nurbs:** add NURBS read-only introspection ([#565](https://github.com/andymai/brepjs/issues/565)) ([325c7f9](https://github.com/andymai/brepjs/commit/325c7f906e3bc6f130b1e31fe30d5c1b0d0f436e))
- occt-wasm kernel adapter (98.2% test parity) ([9c1362c](https://github.com/andymai/brepjs/commit/9c1362c4fb5bad936db892a7b7f3d298fd1a00be))
- **occtWasm:** wire importSTL adapter method ([#691](https://github.com/andymai/brepjs/issues/691)) ([942572f](https://github.com/andymai/brepjs/commit/942572ffeabaedd6651f9ef4e4dd1fd5a78c2807))
- phantom dimension types for compile-time 2D/3D safety ([#414](https://github.com/andymai/brepjs/issues/414)) ([5542915](https://github.com/andymai/brepjs/commit/5542915759feea35dc1f5c7e99e540341dec2138))
- phase 4 capability audit with behavioral diff matrix and parity tests (ADR-0006) ([#433](https://github.com/andymai/brepjs/issues/433)) ([664a5af](https://github.com/andymai/brepjs/commit/664a5af55cedeb61ff855102ca7a6cc616af0fb4))
- **playground:** add automatic worker crash recovery ([0f66d61](https://github.com/andymai/brepjs/commit/0f66d615739f2502fb013ad1d16c1174c34acc3d))
- **playground:** add execution cancellation for iterative editing ([1d5a1a5](https://github.com/andymai/brepjs/commit/1d5a1a5bf09a5a879b8c7414c908bc3491808527))
- pre-commit hook improvements to close quality gaps and improve performance ([#195](https://github.com/andymai/brepjs/issues/195)) ([c2fa973](https://github.com/andymai/brepjs/commit/c2fa973482f590843eeeab7c196da99cbb332f70))
- remove deprecated APIs and legacy types for v8.0.0 ([a0a0995](https://github.com/andymai/brepjs/commit/a0a0995153573ebc69ea10f91c6418a916ef9afb))
- remove deprecated gcWithScope, gcWithObject, localGC ([#331](https://github.com/andymai/brepjs/issues/331)) ([d7e33e5](https://github.com/andymai/brepjs/commit/d7e33e50ad8225ff4fbafbf6adc82731e525b9c7))
- remove JS mesh fallback, require C++ MeshExtractor ([#429](https://github.com/andymai/brepjs/issues/429)) ([73c32a7](https://github.com/andymai/brepjs/commit/73c32a70b3e0025a857b007e0bcb09e46d4faff7))
- **shapeRef:** add parametric face reference system ([#578](https://github.com/andymai/brepjs/issues/578)) ([644b018](https://github.com/andymai/brepjs/commit/644b0187a35f28c1f25143b14c2e4fad669edde8))
- **site:** upgrade to brepjs v12 with precomputed gallery meshes ([#471](https://github.com/andymai/brepjs/issues/471)) ([aac07d3](https://github.com/andymai/brepjs/commit/aac07d3774f0639e5e5a4efc58b1163914dd97f9))
- **tests:** add cross-kernel test harness and agreement tests ([#346](https://github.com/andymai/brepjs/issues/346)) ([0d2ccbc](https://github.com/andymai/brepjs/commit/0d2ccbc49454174975261c8c0c3448100f7c27d9))
- **tests:** dual-kernel test matrix + brepkit-wasm 0.5.0 ([#384](https://github.com/andymai/brepjs/issues/384)) ([b9f5579](https://github.com/andymai/brepjs/commit/b9f5579e766d3eaae6ff5dcd06630311f0f8cc9c))
- topological validity phantom types for compile-time safety ([#416](https://github.com/andymai/brepjs/issues/416)) ([0b5245e](https://github.com/andymai/brepjs/commit/0b5245ea35a832a82e95514c28df63e4e77c4b0b))
- **types:** branded types Phase 3 — ValidSolid consumers + PlanarFace/PlanarWire ([#560](https://github.com/andymai/brepjs/issues/560)) ([c0607c3](https://github.com/andymai/brepjs/commit/c0607c358678a25229e580f0c1ca83b19f460c21))
- upgrade brepkit-wasm 2.26.0 → 2.33.0 ([#595](https://github.com/andymai/brepjs/issues/595)) ([9a6473b](https://github.com/andymai/brepjs/commit/9a6473b25f0599fe3472992be1648061889ceeae))
- v13 roadmap — coverage, brepkit parity, and CI fixes ([#476](https://github.com/andymai/brepjs/issues/476)) ([0c5f5b6](https://github.com/andymai/brepjs/commit/0c5f5b6194fe47c6a2fe9fc63af2607a020514b2))
- v14.0.0 — brepkit-wasm upgrade, new APIs, throw→Result ([#528](https://github.com/andymai/brepjs/issues/528)) ([7cdd20e](https://github.com/andymai/brepjs/commit/7cdd20e19eaa13c053816c07f7fbd2b4c2b2a33c))
- V8 performance features — stream STEP I/O, sweep history, KDTree, batch eval ([#615](https://github.com/andymai/brepjs/issues/615)) ([44eb71f](https://github.com/andymai/brepjs/commit/44eb71f82fbd5076cff6f24d8c0f3f90ac80999f))

### Bug Fixes

- add brepjs-opencascade ^0.15.0 to peer dependencies ([#670](https://github.com/andymai/brepjs/issues/670)) ([bf5a2c4](https://github.com/andymai/brepjs/commit/bf5a2c4d5bf4a32a4d4a61fce6775a55739ffa3a))
- add EmscriptenModuleConfig to WASM init type declarations ([#233](https://github.com/andymai/brepjs/issues/233)) ([30cabee](https://github.com/andymai/brepjs/commit/30cabeee362224ec0ba0c73a226c721fa3df608a))
- address PR review feedback from [#615](https://github.com/andymai/brepjs/issues/615), [#621](https://github.com/andymai/brepjs/issues/621), [#604](https://github.com/andymai/brepjs/issues/604) ([#623](https://github.com/andymai/brepjs/issues/623)) ([4c9a203](https://github.com/andymai/brepjs/commit/4c9a2035800cd0a7476b26b6424b708c6afdbd4d))
- address unreviewed PR comments from past week ([#407](https://github.com/andymai/brepjs/issues/407)) ([d6694b1](https://github.com/andymai/brepjs/commit/d6694b1f066dd36accab5ed211d74c9394940f31))
- **bench:** fetch V7/V8 WASM from npm instead of local paths ([#628](https://github.com/andymai/brepjs/issues/628)) ([c909db3](https://github.com/andymai/brepjs/commit/c909db3d803d0a139ad5ae95ce1727ad84f96281))
- **brepjs-opencascade:** correct license to LGPL-2.1-only ([#257](https://github.com/andymai/brepjs/issues/257)) ([a828529](https://github.com/andymai/brepjs/commit/a828529a92ba3252c62d743acbd088746305d703))
- **brepkit:** resolve 12 test failures across 6 files ([#481](https://github.com/andymai/brepjs/issues/481)) ([fb283e5](https://github.com/andymai/brepjs/commit/fb283e5d683d1a6502132b4c9376da41f00b4b1e))
- **build:** bump max package files to 600 for shapeRef module ([#583](https://github.com/andymai/brepjs/issues/583)) ([519cc9c](https://github.com/andymai/brepjs/commit/519cc9c23b1d23db5779ed17d2c7fd58f71ea9a9))
- **build:** bump package file limit to 550 ([#525](https://github.com/andymai/brepjs/issues/525)) ([058eb28](https://github.com/andymai/brepjs/commit/058eb28372ef6af56c0098304a3163131c3ef863))
- **build:** use static import for BrepkitAdapter ([#585](https://github.com/andymai/brepjs/issues/585)) ([b9ae299](https://github.com/andymai/brepjs/commit/b9ae2994f75006d2619dbc7f5a3fe7aa90766b18))
- **ci:** add --enable-exception-handling to wasm-opt ([#599](https://github.com/andymai/brepjs/issues/599)) ([a0630f9](https://github.com/andymai/brepjs/commit/a0630f967b2ff602c98001e91069688fce09360d))
- **ci:** add postinstall script to ensure WASM runtime files ([#266](https://github.com/andymai/brepjs/issues/266)) ([fd38cd3](https://github.com/andymai/brepjs/commit/fd38cd3a093e0516f95156a169913b53cd9e1680))
- **ci:** add WASM download step to release-please workflow ([#264](https://github.com/andymai/brepjs/issues/264)) ([8b77ad3](https://github.com/andymai/brepjs/commit/8b77ad3a9b94d7b2b77a0e1b58a94bee0142cb7a))
- **ci:** bump validate-pack MAX_FILES to 450 for publish ([f293ef9](https://github.com/andymai/brepjs/commit/f293ef9ade2b832f18c4afb8d62e87bbf8c90b6f))
- **ci:** ensure-wasm.sh re-downloads on version mismatch ([#621](https://github.com/andymai/brepjs/issues/621)) ([b068216](https://github.com/andymai/brepjs/commit/b0682160bf7fd8e31ddf0c6235b5dc3cbe124c40))
- **ci:** exclude brepkit adapter from coverage thresholds ([#357](https://github.com/andymai/brepjs/issues/357)) ([f490cef](https://github.com/andymai/brepjs/commit/f490cefa8c36d46fb650a1a32cb76a6a112f9c71))
- **ci:** force docker pull in publish workflow ([#656](https://github.com/andymai/brepjs/issues/656)) ([7232ff5](https://github.com/andymai/brepjs/commit/7232ff57a50b7cc468033e9845188de8a5b7a15a))
- **ci:** increase spiral-staircase example timeout ([#606](https://github.com/andymai/brepjs/issues/606)) ([c87a5b1](https://github.com/andymai/brepjs/commit/c87a5b12487d24ad1de07bb8bc0188a4c6228eb6))
- **ci:** remove broken threaded/exceptions WASM builds ([#593](https://github.com/andymai/brepjs/issues/593)) ([c506c8c](https://github.com/andymai/brepjs/commit/c506c8c55509b169a2cd08d0e5386b010a62442a))
- **ci:** skip redundant wasm-opt in publish workflow ([#601](https://github.com/andymai/brepjs/issues/601)) ([c77eea0](https://github.com/andymai/brepjs/commit/c77eea05d8c4ba609eeaf11cf140b5517dc4cc79))
- **ci:** use --registry flag in ensure-wasm.sh ([#635](https://github.com/andymai/brepjs/issues/635)) ([9c05f97](https://github.com/andymai/brepjs/commit/9c05f97e956d2e3267eecc4e9dd68eaadc493b40))
- **ci:** use curl instead of npm pack in ensure-wasm.sh ([#637](https://github.com/andymai/brepjs/issues/637)) ([314936a](https://github.com/andymai/brepjs/commit/314936a6b0fc2fa9bc5b39a90ceefff4b419eb17))
- **core:** polyfill Symbol.dispose for Safari and older browsers ([#327](https://github.com/andymai/brepjs/issues/327)) ([6cb73a7](https://github.com/andymai/brepjs/commit/6cb73a75c01d39eb2c6843e226b7c2ab8684e113)), closes [#326](https://github.com/andymai/brepjs/issues/326)
- correct six bugs found in comprehensive codebase audit ([#379](https://github.com/andymai/brepjs/issues/379)) ([30cc62f](https://github.com/andymai/brepjs/commit/30cc62fc4ec2890f024819db93ad4db6d052d31b))
- **deps:** correct brepkit-wasm version to ^0.1.0 ([#378](https://github.com/andymai/brepjs/issues/378)) ([17feeac](https://github.com/andymai/brepjs/commit/17feeac59a5fb4e116dd4f9fff736ae2c1cb7e1a))
- **deps:** declare brepjs-opencascade ^0.9.0 peer compatibility ([#368](https://github.com/andymai/brepjs/issues/368)) ([79eeb78](https://github.com/andymai/brepjs/commit/79eeb78d601c7f819b086a4123e904c0e4d8d760))
- **deps:** resolve npm audit security vulnerabilities ([#305](https://github.com/andymai/brepjs/issues/305)) ([1588306](https://github.com/andymai/brepjs/commit/15883065ca1eb8b6be76fbdea36af41423874aac))
- **deps:** trigger release for brepjs-opencascade 0.8.x peer dep support ([#269](https://github.com/andymai/brepjs/issues/269)) ([68d09ef](https://github.com/andymai/brepjs/commit/68d09ef9dd27096bf7b4c768de4e6314a68d7574))
- honor caller-provided tolerances in brepkit adapter ([#441](https://github.com/andymai/brepjs/issues/441)) ([b3d0fb9](https://github.com/andymai/brepjs/commit/b3d0fb972702b825eae96ed616011400b1ab562e))
- improve evolution chaining and geometric face matching ([#391](https://github.com/andymai/brepjs/issues/391)) ([e534472](https://github.com/andymai/brepjs/commit/e5344729171101dbcc77fa86fe1c273502898e33))
- increase stroke width on PWA icons for better visibility ([898d496](https://github.com/andymai/brepjs/commit/898d496ba641b733d404860d1415e84d6d79a986))
- **kernel:** brepkit adapter loft, sweep, and handle fixes ([#382](https://github.com/andymai/brepjs/issues/382)) ([f25bd51](https://github.com/andymai/brepjs/commit/f25bd51c55156568cdfe0bedd62f78275c1f6c48))
- **kernel:** brepkit adapter round 2 — 97 remaining failures ([#387](https://github.com/andymai/brepjs/issues/387)) ([59d5784](https://github.com/andymai/brepjs/commit/59d578423203cf1482a217082cad6cebb8fbc85c))
- **kernel:** consolidate BrepkitHandle type export ([#448](https://github.com/andymai/brepjs/issues/448)) ([4d0aed1](https://github.com/andymai/brepjs/commit/4d0aed1d0f346a6d90585c2dff01a58ebe55cbb4))
- **kernel:** declare brepkit-wasm as optional peer dependency ([#445](https://github.com/andymai/brepjs/issues/445)) ([9a5574e](https://github.com/andymai/brepjs/commit/9a5574e28f105e174bb99b809efb6c4ab84bb4bf))
- **kernel:** fix 14 brepkit adapter test failures ([#353](https://github.com/andymai/brepjs/issues/353)) ([eafd9b5](https://github.com/andymai/brepjs/commit/eafd9b544dd0d1d92af502a05cbc520925fd2f06))
- **kernel:** improve 2D curve methods with Newton refinement ([#350](https://github.com/andymai/brepjs/issues/350)) ([5b51e0d](https://github.com/andymai/brepjs/commit/5b51e0d0913e5026412b1028960c68c055665d7a))
- **kernel:** improve geometric fidelity for ellipses and surfaces ([#348](https://github.com/andymai/brepjs/issues/348)) ([cfcc5ab](https://github.com/andymai/brepjs/commit/cfcc5ab1108823111b670feafdd6ffb930f67da7))
- **kernel:** remove isValid volume fallback, add strictness JSDoc (ADR-0006) ([#439](https://github.com/andymai/brepjs/issues/439)) ([f475097](https://github.com/andymai/brepjs/commit/f4750978cf7416bdacaf005522678e3be484b7cc))
- **kernel:** remove solid-only constraints from 19 brepkit methods ([#338](https://github.com/andymai/brepjs/issues/338)) ([97415ff](https://github.com/andymai/brepjs/commit/97415ff45d73c81c2a4ea6ea86cba4cb695adf77))
- **kernel:** replace bare catch blocks with diagnostic logging ([#340](https://github.com/andymai/brepjs/issues/340)) ([3c7346b](https://github.com/andymai/brepjs/commit/3c7346bbd152995b4a453f13d4d9f4ef44312fd7))
- **kernel:** sync brepkitWasmTypes.ts with brepkit-wasm 2.5.0 .d.ts ([#540](https://github.com/andymai/brepjs/issues/540)) ([8b4603c](https://github.com/andymai/brepjs/commit/8b4603c337596eb669d8f2ca18e51d81231d6fd2))
- **kernel:** update makeBoxFromCorners for origin-corner convention ([#343](https://github.com/andymai/brepjs/issues/343)) ([801d653](https://github.com/andymai/brepjs/commit/801d653ee4af4beda645d8a1ec3307aeba0c4603))
- **kernel:** use meshEdgesAll for cross-kernel edge parity ([#491](https://github.com/andymai/brepjs/issues/491)) ([efe94b2](https://github.com/andymai/brepjs/commit/efe94b2d7859d16702197196b2f4fec91a112bca))
- **kernel:** warn on cross-kernel BREP format incompatibility (ADR-0006) ([#437](https://github.com/andymai/brepjs/issues/437)) ([a52342d](https://github.com/andymai/brepjs/commit/a52342d537d4f854ccd43442735383f03dba4036))
- **kernel:** wire up semantic WASM APIs for orientation and reversal ([#352](https://github.com/andymai/brepjs/issues/352)) ([ac2356c](https://github.com/andymai/brepjs/commit/ac2356c2532db2badee1b2836bdd4caa6187910c))
- **lint:** use strict equality in box() center normalization ([1204a95](https://github.com/andymai/brepjs/commit/1204a95d18afa5bb835953b36b5d4ee45f5122e3))
- lower line coverage threshold to 84% ([#401](https://github.com/andymai/brepjs/issues/401)) ([aa9dcec](https://github.com/andymai/brepjs/commit/aa9dcec32fd6e3911e38b760764ec6acaea5e6cf))
- move shape creation inside benchBoth closures ([#411](https://github.com/andymai/brepjs/issues/411)) ([c036c11](https://github.com/andymai/brepjs/commit/c036c11df4340620ccc0f6f435ea834302a07740))
- normalize arc angle parameters to prevent wrong-direction interpolation ([#484](https://github.com/andymai/brepjs/issues/484)) ([afaa1b5](https://github.com/andymai/brepjs/commit/afaa1b59dacdb87e8593c5e9fcb1c3720d43b778))
- occt-wasm remaining fixes (42→26 failures, 98.9%) ([d8f7bd5](https://github.com/andymai/brepjs/commit/d8f7bd5ef8af7049bf32eeb92df319156db86c8b))
- **opencascade:** add GeomLib bindings and fix V8 signature changes ([#672](https://github.com/andymai/brepjs/issues/672)) ([6281da2](https://github.com/andymai/brepjs/commit/6281da2eefdfc6ddd15bc534fbee5dcf013b631d))
- **opencascade:** custom binding compilation fix ([#645](https://github.com/andymai/brepjs/issues/645)) ([1c4a297](https://github.com/andymai/brepjs/commit/1c4a297653bb91aa9c08b4602d75748ec3390f93))
- **opencascade:** docker image with custom binding fixes ([#651](https://github.com/andymai/brepjs/issues/651)) ([6364728](https://github.com/andymai/brepjs/commit/6364728cc843636cb0d6262c9e4aa3de3e307d70))
- **opencascade:** enable -Os + LTO in Docker image ([#609](https://github.com/andymai/brepjs/issues/609)) ([5ad938b](https://github.com/andymai/brepjs/commit/5ad938beea9f3734216fa0103af9215f6bf7df05))
- **opencascade:** fix binding generator + revert to auto-gen bindings ([#679](https://github.com/andymai/brepjs/issues/679)) ([687dd7d](https://github.com/andymai/brepjs/commit/687dd7d60312c586bd258c1c6a53f8bee7ea7bcd))
- **opencascade:** manual embind wrappers for all broken V8 bindings ([#675](https://github.com/andymai/brepjs/issues/675)) ([41456e6](https://github.com/andymai/brepjs/commit/41456e60f149d660002af24ce25d4c255a7fc46f))
- **opencascade:** prevent LTO stripping of custom bindings ([#666](https://github.com/andymai/brepjs/issues/666)) ([977dd75](https://github.com/andymai/brepjs/commit/977dd757e162d6fa47152b14aa31bac4edd9ae82))
- **opencascade:** rebuild WASM with -O2+LTO ([#629](https://github.com/andymai/brepjs/issues/629)) ([c779398](https://github.com/andymai/brepjs/commit/c779398c98a2da3dcceaba62c79dc390199f6080))
- **opencascade:** replace gp_Vec3f with NCollection_Vec3&lt;float&gt; ([#662](https://github.com/andymai/brepjs/issues/662)) ([5aca24a](https://github.com/andymai/brepjs/commit/5aca24aeb2b3c1c1a45a59b804088e773a98b349))
- **opencascade:** trigger 0.15.3 rebuild ([#658](https://github.com/andymai/brepjs/issues/658)) ([58e8de9](https://github.com/andymai/brepjs/commit/58e8de9eb2253f75b49b0b076efb270f99f37cca))
- **opencascade:** trigger 0.15.4 ([#663](https://github.com/andymai/brepjs/issues/663)) ([b038f37](https://github.com/andymai/brepjs/commit/b038f379045fdfa30d9fd9bb9457dbf98ea5febd))
- overhaul benchmark suite and fix fillet/chamfer BindingError ([#409](https://github.com/andymai/brepjs/issues/409)) ([f899dc8](https://github.com/andymai/brepjs/commit/f899dc83b986fd8d0c226ee357e8f12827a7b938))
- **playground:** add runtime safety to WASM preloading and worker init ([f7bf7f8](https://github.com/andymai/brepjs/commit/f7bf7f8f2418635414776211b3f60b0c3aee48c2))
- **playground:** resolve SharedArrayBuffer and WASM loading issues ([#206](https://github.com/andymai/brepjs/issues/206)) ([84b6123](https://github.com/andymai/brepjs/commit/84b6123fa6399bc00efdebe8c1d52e1ea0e7602d))
- **plugin:** resolve critical issues for publication ([#208](https://github.com/andymai/brepjs/issues/208)) ([01df4d6](https://github.com/andymai/brepjs/commit/01df4d6567a595ceef5dd0548a3e32d721578079))
- **plugin:** simplify plugin.json to match Claude Code schema ([#211](https://github.com/andymai/brepjs/issues/211)) ([c834d85](https://github.com/andymai/brepjs/commit/c834d8546d45bc936b2501313b925118d69b3c7e))
- postinstall breaks consumer npm install ([#323](https://github.com/andymai/brepjs/issues/323)) ([9df2e10](https://github.com/andymai/brepjs/commit/9df2e1083d1727b1d5a0b936ef49a84e54e91810))
- reconcile release-please manifest for brepjs-opencascade to 0.9.0 ([#375](https://github.com/andymai/brepjs/issues/375)) ([cb4b3ca](https://github.com/andymai/brepjs/commit/cb4b3ca5d30219fcebf5a2f15e764d73e8e78762)), closes [#374](https://github.com/andymai/brepjs/issues/374)
- remove accidentally committed node_modules symlink ([#329](https://github.com/andymai/brepjs/issues/329)) ([121a656](https://github.com/andymai/brepjs/commit/121a656127b785801397f0171f5c5cc850963351))
- revert compound passthrough pending brepkit-wasm compound support ([#455](https://github.com/andymai/brepjs/issues/455)) ([a6ed8d4](https://github.com/andymai/brepjs/commit/a6ed8d407bd5fba10690212919d14109e163c2f4))
- **site:** convert manualChunks to function form for Vite 8/Rolldown ([#538](https://github.com/andymai/brepjs/issues/538)) ([c97d867](https://github.com/andymai/brepjs/commit/c97d867af5ed7e4388ee17a23adde3e429a7e883))
- **site:** fix 403 on site.webmanifest ([#299](https://github.com/andymai/brepjs/issues/299)) ([53ed288](https://github.com/andymai/brepjs/commit/53ed2883fc668dae5527aec741188dbfd4ae0aca))
- **site:** remove broken playground demos, improve mesh quality ([#259](https://github.com/andymai/brepjs/issues/259)) ([64a917c](https://github.com/andymai/brepjs/commit/64a917c3ab3bd35dce5ca65d5c23e0cd6a03a12f))
- **site:** use correct CodeQL inline suppression format ([#221](https://github.com/andymai/brepjs/issues/221)) ([a2b3c3d](https://github.com/andymai/brepjs/commit/a2b3c3de05bb8b2a9174795e7851bfe6a9ce58e3))
- systematic Uint32Array WASM interop bugs ([#355](https://github.com/andymai/brepjs/issues/355)) ([2eed241](https://github.com/andymai/brepjs/commit/2eed24134ce335056d6efc0489830fc812847e11))
- **test:** add updateRoles exact resolution test, strengthen assertions ([#581](https://github.com/andymai/brepjs/issues/581)) ([bbdffe9](https://github.com/andymai/brepjs/commit/bbdffe92bc7a7b0fee6be3b0325a675675335b41))
- **test:** correct vitest 4 config and relocate benchmark ([#281](https://github.com/andymai/brepjs/issues/281)) ([424d8f9](https://github.com/andymai/brepjs/commit/424d8f94c76352ca6038b16ea70005804fff6b58))
- **test:** resolve brepkit-wasm to Node CJS entry in vitest ([#518](https://github.com/andymai/brepjs/issues/518)) ([fe6d762](https://github.com/andymai/brepjs/commit/fe6d7620d40ab3522b20a9c725a5ddfa6eb22b82))
- **topology:** double-free in surfaceFns, resource leak in curveFns, extrude coverage ([#317](https://github.com/andymai/brepjs/issues/317)) ([bb5d050](https://github.com/andymai/brepjs/commit/bb5d0503eb9dbf6fb7df18770a55e3b4c068a69e))
- **topology:** Result adoption, DisposalScope safety, compound ops tests ([#307](https://github.com/andymai/brepjs/issues/307)) ([1ad35d9](https://github.com/andymai/brepjs/commit/1ad35d9a29dab90557ea6983d7cf726e3768347f))
- **topology:** route cutAll through kernel.cutAll for batch WASM optimization ([#459](https://github.com/andymai/brepjs/issues/459)) ([d9b3a85](https://github.com/andymai/brepjs/commit/d9b3a8548eaf8ec02c2e3453cfdbe4edf8d6a712))
- **topology:** use DisposalScope in buildBSplineSurface ([#319](https://github.com/andymai/brepjs/issues/319)) ([df7b536](https://github.com/andymai/brepjs/commit/df7b536135e283b0a2e223c42cd8285401b6db7a))
- update brepkit-wasm peer dep range to include v1.0.0 ([#454](https://github.com/andymai/brepjs/issues/454)) ([ca19fb3](https://github.com/andymai/brepjs/commit/ca19fb32308082a938fb4572d1c34a7c7b23dba1))
- use correct Bash(pattern) format in settings.json deny list ([#516](https://github.com/andymai/brepjs/issues/516)) ([ed5b527](https://github.com/andymai/brepjs/commit/ed5b5272c9fc214adc8dd2c8da2a756dd3cfd8e7))

### Performance Improvements

- add simplePipe, sweep tuning, and .fuseAll() chain API ([#225](https://github.com/andymai/brepjs/issues/225)) ([060dfe7](https://github.com/andymai/brepjs/commit/060dfe7cf4ea7d8c3a85d47eb991817987371b0b))
- batch performance optimizations for gridfinity workloads ([#362](https://github.com/andymai/brepjs/issues/362)) ([d1602bd](https://github.com/andymai/brepjs/commit/d1602bd9038c68130c2555a72d5abe80bd6b6d4e))
- **boolean:** enable OCCT-internal parallelism via SetRunParallel(true) ([9b36bcd](https://github.com/andymai/brepjs/commit/9b36bcdaf69f9a01da39eaa4131a634b8d57b695))
- evolution fast path + wasm-opt in CI ([#591](https://github.com/andymai/brepjs/issues/591)) ([c3aa610](https://github.com/andymai/brepjs/commit/c3aa610b4abd971ffccd5fbf9016e2a451ad6257))
- fast topology extraction, prewarm API, and benchmarks ([#548](https://github.com/andymai/brepjs/issues/548)) ([e6f3708](https://github.com/andymai/brepjs/commit/e6f3708225b150b1559c25a4cf520ad4f1f9b731))
- **gltf:** pre-allocate index arrays in computeMaterialLayout ([6aa09a5](https://github.com/andymai/brepjs/commit/6aa09a503336e210e4de3ac37f8569ab05591b52))
- kernel adapter overhead caching (shapeType, isValid, surfaceType) ([#694](https://github.com/andymai/brepjs/issues/694)) ([9d2377d](https://github.com/andymai/brepjs/commit/9d2377dbbfcad7037a1ffe6a4dcbcdd0c26ba669))
- **kernel:** add compoundFuse path to BrepkitAdapter.fuseAll() ([#462](https://github.com/andymai/brepjs/issues/462)) ([3d84eef](https://github.com/andymai/brepjs/commit/3d84eefbf43d9fa72f1aeaaa43fe73759fe20bcb))
- **kernel:** batch tessellation via tessellateSolidGrouped ([#450](https://github.com/andymai/brepjs/issues/450)) ([a336306](https://github.com/andymai/brepjs/commit/a336306f8e36acd63ced62781aa5fc6f6b9a22d1))
- **kernel:** cache default kernel lookup and skip empty evolution tracking ([#360](https://github.com/andymai/brepjs/issues/360)) ([d490601](https://github.com/andymai/brepjs/commit/d490601c49aa1680da688215d6e9ddfc80ef38fb))
- **kernel:** use brepkit-wasm compoundCut for batch boolean operations ([#457](https://github.com/andymai/brepjs/issues/457)) ([8f77be0](https://github.com/andymai/brepjs/commit/8f77be0045b3c32f5d728841d8495453eb87c778))
- **measurement:** cache measureVolumeProps/SurfaceProps/LinearProps results ([c8e327d](https://github.com/andymai/brepjs/commit/c8e327d14184c86aacc117dd496c23d8290b907c))
- **mesh:** change EdgeMesh.lines from number[] to Float32Array ([6275442](https://github.com/andymai/brepjs/commit/627544203ed1cfb2ae423429d60ba465d82d32f0))
- optimize adjacency, distance queries, and rectangular pattern ([#229](https://github.com/andymai/brepjs/issues/229)) ([02c4645](https://github.com/andymai/brepjs/commit/02c46457c85477f2ec2f6fa5238c2c61b7dfd5da))
- optimize OCCT engine internals ([#227](https://github.com/andymai/brepjs/issues/227)) ([ac46a92](https://github.com/andymai/brepjs/commit/ac46a928398f24e5fefd7aaccdd356634ef89bdc))
- pass compound operands directly to brepkit-wasm for batch boolean operations ([#452](https://github.com/andymai/brepjs/issues/452)) ([0f8bb43](https://github.com/andymai/brepjs/commit/0f8bb431645bd3d965f6407620d07328ecca4af6))
- **playground:** optimize code execution speed for iterative development ([c3e3325](https://github.com/andymai/brepjs/commit/c3e33254e63cc9e9265e23410865a39f01e791c8))
- **topology:** optimize sectionToFace O(n³)→O(n), healing/color test coverage ([#314](https://github.com/andymai/brepjs/issues/314)) ([1c497ce](https://github.com/andymai/brepjs/commit/1c497ce4341fa135083294ae5219a64c067ab465))
- V8 CPU profile for Blueprint boolean hot-path analysis ([#421](https://github.com/andymai/brepjs/issues/421)) ([f613c8e](https://github.com/andymai/brepjs/commit/f613c8eed3b20a96e834628deb7c8d189b8bb85b))
- V8 OCCT benchmark + optimization fix ([#604](https://github.com/andymai/brepjs/issues/604)) ([c0b81cf](https://github.com/andymai/brepjs/commit/c0b81cf8e90e5c8a5834407b9017c3665f5cf295))
- **wasm,topology:** enable simd, memory tuning, iterator optimization, and test coverage ([#309](https://github.com/andymai/brepjs/issues/309)) ([c0f1e1a](https://github.com/andymai/brepjs/commit/c0f1e1a2ac6fcf0ec8df751cafd24f57ddb4b04b))
- **wasm:** build flags, C++ extractors, and command buffer design ([#371](https://github.com/andymai/brepjs/issues/371)) ([5c591a1](https://github.com/andymai/brepjs/commit/5c591a1767d3ac80921ff38ab55273f76bfdfa81))
- **wasm:** C++ extractors, build flags, and UV mesh support ([#364](https://github.com/andymai/brepjs/issues/364)) ([4f2546b](https://github.com/andymai/brepjs/commit/4f2546b79221a4de126dac680b1b4c13a407a0f6))

### Reverts

- remove brepjs-plugin (not ready) ([#213](https://github.com/andymai/brepjs/issues/213)) ([18a2b3a](https://github.com/andymai/brepjs/commit/18a2b3ae6e9d4d0216a1fb63a859a4603a081ac6))
- **site:** remove static asset exclusions from SPA rewrite ([#301](https://github.com/andymai/brepjs/issues/301)) ([8e36342](https://github.com/andymai/brepjs/commit/8e3634207bd1e00ec4ee26dae09258ea0c5beeee))

## [14.8.1](https://github.com/andymai/brepjs/compare/brepjs-v14.8.0...brepjs-v14.8.1) (2026-03-28)

### Performance Improvements

- kernel adapter overhead caching (shapeType, isValid, surfaceType) ([#694](https://github.com/andymai/brepjs/issues/694)) ([9d2377d](https://github.com/andymai/brepjs/commit/9d2377dbbfcad7037a1ffe6a4dcbcdd0c26ba669))

## [14.8.0](https://github.com/andymai/brepjs/compare/brepjs-v14.7.1...brepjs-v14.8.0) (2026-03-28)

### Features

- **bench:** support all kernels in benchmark harness ([#692](https://github.com/andymai/brepjs/issues/692)) ([8edb6cc](https://github.com/andymai/brepjs/commit/8edb6cc70cd3507e591c953ac0a18312eb7a6b3d))
- **occtWasm:** wire importSTL adapter method ([#691](https://github.com/andymai/brepjs/issues/691)) ([942572f](https://github.com/andymai/brepjs/commit/942572ffeabaedd6651f9ef4e4dd1fd5a78c2807))

## [14.7.1](https://github.com/andymai/brepjs/compare/brepjs-v14.7.0...brepjs-v14.7.1) (2026-03-27)

### Bug Fixes

- occt-wasm remaining fixes (42→26 failures, 98.9%) ([d8f7bd5](https://github.com/andymai/brepjs/commit/d8f7bd5ef8af7049bf32eeb92df319156db86c8b))

## [14.7.0](https://github.com/andymai/brepjs/compare/brepjs-v14.6.9...brepjs-v14.7.0) (2026-03-27)

### Features

- occt-wasm kernel adapter (98.2% test parity) ([9c1362c](https://github.com/andymai/brepjs/commit/9c1362c4fb5bad936db892a7b7f3d298fd1a00be))

## [14.6.9](https://github.com/andymai/brepjs/compare/brepjs-v14.6.8...brepjs-v14.6.9) (2026-03-26)

### Bug Fixes

- **opencascade:** fix binding generator + revert to auto-gen bindings ([#679](https://github.com/andymai/brepjs/issues/679)) ([687dd7d](https://github.com/andymai/brepjs/commit/687dd7d60312c586bd258c1c6a53f8bee7ea7bcd))

## [14.6.8](https://github.com/andymai/brepjs/compare/brepjs-v14.6.7...brepjs-v14.6.8) (2026-03-26)

### Bug Fixes

- **opencascade:** manual embind wrappers for all broken V8 bindings ([#675](https://github.com/andymai/brepjs/issues/675)) ([41456e6](https://github.com/andymai/brepjs/commit/41456e60f149d660002af24ce25d4c255a7fc46f))

## [14.6.7](https://github.com/andymai/brepjs/compare/brepjs-v14.6.6...brepjs-v14.6.7) (2026-03-26)

### Bug Fixes

- **opencascade:** add GeomLib bindings and fix V8 signature changes ([#672](https://github.com/andymai/brepjs/issues/672)) ([6281da2](https://github.com/andymai/brepjs/commit/6281da2eefdfc6ddd15bc534fbee5dcf013b631d))

## [14.6.6](https://github.com/andymai/brepjs/compare/brepjs-v14.6.5...brepjs-v14.6.6) (2026-03-26)

### Bug Fixes

- add brepjs-opencascade ^0.15.0 to peer dependencies ([#670](https://github.com/andymai/brepjs/issues/670)) ([bf5a2c4](https://github.com/andymai/brepjs/commit/bf5a2c4d5bf4a32a4d4a61fce6775a55739ffa3a))

## [14.6.5](https://github.com/andymai/brepjs/compare/brepjs-v14.6.4...brepjs-v14.6.5) (2026-03-26)

### Bug Fixes

- **opencascade:** prevent LTO stripping of custom bindings ([#666](https://github.com/andymai/brepjs/issues/666)) ([977dd75](https://github.com/andymai/brepjs/commit/977dd757e162d6fa47152b14aa31bac4edd9ae82))

## [14.6.4](https://github.com/andymai/brepjs/compare/brepjs-v14.6.3...brepjs-v14.6.4) (2026-03-25)

### Bug Fixes

- **opencascade:** replace gp_Vec3f with NCollection_Vec3&lt;float&gt; ([#662](https://github.com/andymai/brepjs/issues/662)) ([5aca24a](https://github.com/andymai/brepjs/commit/5aca24aeb2b3c1c1a45a59b804088e773a98b349))
- **opencascade:** trigger 0.15.4 ([#663](https://github.com/andymai/brepjs/issues/663)) ([b038f37](https://github.com/andymai/brepjs/commit/b038f379045fdfa30d9fd9bb9457dbf98ea5febd))

## [14.6.3](https://github.com/andymai/brepjs/compare/brepjs-v14.6.2...brepjs-v14.6.3) (2026-03-25)

### Bug Fixes

- **ci:** force docker pull in publish workflow ([#656](https://github.com/andymai/brepjs/issues/656)) ([7232ff5](https://github.com/andymai/brepjs/commit/7232ff57a50b7cc468033e9845188de8a5b7a15a))
- **opencascade:** trigger 0.15.3 rebuild ([#658](https://github.com/andymai/brepjs/issues/658)) ([58e8de9](https://github.com/andymai/brepjs/commit/58e8de9eb2253f75b49b0b076efb270f99f37cca))

## [14.6.2](https://github.com/andymai/brepjs/compare/brepjs-v14.6.1...brepjs-v14.6.2) (2026-03-25)

### Bug Fixes

- **opencascade:** docker image with custom binding fixes ([#651](https://github.com/andymai/brepjs/issues/651)) ([6364728](https://github.com/andymai/brepjs/commit/6364728cc843636cb0d6262c9e4aa3de3e307d70))

## [14.6.1](https://github.com/andymai/brepjs/compare/brepjs-v14.6.0...brepjs-v14.6.1) (2026-03-25)

### Bug Fixes

- **opencascade:** custom binding compilation fix ([#645](https://github.com/andymai/brepjs/issues/645)) ([1c4a297](https://github.com/andymai/brepjs/commit/1c4a297653bb91aa9c08b4602d75748ec3390f93))

## [14.6.0](https://github.com/andymai/brepjs/compare/brepjs-v14.5.2...brepjs-v14.6.0) (2026-03-25)

### Features

- **mesh:** progressive LOD + batch mesh C++ class ([#641](https://github.com/andymai/brepjs/issues/641)) ([fb78946](https://github.com/andymai/brepjs/commit/fb789467f995311e904748871496856f8154ea11))

## [14.5.2](https://github.com/andymai/brepjs/compare/brepjs-v14.5.1...brepjs-v14.5.2) (2026-03-25)

### Bug Fixes

- **ci:** use curl instead of npm pack in ensure-wasm.sh ([#637](https://github.com/andymai/brepjs/issues/637)) ([314936a](https://github.com/andymai/brepjs/commit/314936a6b0fc2fa9bc5b39a90ceefff4b419eb17))

## [14.5.1](https://github.com/andymai/brepjs/compare/brepjs-v14.5.0...brepjs-v14.5.1) (2026-03-25)

### Bug Fixes

- **ci:** use --registry flag in ensure-wasm.sh ([#635](https://github.com/andymai/brepjs/issues/635)) ([9c05f97](https://github.com/andymai/brepjs/commit/9c05f97e956d2e3267eecc4e9dd68eaadc493b40))

## [14.5.0](https://github.com/andymai/brepjs/compare/brepjs-v14.4.2...brepjs-v14.5.0) (2026-03-25)

### Features

- **boolean:** add booleanPipeline() for chained operations ([#632](https://github.com/andymai/brepjs/issues/632)) ([7dc239a](https://github.com/andymai/brepjs/commit/7dc239afeacb781b832fd41686e987b3bb648adb))

### Bug Fixes

- **bench:** fetch V7/V8 WASM from npm instead of local paths ([#628](https://github.com/andymai/brepjs/issues/628)) ([c909db3](https://github.com/andymai/brepjs/commit/c909db3d803d0a139ad5ae95ce1727ad84f96281))
- **opencascade:** rebuild WASM with -O2+LTO ([#629](https://github.com/andymai/brepjs/issues/629)) ([c779398](https://github.com/andymai/brepjs/commit/c779398c98a2da3dcceaba62c79dc390199f6080))

## [14.4.2](https://github.com/andymai/brepjs/compare/brepjs-v14.4.1...brepjs-v14.4.2) (2026-03-25)

### Bug Fixes

- address PR review feedback from [#615](https://github.com/andymai/brepjs/issues/615), [#621](https://github.com/andymai/brepjs/issues/621), [#604](https://github.com/andymai/brepjs/issues/604) ([#623](https://github.com/andymai/brepjs/issues/623)) ([4c9a203](https://github.com/andymai/brepjs/commit/4c9a2035800cd0a7476b26b6424b708c6afdbd4d))

## [14.4.1](https://github.com/andymai/brepjs/compare/brepjs-v14.4.0...brepjs-v14.4.1) (2026-03-25)

### Bug Fixes

- **ci:** ensure-wasm.sh re-downloads on version mismatch ([#621](https://github.com/andymai/brepjs/issues/621)) ([b068216](https://github.com/andymai/brepjs/commit/b0682160bf7fd8e31ddf0c6235b5dc3cbe124c40))

## [14.4.0](https://github.com/andymai/brepjs/compare/brepjs-v14.3.5...brepjs-v14.4.0) (2026-03-25)

### Features

- V8 performance features — stream STEP I/O, sweep history, KDTree, batch eval ([#615](https://github.com/andymai/brepjs/issues/615)) ([44eb71f](https://github.com/andymai/brepjs/commit/44eb71f82fbd5076cff6f24d8c0f3f90ac80999f))

## [14.3.5](https://github.com/andymai/brepjs/compare/brepjs-v14.3.4...brepjs-v14.3.5) (2026-03-25)

### Bug Fixes

- **opencascade:** enable -Os + LTO in Docker image ([#609](https://github.com/andymai/brepjs/issues/609)) ([5ad938b](https://github.com/andymai/brepjs/commit/5ad938beea9f3734216fa0103af9215f6bf7df05))

## [14.3.4](https://github.com/andymai/brepjs/compare/brepjs-v14.3.3...brepjs-v14.3.4) (2026-03-25)

### Performance Improvements

- V8 OCCT benchmark + optimization fix ([#604](https://github.com/andymai/brepjs/issues/604)) ([c0b81cf](https://github.com/andymai/brepjs/commit/c0b81cf8e90e5c8a5834407b9017c3665f5cf295))

## [14.3.3](https://github.com/andymai/brepjs/compare/brepjs-v14.3.2...brepjs-v14.3.3) (2026-03-24)

### Bug Fixes

- **ci:** increase spiral-staircase example timeout ([#606](https://github.com/andymai/brepjs/issues/606)) ([c87a5b1](https://github.com/andymai/brepjs/commit/c87a5b12487d24ad1de07bb8bc0188a4c6228eb6))

## [14.3.2](https://github.com/andymai/brepjs/compare/brepjs-v14.3.1...brepjs-v14.3.2) (2026-03-24)

### Bug Fixes

- **ci:** skip redundant wasm-opt in publish workflow ([#601](https://github.com/andymai/brepjs/issues/601)) ([c77eea0](https://github.com/andymai/brepjs/commit/c77eea05d8c4ba609eeaf11cf140b5517dc4cc79))

## [14.3.1](https://github.com/andymai/brepjs/compare/brepjs-v14.3.0...brepjs-v14.3.1) (2026-03-24)

### Bug Fixes

- **ci:** add --enable-exception-handling to wasm-opt ([#599](https://github.com/andymai/brepjs/issues/599)) ([a0630f9](https://github.com/andymai/brepjs/commit/a0630f967b2ff602c98001e91069688fce09360d))

## [14.3.0](https://github.com/andymai/brepjs/compare/brepjs-v14.2.2...brepjs-v14.3.0) (2026-03-23)

### Features

- upgrade brepkit-wasm 2.26.0 → 2.33.0 ([#595](https://github.com/andymai/brepjs/issues/595)) ([9a6473b](https://github.com/andymai/brepjs/commit/9a6473b25f0599fe3472992be1648061889ceeae))

## [14.2.2](https://github.com/andymai/brepjs/compare/brepjs-v14.2.1...brepjs-v14.2.2) (2026-03-23)

### Bug Fixes

- **ci:** remove broken threaded/exceptions WASM builds ([#593](https://github.com/andymai/brepjs/issues/593)) ([c506c8c](https://github.com/andymai/brepjs/commit/c506c8c55509b169a2cd08d0e5386b010a62442a))

## [14.2.1](https://github.com/andymai/brepjs/compare/brepjs-v14.2.0...brepjs-v14.2.1) (2026-03-23)

### Performance Improvements

- evolution fast path + wasm-opt in CI ([#591](https://github.com/andymai/brepjs/issues/591)) ([c3aa610](https://github.com/andymai/brepjs/commit/c3aa610b4abd971ffccd5fbf9016e2a451ad6257))

## [14.2.0](https://github.com/andymai/brepjs/compare/brepjs-v14.1.3...brepjs-v14.2.0) (2026-03-23)

### Features

- batch C++ extractors + perf instrumentation for OCCT ([#587](https://github.com/andymai/brepjs/issues/587)) ([1d26fdc](https://github.com/andymai/brepjs/commit/1d26fdcdf7ea3d4956ee639da11bb689ee21941a))

## [14.1.3](https://github.com/andymai/brepjs/compare/brepjs-v14.1.2...brepjs-v14.1.3) (2026-03-22)

### Bug Fixes

- **build:** use static import for BrepkitAdapter ([#585](https://github.com/andymai/brepjs/issues/585)) ([b9ae299](https://github.com/andymai/brepjs/commit/b9ae2994f75006d2619dbc7f5a3fe7aa90766b18))

## [14.1.2](https://github.com/andymai/brepjs/compare/brepjs-v14.1.1...brepjs-v14.1.2) (2026-03-22)

### Bug Fixes

- **build:** bump max package files to 600 for shapeRef module ([#583](https://github.com/andymai/brepjs/issues/583)) ([519cc9c](https://github.com/andymai/brepjs/commit/519cc9c23b1d23db5779ed17d2c7fd58f71ea9a9))

## [14.1.1](https://github.com/andymai/brepjs/compare/brepjs-v14.1.0...brepjs-v14.1.1) (2026-03-22)

### Bug Fixes

- **test:** add updateRoles exact resolution test, strengthen assertions ([#581](https://github.com/andymai/brepjs/issues/581)) ([bbdffe9](https://github.com/andymai/brepjs/commit/bbdffe92bc7a7b0fee6be3b0325a675675335b41))

## [14.1.0](https://github.com/andymai/brepjs/compare/brepjs-v14.0.0...brepjs-v14.1.0) (2026-03-22)

### Features

- **shapeRef:** add parametric face reference system ([#578](https://github.com/andymai/brepjs/issues/578)) ([644b018](https://github.com/andymai/brepjs/commit/644b0187a35f28c1f25143b14c2e4fad669edde8))

## [14.0.0](https://github.com/andymai/brepjs/compare/brepjs-v13.4.0...brepjs-v14.0.0) (2026-03-22)

### ⚠ BREAKING CHANGES

- **api:** `clone()`, `simplify()`, and `toBREP()` now return `Result<T>` instead of `T`. Use `unwrap()` to extract values.

### Features

- **api:** API ergonomics quick wins — error suggestions, Result migrations, namespace re-exports ([#572](https://github.com/andymai/brepjs/issues/572)) ([4edd7ea](https://github.com/andymai/brepjs/commit/4edd7ea21c6288281eba31f2ab05789eb9731f48))

## [13.4.0](https://github.com/andymai/brepjs/compare/brepjs-v13.3.0...brepjs-v13.4.0) (2026-03-22)

### Features

- **2d:** add functional 2D curve geometry API ([#570](https://github.com/andymai/brepjs/issues/570)) ([37b7581](https://github.com/andymai/brepjs/commit/37b75819ca95930ec307a41ad28723943d5d73ed))

## [13.3.0](https://github.com/andymai/brepjs/compare/brepjs-v13.2.0...brepjs-v13.3.0) (2026-03-21)

### Features

- **nurbs:** add NURBS read-only introspection ([#565](https://github.com/andymai/brepjs/issues/565)) ([325c7f9](https://github.com/andymai/brepjs/commit/325c7f906e3bc6f130b1e31fe30d5c1b0d0f436e))

## [13.2.0](https://github.com/andymai/brepjs/compare/brepjs-v13.1.0...brepjs-v13.2.0) (2026-03-21)

### Features

- **booleans:** add boolean diagnostics and pre-validation ([#562](https://github.com/andymai/brepjs/issues/562)) ([9700db0](https://github.com/andymai/brepjs/commit/9700db0d52cabab8c13de51ff66775fe2d5f1379))

## [13.1.0](https://github.com/andymai/brepjs/compare/brepjs-v13.0.0...brepjs-v13.1.0) (2026-03-21)

### Features

- **evolution:** expose shape evolution API for face tracking ([#564](https://github.com/andymai/brepjs/issues/564)) ([43b9309](https://github.com/andymai/brepjs/commit/43b930900e614a7f1f6b334e0f771aa388a54375))
- expose hidden kernel capabilities (quick wins) ([#563](https://github.com/andymai/brepjs/issues/563)) ([eccc66b](https://github.com/andymai/brepjs/commit/eccc66bf4ec72bd50d216ed5d8d13986fa4a952d))

## [13.0.0](https://github.com/andymai/brepjs/compare/brepjs-v12.13.1...brepjs-v13.0.0) (2026-03-20)

### ⚠ BREAKING CHANGES

- **types:** branded types Phase 3 — ValidSolid consumers + PlanarFace/PlanarWire ([#560](https://github.com/andymai/brepjs/issues/560))

### Features

- **types:** branded types Phase 3 — ValidSolid consumers + PlanarFace/PlanarWire ([#560](https://github.com/andymai/brepjs/issues/560)) ([c0607c3](https://github.com/andymai/brepjs/commit/c0607c358678a25229e580f0c1ca83b19f460c21))

## [12.13.1](https://github.com/andymai/brepjs/compare/brepjs-v12.13.0...brepjs-v12.13.1) (2026-03-19)

### Performance Improvements

- fast topology extraction, prewarm API, and benchmarks ([#548](https://github.com/andymai/brepjs/issues/548)) ([e6f3708](https://github.com/andymai/brepjs/commit/e6f3708225b150b1559c25a4cf520ad4f1f9b731))

## [12.13.0](https://github.com/andymai/brepjs/compare/brepjs-v12.12.0...brepjs-v12.13.0) (2026-03-17)

### Features

- API ergonomics quick wins (init, Disposable, error suggestions) ([#545](https://github.com/andymai/brepjs/issues/545)) ([b989112](https://github.com/andymai/brepjs/commit/b9891127a1a97fedb8673fa6b12c8a9e0d8b9992))

## [12.12.0](https://github.com/andymai/brepjs/compare/brepjs-v12.11.2...brepjs-v12.12.0) (2026-03-15)

### Features

- **io:** 3MF color/material round-trip, stress tests, concurrent export safety ([#542](https://github.com/andymai/brepjs/issues/542)) ([aacaa74](https://github.com/andymai/brepjs/commit/aacaa7444b2529476995bee1e91d4ee23e3c46b9))

## [12.11.2](https://github.com/andymai/brepjs/compare/brepjs-v12.11.1...brepjs-v12.11.2) (2026-03-15)

### Bug Fixes

- **kernel:** sync brepkitWasmTypes.ts with brepkit-wasm 2.5.0 .d.ts ([#540](https://github.com/andymai/brepjs/issues/540)) ([8b4603c](https://github.com/andymai/brepjs/commit/8b4603c337596eb669d8f2ca18e51d81231d6fd2))

## [12.11.1](https://github.com/andymai/brepjs/compare/brepjs-v12.11.0...brepjs-v12.11.1) (2026-03-15)

### Bug Fixes

- **site:** convert manualChunks to function form for Vite 8/Rolldown ([#538](https://github.com/andymai/brepjs/issues/538)) ([c97d867](https://github.com/andymai/brepjs/commit/c97d867af5ed7e4388ee17a23adde3e429a7e883))

## [12.11.0](https://github.com/andymai/brepjs/compare/brepjs-v12.10.0...brepjs-v12.11.0) (2026-03-15)

### Features

- **kernel:** promote batch ops to KernelAdapter, upgrade brepkit-wasm 2.5.0 ([#536](https://github.com/andymai/brepjs/issues/536)) ([e6c7f84](https://github.com/andymai/brepjs/commit/e6c7f84d400d814b1fc8c03e3dc2251033a4d4de))

## [12.10.0](https://github.com/andymai/brepjs/compare/brepjs-v12.9.1...brepjs-v12.10.0) (2026-03-15)

### Features

- v14.0.0 — brepkit-wasm upgrade, new APIs, throw→Result ([#528](https://github.com/andymai/brepjs/issues/528)) ([7cdd20e](https://github.com/andymai/brepjs/commit/7cdd20e19eaa13c053816c07f7fbd2b4c2b2a33c))

## [12.9.1](https://github.com/andymai/brepjs/compare/brepjs-v12.9.0...brepjs-v12.9.1) (2026-03-15)

### Bug Fixes

- **build:** bump package file limit to 550 ([#525](https://github.com/andymai/brepjs/issues/525)) ([058eb28](https://github.com/andymai/brepjs/commit/058eb28372ef6af56c0098304a3163131c3ef863))

## [12.9.0](https://github.com/andymai/brepjs/compare/brepjs-v12.8.2...brepjs-v12.9.0) (2026-03-15)

### Features

- **kernel:** close brepkit parity gaps and unblock 118 tests ([#523](https://github.com/andymai/brepjs/issues/523)) ([0461846](https://github.com/andymai/brepjs/commit/046184655f35a6d2c8c2672a4077c439fa8698d7))

## [12.8.2](https://github.com/andymai/brepjs/compare/brepjs-v12.8.1...brepjs-v12.8.2) (2026-03-14)

### Bug Fixes

- **test:** resolve brepkit-wasm to Node CJS entry in vitest ([#518](https://github.com/andymai/brepjs/issues/518)) ([fe6d762](https://github.com/andymai/brepjs/commit/fe6d7620d40ab3522b20a9c725a5ddfa6eb22b82))

## [12.8.1](https://github.com/andymai/brepjs/compare/brepjs-v12.8.0...brepjs-v12.8.1) (2026-03-14)

### Bug Fixes

- use correct Bash(pattern) format in settings.json deny list ([#516](https://github.com/andymai/brepjs/issues/516)) ([ed5b527](https://github.com/andymai/brepjs/commit/ed5b5272c9fc214adc8dd2c8da2a756dd3cfd8e7))

## [12.8.0](https://github.com/andymai/brepjs/compare/brepjs-v12.7.3...brepjs-v12.8.0) (2026-03-13)

### Features

- **kernel:** delegate makeTangentArc to brepkit-wasm 1.1.0 ([#507](https://github.com/andymai/brepjs/issues/507)) ([6cec1a7](https://github.com/andymai/brepjs/commit/6cec1a7d5b123b03459495467dcfdc6d34321b19))

## [12.7.3](https://github.com/andymai/brepjs/compare/brepjs-v12.7.2...brepjs-v12.7.3) (2026-03-13)

### Bug Fixes

- **kernel:** use meshEdgesAll for cross-kernel edge parity ([#491](https://github.com/andymai/brepjs/issues/491)) ([efe94b2](https://github.com/andymai/brepjs/commit/efe94b2d7859d16702197196b2f4fec91a112bca))

## [12.7.2](https://github.com/andymai/brepjs/compare/brepjs-v12.7.1...brepjs-v12.7.2) (2026-03-12)

### Bug Fixes

- normalize arc angle parameters to prevent wrong-direction interpolation ([#484](https://github.com/andymai/brepjs/issues/484)) ([afaa1b5](https://github.com/andymai/brepjs/commit/afaa1b59dacdb87e8593c5e9fcb1c3720d43b778))

## [12.7.1](https://github.com/andymai/brepjs/compare/brepjs-v12.7.0...brepjs-v12.7.1) (2026-03-12)

### Bug Fixes

- **brepkit:** resolve 12 test failures across 6 files ([#481](https://github.com/andymai/brepjs/issues/481)) ([fb283e5](https://github.com/andymai/brepjs/commit/fb283e5d683d1a6502132b4c9376da41f00b4b1e))

## [12.7.0](https://github.com/andymai/brepjs/compare/brepjs-v12.6.0...brepjs-v12.7.0) (2026-03-12)

### Features

- **brepkit:** unblock boolean, modifier, and compound ops tests ([#478](https://github.com/andymai/brepjs/issues/478)) ([700fd33](https://github.com/andymai/brepjs/commit/700fd33867925328398fa4bffb7c21e2af2f2c34))

## [12.6.0](https://github.com/andymai/brepjs/compare/brepjs-v12.5.0...brepjs-v12.6.0) (2026-03-12)

### Features

- v13 roadmap — coverage, brepkit parity, and CI fixes ([#476](https://github.com/andymai/brepjs/issues/476)) ([0c5f5b6](https://github.com/andymai/brepjs/commit/0c5f5b6194fe47c6a2fe9fc63af2607a020514b2))

## [12.5.0](https://github.com/andymai/brepjs/compare/brepjs-v12.4.0...brepjs-v12.5.0) (2026-03-11)

### Features

- **site:** upgrade to brepjs v12 with precomputed gallery meshes ([#471](https://github.com/andymai/brepjs/issues/471)) ([aac07d3](https://github.com/andymai/brepjs/commit/aac07d3774f0639e5e5a4efc58b1163914dd97f9))

## [12.4.0](https://github.com/andymai/brepjs/compare/brepjs-v12.3.0...brepjs-v12.4.0) (2026-03-11)

### Features

- **kernel:** wire remaining brepkit-wasm 1.0.5 capabilities ([#467](https://github.com/andymai/brepjs/issues/467)) ([48fc97b](https://github.com/andymai/brepjs/commit/48fc97b4206d41f3c7abde563a58a0630ac11c94))

## [12.3.0](https://github.com/andymai/brepjs/compare/brepjs-v12.2.12...brepjs-v12.3.0) (2026-03-11)

### Features

- **kernel:** wire remaining brepkit-wasm capabilities ([#464](https://github.com/andymai/brepjs/issues/464)) ([fdcbd57](https://github.com/andymai/brepjs/commit/fdcbd574f206020afe95b0b516bce2babec11eca))

## [12.2.12](https://github.com/andymai/brepjs/compare/brepjs-v12.2.11...brepjs-v12.2.12) (2026-03-11)

### Performance Improvements

- **kernel:** add compoundFuse path to BrepkitAdapter.fuseAll() ([#462](https://github.com/andymai/brepjs/issues/462)) ([3d84eef](https://github.com/andymai/brepjs/commit/3d84eefbf43d9fa72f1aeaaa43fe73759fe20bcb))

## [12.2.11](https://github.com/andymai/brepjs/compare/brepjs-v12.2.10...brepjs-v12.2.11) (2026-03-11)

### Bug Fixes

- update brepkit-wasm peer dep range to include v1.0.0 ([#454](https://github.com/andymai/brepjs/issues/454)) ([ca19fb3](https://github.com/andymai/brepjs/commit/ca19fb32308082a938fb4572d1c34a7c7b23dba1))

## [12.2.10](https://github.com/andymai/brepjs/compare/brepjs-v12.2.9...brepjs-v12.2.10) (2026-03-11)

### Bug Fixes

- **topology:** route cutAll through kernel.cutAll for batch WASM optimization ([#459](https://github.com/andymai/brepjs/issues/459)) ([d9b3a85](https://github.com/andymai/brepjs/commit/d9b3a8548eaf8ec02c2e3453cfdbe4edf8d6a712))

## [12.2.9](https://github.com/andymai/brepjs/compare/brepjs-v12.2.8...brepjs-v12.2.9) (2026-03-11)

### Performance Improvements

- **kernel:** use brepkit-wasm compoundCut for batch boolean operations ([#457](https://github.com/andymai/brepjs/issues/457)) ([8f77be0](https://github.com/andymai/brepjs/commit/8f77be0045b3c32f5d728841d8495453eb87c778))

## [12.2.8](https://github.com/andymai/brepjs/compare/brepjs-v12.2.7...brepjs-v12.2.8) (2026-03-11)

### Bug Fixes

- revert compound passthrough pending brepkit-wasm compound support ([#455](https://github.com/andymai/brepjs/issues/455)) ([a6ed8d4](https://github.com/andymai/brepjs/commit/a6ed8d407bd5fba10690212919d14109e163c2f4))

## [12.2.7](https://github.com/andymai/brepjs/compare/brepjs-v12.2.6...brepjs-v12.2.7) (2026-03-11)

### Performance Improvements

- pass compound operands directly to brepkit-wasm for batch boolean operations ([#452](https://github.com/andymai/brepjs/issues/452)) ([0f8bb43](https://github.com/andymai/brepjs/commit/0f8bb431645bd3d965f6407620d07328ecca4af6))

## [12.2.6](https://github.com/andymai/brepjs/compare/brepjs-v12.2.5...brepjs-v12.2.6) (2026-03-10)

### Performance Improvements

- **kernel:** batch tessellation via tessellateSolidGrouped ([#450](https://github.com/andymai/brepjs/issues/450)) ([a336306](https://github.com/andymai/brepjs/commit/a336306f8e36acd63ced62781aa5fc6f6b9a22d1))

## [12.2.5](https://github.com/andymai/brepjs/compare/brepjs-v12.2.4...brepjs-v12.2.5) (2026-03-10)

### Bug Fixes

- **kernel:** consolidate BrepkitHandle type export ([#448](https://github.com/andymai/brepjs/issues/448)) ([4d0aed1](https://github.com/andymai/brepjs/commit/4d0aed1d0f346a6d90585c2dff01a58ebe55cbb4))

## [12.2.4](https://github.com/andymai/brepjs/compare/brepjs-v12.2.3...brepjs-v12.2.4) (2026-03-10)

### Bug Fixes

- **kernel:** declare brepkit-wasm as optional peer dependency ([#445](https://github.com/andymai/brepjs/issues/445)) ([9a5574e](https://github.com/andymai/brepjs/commit/9a5574e28f105e174bb99b809efb6c4ab84bb4bf))

## [12.2.3](https://github.com/andymai/brepjs/compare/brepjs-v12.2.2...brepjs-v12.2.3) (2026-03-09)

### Bug Fixes

- honor caller-provided tolerances in brepkit adapter ([#441](https://github.com/andymai/brepjs/issues/441)) ([b3d0fb9](https://github.com/andymai/brepjs/commit/b3d0fb972702b825eae96ed616011400b1ab562e))

## [12.2.2](https://github.com/andymai/brepjs/compare/brepjs-v12.2.1...brepjs-v12.2.2) (2026-03-09)

### Bug Fixes

- **kernel:** remove isValid volume fallback, add strictness JSDoc (ADR-0006) ([#439](https://github.com/andymai/brepjs/issues/439)) ([f475097](https://github.com/andymai/brepjs/commit/f4750978cf7416bdacaf005522678e3be484b7cc))

## [12.2.1](https://github.com/andymai/brepjs/compare/brepjs-v12.2.0...brepjs-v12.2.1) (2026-03-09)

### Bug Fixes

- **kernel:** warn on cross-kernel BREP format incompatibility (ADR-0006) ([#437](https://github.com/andymai/brepjs/issues/437)) ([a52342d](https://github.com/andymai/brepjs/commit/a52342d537d4f854ccd43442735383f03dba4036))

## [12.2.0](https://github.com/andymai/brepjs/compare/brepjs-v12.1.0...brepjs-v12.2.0) (2026-03-09)

### Features

- **kernel:** add one-time warnings for brepkit silent degradations (ADR-0006) ([#435](https://github.com/andymai/brepjs/issues/435)) ([37b8437](https://github.com/andymai/brepjs/commit/37b843774bb812d199dd8fdd5d0f374ad700b01f))

## [12.1.0](https://github.com/andymai/brepjs/compare/brepjs-v12.0.0...brepjs-v12.1.0) (2026-03-09)

### Features

- phase 4 capability audit with behavioral diff matrix and parity tests (ADR-0006) ([#433](https://github.com/andymai/brepjs/issues/433)) ([664a5af](https://github.com/andymai/brepjs/commit/664a5af55cedeb61ff855102ca7a6cc616af0fb4))

## [12.0.0](https://github.com/andymai/brepjs/compare/brepjs-v11.1.0...brepjs-v12.0.0) (2026-03-09)

### ⚠ BREAKING CHANGES

- remove JS mesh fallback, require C++ MeshExtractor ([#429](https://github.com/andymai/brepjs/issues/429))

### Features

- remove JS mesh fallback, require C++ MeshExtractor ([#429](https://github.com/andymai/brepjs/issues/429)) ([73c32a7](https://github.com/andymai/brepjs/commit/73c32a70b3e0025a857b007e0bcb09e46d4faff7))

## [11.1.0](https://github.com/andymai/brepjs/compare/brepjs-v11.0.1...brepjs-v11.1.0) (2026-03-09)

### Features

- **errors:** add UNSUPPORTED error kind for capability gaps ([#424](https://github.com/andymai/brepjs/issues/424)) ([168e900](https://github.com/andymai/brepjs/commit/168e9004ecfbda44a62244cc0b513f61ec74033b))

## [11.0.1](https://github.com/andymai/brepjs/compare/brepjs-v11.0.0...brepjs-v11.0.1) (2026-03-09)

### Performance Improvements

- V8 CPU profile for Blueprint boolean hot-path analysis ([#421](https://github.com/andymai/brepjs/issues/421)) ([f613c8e](https://github.com/andymai/brepjs/commit/f613c8eed3b20a96e834628deb7c8d189b8bb85b))

## [11.0.0](https://github.com/andymai/brepjs/compare/brepjs-v10.0.0...brepjs-v11.0.0) (2026-03-09)

### ⚠ BREAKING CHANGES

- topological validity phantom types for compile-time safety ([#416](https://github.com/andymai/brepjs/issues/416))

### Features

- topological validity phantom types for compile-time safety ([#416](https://github.com/andymai/brepjs/issues/416)) ([0b5245e](https://github.com/andymai/brepjs/commit/0b5245ea35a832a82e95514c28df63e4e77c4b0b))

## [10.0.0](https://github.com/andymai/brepjs/compare/brepjs-v9.6.5...brepjs-v10.0.0) (2026-03-09)

### ⚠ BREAKING CHANGES

- phantom dimension types for compile-time 2D/3D safety ([#414](https://github.com/andymai/brepjs/issues/414))

### Features

- phantom dimension types for compile-time 2D/3D safety ([#414](https://github.com/andymai/brepjs/issues/414)) ([5542915](https://github.com/andymai/brepjs/commit/5542915759feea35dc1f5c7e99e540341dec2138))

## [9.6.5](https://github.com/andymai/brepjs/compare/brepjs-v9.6.4...brepjs-v9.6.5) (2026-03-08)

### Bug Fixes

- move shape creation inside benchBoth closures ([#411](https://github.com/andymai/brepjs/issues/411)) ([c036c11](https://github.com/andymai/brepjs/commit/c036c11df4340620ccc0f6f435ea834302a07740))

## [9.6.4](https://github.com/andymai/brepjs/compare/brepjs-v9.6.3...brepjs-v9.6.4) (2026-03-08)

### Bug Fixes

- overhaul benchmark suite and fix fillet/chamfer BindingError ([#409](https://github.com/andymai/brepjs/issues/409)) ([f899dc8](https://github.com/andymai/brepjs/commit/f899dc83b986fd8d0c226ee357e8f12827a7b938))

## [9.6.3](https://github.com/andymai/brepjs/compare/brepjs-v9.6.2...brepjs-v9.6.3) (2026-03-08)

### Bug Fixes

- address unreviewed PR comments from past week ([#407](https://github.com/andymai/brepjs/issues/407)) ([d6694b1](https://github.com/andymai/brepjs/commit/d6694b1f066dd36accab5ed211d74c9394940f31))

## [9.6.2](https://github.com/andymai/brepjs/compare/brepjs-v9.6.1...brepjs-v9.6.2) (2026-03-08)

### Bug Fixes

- lower line coverage threshold to 84% ([#401](https://github.com/andymai/brepjs/issues/401)) ([aa9dcec](https://github.com/andymai/brepjs/commit/aa9dcec32fd6e3911e38b760764ec6acaea5e6cf))

## [9.6.1](https://github.com/andymai/brepjs/compare/brepjs-v9.6.0...brepjs-v9.6.1) (2026-03-08)

### Bug Fixes

- improve evolution chaining and geometric face matching ([#391](https://github.com/andymai/brepjs/issues/391)) ([e534472](https://github.com/andymai/brepjs/commit/e5344729171101dbcc77fa86fe1c273502898e33))

## [9.6.0](https://github.com/andymai/brepjs/compare/brepjs-v9.5.1...brepjs-v9.6.0) (2026-03-06)

### Features

- **kernel:** integrate brepkit-wasm 0.5.2 — 89 remaining failures ([#389](https://github.com/andymai/brepjs/issues/389)) ([a93e336](https://github.com/andymai/brepjs/commit/a93e3360c1a56c3e05595b5402d389e332d61097))

## [9.5.1](https://github.com/andymai/brepjs/compare/brepjs-v9.5.0...brepjs-v9.5.1) (2026-03-06)

### Bug Fixes

- **kernel:** brepkit adapter round 2 — 97 remaining failures ([#387](https://github.com/andymai/brepjs/issues/387)) ([59d5784](https://github.com/andymai/brepjs/commit/59d578423203cf1482a217082cad6cebb8fbc85c))

## [9.5.0](https://github.com/andymai/brepjs/compare/brepjs-v9.4.1...brepjs-v9.5.0) (2026-03-06)

### Features

- **tests:** dual-kernel test matrix + brepkit-wasm 0.5.0 ([#384](https://github.com/andymai/brepjs/issues/384)) ([b9f5579](https://github.com/andymai/brepjs/commit/b9f5579e766d3eaae6ff5dcd06630311f0f8cc9c))

## [9.4.1](https://github.com/andymai/brepjs/compare/brepjs-v9.4.0...brepjs-v9.4.1) (2026-03-05)

### Bug Fixes

- **kernel:** brepkit adapter loft, sweep, and handle fixes ([#382](https://github.com/andymai/brepjs/issues/382)) ([f25bd51](https://github.com/andymai/brepjs/commit/f25bd51c55156568cdfe0bedd62f78275c1f6c48))

## [9.4.0](https://github.com/andymai/brepjs/compare/brepjs-v9.3.10...brepjs-v9.4.0) (2026-03-05)

### Features

- **kernel:** integrate brepkit-wasm 0.4.3 ([#381](https://github.com/andymai/brepjs/issues/381)) ([3986ec4](https://github.com/andymai/brepjs/commit/3986ec41c16c1737619ef0df4a6ce73b74696f20))

### Bug Fixes

- correct six bugs found in comprehensive codebase audit ([#379](https://github.com/andymai/brepjs/issues/379)) ([30cc62f](https://github.com/andymai/brepjs/commit/30cc62fc4ec2890f024819db93ad4db6d052d31b))
- **deps:** correct brepkit-wasm version to ^0.1.0 ([#378](https://github.com/andymai/brepjs/issues/378)) ([17feeac](https://github.com/andymai/brepjs/commit/17feeac59a5fb4e116dd4f9fff736ae2c1cb7e1a))
- reconcile release-please manifest for brepjs-opencascade to 0.9.0 ([#375](https://github.com/andymai/brepjs/issues/375)) ([cb4b3ca](https://github.com/andymai/brepjs/commit/cb4b3ca5d30219fcebf5a2f15e764d73e8e78762)), closes [#374](https://github.com/andymai/brepjs/issues/374)

## [9.3.10](https://github.com/andymai/brepjs/compare/brepjs-v9.3.9...brepjs-v9.3.10) (2026-03-04)

### Performance Improvements

- **wasm:** build flags, C++ extractors, and command buffer design ([#371](https://github.com/andymai/brepjs/issues/371)) ([5c591a1](https://github.com/andymai/brepjs/commit/5c591a1767d3ac80921ff38ab55273f76bfdfa81))

## [9.3.9](https://github.com/andymai/brepjs/compare/brepjs-v9.3.8...brepjs-v9.3.9) (2026-03-04)

### Bug Fixes

- **deps:** declare brepjs-opencascade ^0.9.0 peer compatibility ([#368](https://github.com/andymai/brepjs/issues/368)) ([79eeb78](https://github.com/andymai/brepjs/commit/79eeb78d601c7f819b086a4123e904c0e4d8d760))

## [9.3.8](https://github.com/andymai/brepjs/compare/brepjs-v9.3.7...brepjs-v9.3.8) (2026-03-04)

### Performance Improvements

- **wasm:** C++ extractors, build flags, and UV mesh support ([#364](https://github.com/andymai/brepjs/issues/364)) ([4f2546b](https://github.com/andymai/brepjs/commit/4f2546b79221a4de126dac680b1b4c13a407a0f6))

## [9.3.7](https://github.com/andymai/brepjs/compare/brepjs-v9.3.6...brepjs-v9.3.7) (2026-03-04)

### Performance Improvements

- batch performance optimizations for gridfinity workloads ([#362](https://github.com/andymai/brepjs/issues/362)) ([d1602bd](https://github.com/andymai/brepjs/commit/d1602bd9038c68130c2555a72d5abe80bd6b6d4e))

## [9.3.6](https://github.com/andymai/brepjs/compare/brepjs-v9.3.5...brepjs-v9.3.6) (2026-03-04)

### Performance Improvements

- **kernel:** cache default kernel lookup and skip empty evolution tracking ([#360](https://github.com/andymai/brepjs/issues/360)) ([d490601](https://github.com/andymai/brepjs/commit/d490601c49aa1680da688215d6e9ddfc80ef38fb))

## [9.3.5](https://github.com/andymai/brepjs/compare/brepjs-v9.3.4...brepjs-v9.3.5) (2026-03-03)

### Bug Fixes

- **ci:** exclude brepkit adapter from coverage thresholds ([#357](https://github.com/andymai/brepjs/issues/357)) ([f490cef](https://github.com/andymai/brepjs/commit/f490cefa8c36d46fb650a1a32cb76a6a112f9c71))

## [9.3.4](https://github.com/andymai/brepjs/compare/brepjs-v9.3.3...brepjs-v9.3.4) (2026-03-03)

### Bug Fixes

- systematic Uint32Array WASM interop bugs ([#355](https://github.com/andymai/brepjs/issues/355)) ([2eed241](https://github.com/andymai/brepjs/commit/2eed24134ce335056d6efc0489830fc812847e11))

## [9.3.3](https://github.com/andymai/brepjs/compare/brepjs-v9.3.2...brepjs-v9.3.3) (2026-03-03)

### Bug Fixes

- **kernel:** fix 14 brepkit adapter test failures ([#353](https://github.com/andymai/brepjs/issues/353)) ([eafd9b5](https://github.com/andymai/brepjs/commit/eafd9b544dd0d1d92af502a05cbc520925fd2f06))

## [9.3.2](https://github.com/andymai/brepjs/compare/brepjs-v9.3.1...brepjs-v9.3.2) (2026-03-03)

### Bug Fixes

- **kernel:** improve 2D curve methods with Newton refinement ([#350](https://github.com/andymai/brepjs/issues/350)) ([5b51e0d](https://github.com/andymai/brepjs/commit/5b51e0d0913e5026412b1028960c68c055665d7a))

## [9.3.1](https://github.com/andymai/brepjs/compare/brepjs-v9.3.0...brepjs-v9.3.1) (2026-03-03)

### Bug Fixes

- **kernel:** improve geometric fidelity for ellipses and surfaces ([#348](https://github.com/andymai/brepjs/issues/348)) ([cfcc5ab](https://github.com/andymai/brepjs/commit/cfcc5ab1108823111b670feafdd6ffb930f67da7))

## [9.3.0](https://github.com/andymai/brepjs/compare/brepjs-v9.2.2...brepjs-v9.3.0) (2026-03-03)

### Features

- **tests:** add cross-kernel test harness and agreement tests ([#346](https://github.com/andymai/brepjs/issues/346)) ([0d2ccbc](https://github.com/andymai/brepjs/commit/0d2ccbc49454174975261c8c0c3448100f7c27d9))

## [9.2.2](https://github.com/andymai/brepjs/compare/brepjs-v9.2.1...brepjs-v9.2.2) (2026-03-03)

### Bug Fixes

- **kernel:** replace bare catch blocks with diagnostic logging ([#340](https://github.com/andymai/brepjs/issues/340)) ([3c7346b](https://github.com/andymai/brepjs/commit/3c7346bbd152995b4a453f13d4d9f4ef44312fd7))

## [9.2.1](https://github.com/andymai/brepjs/compare/brepjs-v9.2.0...brepjs-v9.2.1) (2026-03-03)

### Bug Fixes

- **kernel:** update makeBoxFromCorners for origin-corner convention ([#343](https://github.com/andymai/brepjs/issues/343)) ([801d653](https://github.com/andymai/brepjs/commit/801d653ee4af4beda645d8a1ec3307aeba0c4603))

## [9.2.0](https://github.com/andymai/brepjs/compare/brepjs-v9.1.0...brepjs-v9.2.0) (2026-03-03)

### Features

- **kernel:** add BrepkitKernel type interface for WASM exports ([#336](https://github.com/andymai/brepjs/issues/336)) ([b57ebab](https://github.com/andymai/brepjs/commit/b57ebabbbd1bd405f43f3e2c09eb1ec890d96ba7))

### Bug Fixes

- **kernel:** remove solid-only constraints from 19 brepkit methods ([#338](https://github.com/andymai/brepjs/issues/338)) ([97415ff](https://github.com/andymai/brepjs/commit/97415ff45d73c81c2a4ea6ea86cba4cb695adf77))

## [9.1.0](https://github.com/andymai/brepjs/compare/brepjs-v9.0.0...brepjs-v9.1.0) (2026-03-03)

### Features

- **kernel:** add BrepkitAdapter for brepkit WASM kernel ([#334](https://github.com/andymai/brepjs/issues/334)) ([e015434](https://github.com/andymai/brepjs/commit/e0154349be8fe4569f3c88344d1878d5bd35220c))

## [9.0.0](https://github.com/andymai/brepjs/compare/brepjs-v8.8.11...brepjs-v9.0.0) (2026-03-02)

### ⚠ BREAKING CHANGES

- remove deprecated gcWithScope, gcWithObject, localGC ([#331](https://github.com/andymai/brepjs/issues/331))

### Features

- remove deprecated gcWithScope, gcWithObject, localGC ([#331](https://github.com/andymai/brepjs/issues/331)) ([d7e33e5](https://github.com/andymai/brepjs/commit/d7e33e50ad8225ff4fbafbf6adc82731e525b9c7))

## [8.8.11](https://github.com/andymai/brepjs/compare/brepjs-v8.8.10...brepjs-v8.8.11) (2026-03-02)

### Bug Fixes

- remove accidentally committed node_modules symlink ([#329](https://github.com/andymai/brepjs/issues/329)) ([121a656](https://github.com/andymai/brepjs/commit/121a656127b785801397f0171f5c5cc850963351))

## [8.8.10](https://github.com/andymai/brepjs/compare/brepjs-v8.8.9...brepjs-v8.8.10) (2026-03-02)

### Bug Fixes

- **core:** polyfill Symbol.dispose for Safari and older browsers ([#327](https://github.com/andymai/brepjs/issues/327)) ([6cb73a7](https://github.com/andymai/brepjs/commit/6cb73a75c01d39eb2c6843e226b7c2ab8684e113)), closes [#326](https://github.com/andymai/brepjs/issues/326)

## [8.8.9](https://github.com/andymai/brepjs/compare/brepjs-v8.8.8...brepjs-v8.8.9) (2026-03-02)

### Bug Fixes

- postinstall breaks consumer npm install ([#323](https://github.com/andymai/brepjs/issues/323)) ([9df2e10](https://github.com/andymai/brepjs/commit/9df2e1083d1727b1d5a0b936ef49a84e54e91810))

## [8.8.8](https://github.com/andymai/brepjs/compare/brepjs-v8.8.7...brepjs-v8.8.8) (2026-03-02)

### Bug Fixes

- **topology:** use DisposalScope in buildBSplineSurface ([#319](https://github.com/andymai/brepjs/issues/319)) ([df7b536](https://github.com/andymai/brepjs/commit/df7b536135e283b0a2e223c42cd8285401b6db7a))

## [8.8.7](https://github.com/andymai/brepjs/compare/brepjs-v8.8.6...brepjs-v8.8.7) (2026-03-02)

### Bug Fixes

- **topology:** double-free in surfaceFns, resource leak in curveFns, extrude coverage ([#317](https://github.com/andymai/brepjs/issues/317)) ([bb5d050](https://github.com/andymai/brepjs/commit/bb5d0503eb9dbf6fb7df18770a55e3b4c068a69e))

## [8.8.6](https://github.com/andymai/brepjs/compare/brepjs-v8.8.5...brepjs-v8.8.6) (2026-03-02)

### Performance Improvements

- **topology:** optimize sectionToFace O(n³)→O(n), healing/color test coverage ([#314](https://github.com/andymai/brepjs/issues/314)) ([1c497ce](https://github.com/andymai/brepjs/commit/1c497ce4341fa135083294ae5219a64c067ab465))

## [8.8.5](https://github.com/andymai/brepjs/compare/brepjs-v8.8.4...brepjs-v8.8.5) (2026-03-02)

### Performance Improvements

- **wasm,topology:** enable simd, memory tuning, iterator optimization, and test coverage ([#309](https://github.com/andymai/brepjs/issues/309)) ([c0f1e1a](https://github.com/andymai/brepjs/commit/c0f1e1a2ac6fcf0ec8df751cafd24f57ddb4b04b))

## [8.8.4](https://github.com/andymai/brepjs/compare/brepjs-v8.8.3...brepjs-v8.8.4) (2026-03-01)

### Bug Fixes

- **topology:** Result adoption, DisposalScope safety, compound ops tests ([#307](https://github.com/andymai/brepjs/issues/307)) ([1ad35d9](https://github.com/andymai/brepjs/commit/1ad35d9a29dab90557ea6983d7cf726e3768347f))

## [8.8.3](https://github.com/andymai/brepjs/compare/brepjs-v8.8.2...brepjs-v8.8.3) (2026-03-01)

### Bug Fixes

- **deps:** resolve npm audit security vulnerabilities ([#305](https://github.com/andymai/brepjs/issues/305)) ([1588306](https://github.com/andymai/brepjs/commit/15883065ca1eb8b6be76fbdea36af41423874aac))

## [8.8.2](https://github.com/andymai/brepjs/compare/brepjs-v8.8.1...brepjs-v8.8.2) (2026-03-01)

### Reverts

- **site:** remove static asset exclusions from SPA rewrite ([#301](https://github.com/andymai/brepjs/issues/301)) ([8e36342](https://github.com/andymai/brepjs/commit/8e3634207bd1e00ec4ee26dae09258ea0c5beeee))

## [8.8.1](https://github.com/andymai/brepjs/compare/brepjs-v8.8.0...brepjs-v8.8.1) (2026-03-01)

### Bug Fixes

- **site:** fix 403 on site.webmanifest ([#299](https://github.com/andymai/brepjs/issues/299)) ([53ed288](https://github.com/andymai/brepjs/commit/53ed2883fc668dae5527aec741188dbfd4ae0aca))

## [8.8.0](https://github.com/andymai/brepjs/compare/brepjs-v8.7.6...brepjs-v8.8.0) (2026-02-18)

### Features

- **build:** add bundle size tracking with size-limit ([#283](https://github.com/andymai/brepjs/issues/283)) ([ce0daf8](https://github.com/andymai/brepjs/commit/ce0daf8708db2cdf15db43b75260107c1c59e1b7))

## [8.7.6](https://github.com/andymai/brepjs/compare/brepjs-v8.7.5...brepjs-v8.7.6) (2026-02-18)

### Bug Fixes

- **test:** correct vitest 4 config and relocate benchmark ([#281](https://github.com/andymai/brepjs/issues/281)) ([424d8f9](https://github.com/andymai/brepjs/commit/424d8f94c76352ca6038b16ea70005804fff6b58))

## [8.7.5](https://github.com/andymai/brepjs/compare/brepjs-v8.7.4...brepjs-v8.7.5) (2026-02-18)

### Performance Improvements

- **boolean:** enable OCCT-internal parallelism via SetRunParallel(true) ([9b36bcd](https://github.com/andymai/brepjs/commit/9b36bcdaf69f9a01da39eaa4131a634b8d57b695))
- **gltf:** pre-allocate index arrays in computeMaterialLayout ([6aa09a5](https://github.com/andymai/brepjs/commit/6aa09a503336e210e4de3ac37f8569ab05591b52))
- **measurement:** cache measureVolumeProps/SurfaceProps/LinearProps results ([c8e327d](https://github.com/andymai/brepjs/commit/c8e327d14184c86aacc117dd496c23d8290b907c))
- **mesh:** change EdgeMesh.lines from number[] to Float32Array ([6275442](https://github.com/andymai/brepjs/commit/627544203ed1cfb2ae423429d60ba465d82d32f0))

## [8.7.4](https://github.com/andymai/brepjs/compare/brepjs-v8.7.3...brepjs-v8.7.4) (2026-02-18)

### Bug Fixes

- **ci:** bump validate-pack MAX_FILES to 450 for publish ([f293ef9](https://github.com/andymai/brepjs/commit/f293ef9ade2b832f18c4afb8d62e87bbf8c90b6f))

## [8.7.3](https://github.com/andymai/brepjs/compare/brepjs-v8.7.2...brepjs-v8.7.3) (2026-02-17)

### Bug Fixes

- **deps:** trigger release for brepjs-opencascade 0.8.x peer dep support ([#269](https://github.com/andymai/brepjs/issues/269)) ([68d09ef](https://github.com/andymai/brepjs/commit/68d09ef9dd27096bf7b4c768de4e6314a68d7574))

## [8.7.2](https://github.com/andymai/brepjs/compare/brepjs-v8.7.1...brepjs-v8.7.2) (2026-02-17)

### Bug Fixes

- **ci:** add postinstall script to ensure WASM runtime files ([#266](https://github.com/andymai/brepjs/issues/266)) ([fd38cd3](https://github.com/andymai/brepjs/commit/fd38cd3a093e0516f95156a169913b53cd9e1680))

## [8.7.1](https://github.com/andymai/brepjs/compare/brepjs-v8.7.0...brepjs-v8.7.1) (2026-02-17)

### Bug Fixes

- **ci:** add WASM download step to release-please workflow ([#264](https://github.com/andymai/brepjs/issues/264)) ([8b77ad3](https://github.com/andymai/brepjs/commit/8b77ad3a9b94d7b2b77a0e1b58a94bee0142cb7a))

## [8.7.0](https://github.com/andymai/brepjs/compare/brepjs-v8.6.2...brepjs-v8.7.0) (2026-02-17)

### Features

- add fill, section, imports, text metrics, roof, and heightmap ([#256](https://github.com/andymai/brepjs/issues/256)) ([8a55157](https://github.com/andymai/brepjs/commit/8a5515733349932f08b144f570d467046f8b5782))

## [8.6.2](https://github.com/andymai/brepjs/compare/brepjs-v8.6.1...brepjs-v8.6.2) (2026-02-17)

### Bug Fixes

- **site:** remove broken playground demos, improve mesh quality ([#259](https://github.com/andymai/brepjs/issues/259)) ([64a917c](https://github.com/andymai/brepjs/commit/64a917c3ab3bd35dce5ca65d5c23e0cd6a03a12f))

## [8.6.1](https://github.com/andymai/brepjs/compare/brepjs-v8.6.0...brepjs-v8.6.1) (2026-02-17)

### Bug Fixes

- **brepjs-opencascade:** correct license to LGPL-2.1-only ([#257](https://github.com/andymai/brepjs/issues/257)) ([a828529](https://github.com/andymai/brepjs/commit/a828529a92ba3252c62d743acbd088746305d703))

## [8.6.0](https://github.com/andymai/brepjs/compare/brepjs-v8.5.0...brepjs-v8.6.0) (2026-02-17)

### Features

- add chamfer join type to offsetWire2D ([0612820](https://github.com/andymai/brepjs/commit/06128209d5fffd6eec704a06f62b39efd8010554))
- add DXF import for LINE, CIRCLE, ARC entities ([57e664a](https://github.com/andymai/brepjs/commit/57e664a1cf10bb4b4ba25ae02ca36ca3309b1cff))
- add resize() for dimension-based scaling ([89344ad](https://github.com/andymai/brepjs/commit/89344ad81a8e29b43c01b348826db13bd95c60e9))
- add shape-attached colors with propagation ([06b9ca7](https://github.com/andymai/brepjs/commit/06b9ca71599f06a67fffc38e7e2a863ae1b94412))
- add surfaceFromGrid for height-map surfaces ([bca5d9f](https://github.com/andymai/brepjs/commit/bca5d9fcfcfe958899d12e931155b90f1e76846c))

## [8.5.0](https://github.com/andymai/brepjs/compare/brepjs-v8.4.0...brepjs-v8.5.0) (2026-02-17)

### Features

- add polyhedron, sweep extensions, face tags, assembly mates ([#253](https://github.com/andymai/brepjs/issues/253)) ([3e07a16](https://github.com/andymai/brepjs/commit/3e07a1647c59a32da6de45d9729dbd5b48aca823))

## [8.4.0](https://github.com/andymai/brepjs/compare/brepjs-v8.3.0...brepjs-v8.4.0) (2026-02-17)

### Features

- add hull and minkowski operations ([#251](https://github.com/andymai/brepjs/issues/251)) ([a5571fd](https://github.com/andymai/brepjs/commit/a5571fda422cd6781e1b16bd16deabdd379dc551))

## [8.3.0](https://github.com/andymai/brepjs/compare/brepjs-v8.2.0...brepjs-v8.3.0) (2026-02-16)

### Features

- add face origin provenance tracking ([#248](https://github.com/andymai/brepjs/issues/248)) ([f01e856](https://github.com/andymai/brepjs/commit/f01e8569e627795440e40983cc2b0d87293041f6))

## [8.2.0](https://github.com/andymai/brepjs/compare/brepjs-v8.1.1...brepjs-v8.2.0) (2026-02-16)

### Features

- add applyMatrix for 4x4 affine transforms ([#245](https://github.com/andymai/brepjs/issues/245)) ([ea70442](https://github.com/andymai/brepjs/commit/ea70442ac7647306f3a2c79735188efdb1d125f1))

## [8.1.1](https://github.com/andymai/brepjs/compare/brepjs-v8.1.0...brepjs-v8.1.1) (2026-02-13)

### Bug Fixes

- add EmscriptenModuleConfig to WASM init type declarations ([#233](https://github.com/andymai/brepjs/issues/233)) ([30cabee](https://github.com/andymai/brepjs/commit/30cabeee362224ec0ba0c73a226c721fa3df608a))

## [8.1.0](https://github.com/andymai/brepjs/compare/brepjs-v8.0.4...brepjs-v8.1.0) (2026-02-12)

### Features

- add composeTransforms and transformCopy API ([#231](https://github.com/andymai/brepjs/issues/231)) ([b4acf4e](https://github.com/andymai/brepjs/commit/b4acf4e1a7da25de6ad3ccc6a329eb8ace138e1d))

## [8.0.4](https://github.com/andymai/brepjs/compare/brepjs-v8.0.3...brepjs-v8.0.4) (2026-02-12)

### Performance Improvements

- optimize adjacency, distance queries, and rectangular pattern ([#229](https://github.com/andymai/brepjs/issues/229)) ([02c4645](https://github.com/andymai/brepjs/commit/02c46457c85477f2ec2f6fa5238c2c61b7dfd5da))

## [8.0.3](https://github.com/andymai/brepjs/compare/brepjs-v8.0.2...brepjs-v8.0.3) (2026-02-12)

### Performance Improvements

- optimize OCCT engine internals ([#227](https://github.com/andymai/brepjs/issues/227)) ([ac46a92](https://github.com/andymai/brepjs/commit/ac46a928398f24e5fefd7aaccdd356634ef89bdc))

## [8.0.2](https://github.com/andymai/brepjs/compare/brepjs-v8.0.1...brepjs-v8.0.2) (2026-02-11)

### Performance Improvements

- add simplePipe, sweep tuning, and .fuseAll() chain API ([#225](https://github.com/andymai/brepjs/issues/225)) ([060dfe7](https://github.com/andymai/brepjs/commit/060dfe7cf4ea7d8c3a85d47eb991817987371b0b))

## [8.0.1](https://github.com/andymai/brepjs/compare/brepjs-v8.0.0...brepjs-v8.0.1) (2026-02-11)

### Bug Fixes

- **site:** use correct CodeQL inline suppression format ([#221](https://github.com/andymai/brepjs/issues/221)) ([a2b3c3d](https://github.com/andymai/brepjs/commit/a2b3c3de05bb8b2a9174795e7851bfe6a9ce58e3))

## [8.0.0](https://github.com/andymai/brepjs/compare/brepjs-v7.5.0...brepjs-v8.0.0) (2026-02-11)

### ⚠ BREAKING CHANGES

- remove deprecated APIs and legacy types for v8.0.0

### Features

- remove deprecated APIs and legacy types for v8.0.0 ([a0a0995](https://github.com/andymai/brepjs/commit/a0a0995153573ebc69ea10f91c6418a916ef9afb))

## [7.5.0](https://github.com/andymai/brepjs/compare/brepjs-v7.4.2...brepjs-v7.5.0) (2026-02-10)

### Features

- **box:** add `at` and `centered` options, deprecate `center` ([#216](https://github.com/andymai/brepjs/issues/216)) ([9c2496e](https://github.com/andymai/brepjs/commit/9c2496e8236a461f576b7eb89732ca2dc633e3a4))

### Bug Fixes

- **lint:** use strict equality in box() center normalization ([1204a95](https://github.com/andymai/brepjs/commit/1204a95d18afa5bb835953b36b5d4ee45f5122e3))

## [7.4.2](https://github.com/andymai/brepjs/compare/brepjs-v7.4.1...brepjs-v7.4.2) (2026-02-09)

### Bug Fixes

- **plugin:** resolve critical issues for publication ([#208](https://github.com/andymai/brepjs/issues/208)) ([01df4d6](https://github.com/andymai/brepjs/commit/01df4d6567a595ceef5dd0548a3e32d721578079))
- **plugin:** simplify plugin.json to match Claude Code schema ([#211](https://github.com/andymai/brepjs/issues/211)) ([c834d85](https://github.com/andymai/brepjs/commit/c834d8546d45bc936b2501313b925118d69b3c7e))

### Reverts

- remove brepjs-plugin (not ready) ([#213](https://github.com/andymai/brepjs/issues/213)) ([18a2b3a](https://github.com/andymai/brepjs/commit/18a2b3ae6e9d4d0216a1fb63a859a4603a081ac6))

## [7.4.1](https://github.com/andymai/brepjs/compare/brepjs-v7.4.0...brepjs-v7.4.1) (2026-02-08)

### Bug Fixes

- **playground:** resolve SharedArrayBuffer and WASM loading issues ([#206](https://github.com/andymai/brepjs/issues/206)) ([84b6123](https://github.com/andymai/brepjs/commit/84b6123fa6399bc00efdebe8c1d52e1ea0e7602d))

## [7.4.0](https://github.com/andymai/brepjs/compare/brepjs-v7.3.0...brepjs-v7.4.0) (2026-02-08)

### Features

- **playground:** add automatic worker crash recovery ([0f66d61](https://github.com/andymai/brepjs/commit/0f66d615739f2502fb013ad1d16c1174c34acc3d))
- **playground:** add execution cancellation for iterative editing ([1d5a1a5](https://github.com/andymai/brepjs/commit/1d5a1a5bf09a5a879b8c7414c908bc3491808527))

### Bug Fixes

- **playground:** add runtime safety to WASM preloading and worker init ([f7bf7f8](https://github.com/andymai/brepjs/commit/f7bf7f8f2418635414776211b3f60b0c3aee48c2))

### Performance Improvements

- **playground:** optimize code execution speed for iterative development ([c3e3325](https://github.com/andymai/brepjs/commit/c3e33254e63cc9e9265e23410865a39f01e791c8))

## [7.3.0](https://github.com/andymai/brepjs/compare/brepjs-v7.2.0...brepjs-v7.3.0) (2026-02-08)

### Features

- accept ShapeFinder directly in fillet/chamfer/shell ([ac5a0f5](https://github.com/andymai/brepjs/commit/ac5a0f5c207236e033cd03a79ea4d9f9b3760914))
- add .done() method to wrapper as alias for .val ([042771f](https://github.com/andymai/brepjs/commit/042771fc78bf6e9eb7901f86d94e2947e4e9e087))
- add clean 2D API naming aliases ([a6b74ba](https://github.com/andymai/brepjs/commit/a6b74ba1194a46f8ce48490e11376854609e1af9))
- add OCCT error translation layer ([7c665c3](https://github.com/andymai/brepjs/commit/7c665c36f77b2d99747cfec8b221afb85a73ed56))
- add suggestion field to BrepError ([781ecc9](https://github.com/andymai/brepjs/commit/781ecc9ce9b1a2eecff395d6aec4dc5748869dd4))
- add volumeProps() and surfaceProps() to wrapper ([85c6f41](https://github.com/andymai/brepjs/commit/85c6f41960096a7875689a32fa7f552efce0cdd5))
- add white strokes to logo geometric shapes ([#194](https://github.com/andymai/brepjs/issues/194)) ([f7c9cb1](https://github.com/andymai/brepjs/commit/f7c9cb1787c6f8488aa1453b2d79b07db8bff1f1))
- pre-commit hook improvements to close quality gaps and improve performance ([#195](https://github.com/andymai/brepjs/issues/195)) ([c2fa973](https://github.com/andymai/brepjs/commit/c2fa973482f590843eeeab7c196da99cbb332f70))
- standardize Config → Options naming for consistency ([fdd8e02](https://github.com/andymai/brepjs/commit/fdd8e02cf8f743976570d0d9781bd444f16efbc5))
- update loading skeleton logo with geometric design ([25db27a](https://github.com/andymai/brepjs/commit/25db27a32449416d6b692e6d9bfd05d508d46b92))

### Bug Fixes

- increase stroke width on PWA icons for better visibility ([898d496](https://github.com/andymai/brepjs/commit/898d496ba641b733d404860d1415e84d6d79a986))
- regenerate PWA icons with white stroke logo ([f469dc1](https://github.com/andymai/brepjs/commit/f469dc18786ffc666c4bfdb16ae8d02bd57987d5))

## [7.2.0](https://github.com/andymai/brepjs/compare/brepjs-v7.1.0...brepjs-v7.2.0) (2026-02-08)

### Features

- standardize parameter naming to `at` and `axis` ([#191](https://github.com/andymai/brepjs/issues/191)) ([90a3ace](https://github.com/andymai/brepjs/commit/90a3ace641d656b878cea6a49073b68030cf6d6f))
- standardize parameter naming to `at` and `axis` ([#191](https://github.com/andymai/brepjs/issues/191)) ([85885c2](https://github.com/andymai/brepjs/commit/85885c27f1761a5bcec8d8877210754536cf53ac))

## [7.1.0](https://github.com/andymai/brepjs/compare/brepjs-v7.0.0...brepjs-v7.1.0) (2026-02-08)

### Features

- complete wrapper API and improve consistency ([#188](https://github.com/andymai/brepjs/issues/188)) ([bc180b3](https://github.com/andymai/brepjs/commit/bc180b380fd6dd523f5eb7f38d92c9c717b8c9a0))

## [7.0.0](https://github.com/andymai/brepjs/compare/brepjs-v6.0.0...brepjs-v7.0.0) (2026-02-08)

### ⚠ BREAKING CHANGES

- remove all legacy API names and pipe() wrapper ([#186](https://github.com/andymai/brepjs/issues/186))

### Features

- remove all legacy API names and pipe() wrapper ([#186](https://github.com/andymai/brepjs/issues/186)) ([7d2f06c](https://github.com/andymai/brepjs/commit/7d2f06ca0f31c8555cc4e64ff71f5935580ed9a2)), closes [#183](https://github.com/andymai/brepjs/issues/183)

## [6.0.0](https://github.com/andymai/brepjs/compare/brepjs-v5.0.0...brepjs-v6.0.0) (2026-02-07)

### ⚠ BREAKING CHANGES

- remove all deprecated APIs ([#183](https://github.com/andymai/brepjs/issues/183))

### Features

- remove all deprecated APIs ([#183](https://github.com/andymai/brepjs/issues/183)) ([8e7ee85](https://github.com/andymai/brepjs/commit/8e7ee8525b50ee85271d7d59eae7df83191ce209))

## [5.0.0](https://github.com/andymai/brepjs/compare/brepjs-v4.29.3...brepjs-v5.0.0) (2026-02-07)

### ⚠ BREAKING CHANGES

- Remove all deprecated code with no migration path.

### Features

- remove all deprecated APIs ([a0a3f6c](https://github.com/andymai/brepjs/commit/a0a3f6c95743dc1716cf1a694c8679376df2cabe))

## [4.29.3](https://github.com/andymai/brepjs/compare/brepjs-v4.29.2...brepjs-v4.29.3) (2026-02-07)

### Bug Fixes

- **site:** regenerate Monaco types with v5 API ([5bad513](https://github.com/andymai/brepjs/commit/5bad513fb42edc2c54cc693650da7ea910450d72))

## [4.29.2](https://github.com/andymai/brepjs/compare/brepjs-v4.29.1...brepjs-v4.29.2) (2026-02-07)

### Bug Fixes

- **site:** pin brepjs &gt;=4.29.0 for v5 API ([1291971](https://github.com/andymai/brepjs/commit/12919710b2065c02c0b6163e4d7d863a0d930139))

## [4.29.1](https://github.com/andymai/brepjs/compare/brepjs-v4.29.0...brepjs-v4.29.1) (2026-02-07)

### Bug Fixes

- trigger redeploy with brepjs 4.29.0 ([041e8ea](https://github.com/andymai/brepjs/commit/041e8ea829adaf323973609b36db81eb24e42889))

## [4.29.0](https://github.com/andymai/brepjs/compare/brepjs-v4.28.0...brepjs-v4.29.0) (2026-02-07)

### Features

- **site:** update playground examples to v5 API ([#177](https://github.com/andymai/brepjs/issues/177)) ([c1c2a0c](https://github.com/andymai/brepjs/commit/c1c2a0c1e7b911fda540b07c7e79ce719449fed0))

## [4.28.0](https://github.com/andymai/brepjs/compare/brepjs-v4.27.1...brepjs-v4.28.0) (2026-02-07)

### Features

- **site:** comprehensive site review overhaul ([#172](https://github.com/andymai/brepjs/issues/172)) ([550636d](https://github.com/andymai/brepjs/commit/550636d66b075d37ef6311774c17d7b1d2a43759))

### Bug Fixes

- replace removed API aliases and improve CI portability ([#175](https://github.com/andymai/brepjs/issues/175)) ([9d2254f](https://github.com/andymai/brepjs/commit/9d2254f0a618fe842c6c1f32028a3125121ef796))

## [4.27.1](https://github.com/andymai/brepjs/compare/brepjs-v4.27.0...brepjs-v4.27.1) (2026-02-07)

### Bug Fixes

- address PR review comments from PRs [#139](https://github.com/andymai/brepjs/issues/139)–[#166](https://github.com/andymai/brepjs/issues/166) ([#170](https://github.com/andymai/brepjs/issues/170)) ([727c577](https://github.com/andymai/brepjs/commit/727c5778fd6a307eca85f2730d740d56e12218d2))

## [4.27.0](https://github.com/andymai/brepjs/compare/brepjs-v4.26.0...brepjs-v4.27.0) (2026-02-07)

### Features

- add SVG preview gallery to README (Visual Examples 9→10) ([#168](https://github.com/andymai/brepjs/issues/168)) ([4ebb0a3](https://github.com/andymai/brepjs/commit/4ebb0a3ae1d3bd604332cbc7dbed5104b0bb2f38))

## [4.26.0](https://github.com/andymai/brepjs/compare/brepjs-v4.25.0...brepjs-v4.26.0) (2026-02-07)

### Features

- split brepjs/core into focused sub-paths (API Organization 9→10) ([#166](https://github.com/andymai/brepjs/issues/166)) ([d3abd35](https://github.com/andymai/brepjs/commit/d3abd3547d20199481431cf906790d8a4b1444d7))

## [4.25.0](https://github.com/andymai/brepjs/compare/brepjs-v4.24.0...brepjs-v4.25.0) (2026-02-07)

### Features

- remove legacy aliases from barrel exports (Naming 10/10) ([#164](https://github.com/andymai/brepjs/issues/164)) ([c0a221c](https://github.com/andymai/brepjs/commit/c0a221c79a42b8f746e1f2bbaee66e1eba1e740a))

## [4.24.0](https://github.com/andymai/brepjs/compare/brepjs-v4.23.0...brepjs-v4.24.0) (2026-02-07)

### Features

- brepjs/quick auto-init entry point and learning resources (Learning Curve 6→10) ([#162](https://github.com/andymai/brepjs/issues/162)) ([bef5805](https://github.com/andymai/brepjs/commit/bef5805b372ecf94c90ca3c3a0af79c3a64cd428))

## [4.23.0](https://github.com/andymai/brepjs/compare/brepjs-v4.22.0...brepjs-v4.23.0) (2026-02-07)

### Features

- visual output examples and browser viewer (Examples Quality 8→10) ([#160](https://github.com/andymai/brepjs/issues/160)) ([e8d12db](https://github.com/andymai/brepjs/commit/e8d12db91783db4715daf601a234d59d7440c2fc))

## [4.22.0](https://github.com/andymai/brepjs/compare/brepjs-v4.21.3...brepjs-v4.22.0) (2026-02-07)

### Features

- hosted TypeDoc API reference and function lookup table (API Discoverability 8→10) ([#157](https://github.com/andymai/brepjs/issues/157)) ([2d3dd8b](https://github.com/andymai/brepjs/commit/2d3dd8bb12523b97c1d4ab20be103296f7f621a3))

## [4.21.3](https://github.com/andymai/brepjs/compare/brepjs-v4.21.2...brepjs-v4.21.3) (2026-02-07)

### Bug Fixes

- **ci:** use correct release-please output key for root package ([b5fc4f0](https://github.com/andymai/brepjs/commit/b5fc4f0a5875d7b4f1a49acac3ac1fa5a3df0320))

## [4.21.2](https://github.com/andymai/brepjs/compare/brepjs-v4.21.1...brepjs-v4.21.2) (2026-02-07)

### Bug Fixes

- address Vercel build warnings ([d92da72](https://github.com/andymai/brepjs/commit/d92da72e186f1b6d0a6ea64efed98aaca4bbe0e3))

## [4.21.1](https://github.com/andymai/brepjs/compare/brepjs-v4.21.0...brepjs-v4.21.1) (2026-02-07)

### Bug Fixes

- **vercel:** use cd instead of -w flag for build command ([60ddc5f](https://github.com/andymai/brepjs/commit/60ddc5f94c46d13a9cb29de94f4d364f4d0251a1))

## [4.21.0](https://github.com/andymai/brepjs/compare/brepjs-v4.20.0...brepjs-v4.21.0) (2026-02-07)

### Features

- null-shape pre-validation for measurement and interference (Type Safety 9→10) ([#152](https://github.com/andymai/brepjs/issues/152)) ([1fadec4](https://github.com/andymai/brepjs/commit/1fadec43558e8e6915926df92cd6a5a5aee67d4a))

## [4.20.0](https://github.com/andymai/brepjs/compare/brepjs-v4.19.0...brepjs-v4.20.0) (2026-02-07)

### Features

- add pre-validation and improve error context (Error Handling 8→10) ([#149](https://github.com/andymai/brepjs/issues/149)) ([2cd9ee7](https://github.com/andymai/brepjs/commit/2cd9ee75d547f749bfa0efb2ace1ddf9cce8136d))

## [4.19.0](https://github.com/andymai/brepjs/compare/brepjs-v4.18.5...brepjs-v4.19.0) (2026-02-07)

### Features

- add sub-path imports and Which API guide (Discoverability 7→10) ([#143](https://github.com/andymai/brepjs/issues/143)) ([02e2d14](https://github.com/andymai/brepjs/commit/02e2d14c3c5873cf4e6f9d24820ad26f10277d0f))
- split find() into findAll() and findUnique() (Type Safety 8→10) ([#147](https://github.com/andymai/brepjs/issues/147)) ([ae0dd9f](https://github.com/andymai/brepjs/commit/ae0dd9f91ae3b129b9b1602fb06ef944108ca4fc))
- symmetric boolean naming and remove deprecated barrel exports (Naming 9→10) ([#148](https://github.com/andymai/brepjs/issues/148)) ([63444be](https://github.com/andymai/brepjs/commit/63444be0366c96baf7456aff297596749139c901))

## [4.18.5](https://github.com/andymai/brepjs/compare/brepjs-v4.18.4...brepjs-v4.18.5) (2026-02-07)

### Bug Fixes

- unify finder API with immutable cornerFinder() factory ([#139](https://github.com/andymai/brepjs/issues/139)) ([07fdb8a](https://github.com/andymai/brepjs/commit/07fdb8a77b88700bde03dca7f832332c9c3e870c))

## [4.18.4](https://github.com/andymai/brepjs/compare/brepjs-v4.18.3...brepjs-v4.18.4) (2026-02-07)

### Bug Fixes

- consistent Result returns for error handling ([#137](https://github.com/andymai/brepjs/issues/137)) ([65cdfd6](https://github.com/andymai/brepjs/commit/65cdfd60bedf3d22e02245d1fc43b11c1091bcc7))

## [4.18.3](https://github.com/andymai/brepjs/compare/brepjs-v4.18.2...brepjs-v4.18.3) (2026-02-07)

### Bug Fixes

- improve naming clarity, remove castShape ceremony ([#135](https://github.com/andymai/brepjs/issues/135)) ([15427fc](https://github.com/andymai/brepjs/commit/15427fc7c8786147aa672e1346b1e8a17e05e351))

## [4.18.2](https://github.com/andymai/brepjs/compare/brepjs-v4.18.1...brepjs-v4.18.2) (2026-02-07)

### Bug Fixes

- narrow AnyShape params to precise branded types ([#133](https://github.com/andymai/brepjs/issues/133)) ([d0ddae7](https://github.com/andymai/brepjs/commit/d0ddae774443e3f3558a6c85dc481fcf255ba535))

## [4.18.1](https://github.com/andymai/brepjs/compare/brepjs-v4.18.0...brepjs-v4.18.1) (2026-02-07)

### Bug Fixes

- resolve CodeQL security alerts ([#131](https://github.com/andymai/brepjs/issues/131)) ([f13e1a2](https://github.com/andymai/brepjs/commit/f13e1a27b932ea9d3516c4a97e43e16ad688d448))

## [4.18.0](https://github.com/andymai/brepjs/compare/brepjs-v4.17.1...brepjs-v4.18.0) (2026-02-07)

### Features

- **site:** playground UX overhaul ([#122](https://github.com/andymai/brepjs/issues/122)) ([ff581c3](https://github.com/andymai/brepjs/commit/ff581c3d5fb77fbe933ba1d4c9eb417cbbb478af))

### Bug Fixes

- **site:** address PR [#122](https://github.com/andymai/brepjs/issues/122) feedback ([#125](https://github.com/andymai/brepjs/issues/125)) ([2ba4137](https://github.com/andymai/brepjs/commit/2ba4137035b8f8637fcbf7e082ec0b81685483d2))

## [4.17.1](https://github.com/andymai/brepjs/compare/brepjs-v4.17.0...brepjs-v4.17.1) (2026-02-06)

### Bug Fixes

- **site:** use npm packages for Vercel deployment ([#120](https://github.com/andymai/brepjs/issues/120)) ([cd03716](https://github.com/andymai/brepjs/commit/cd03716141b5dc33294079af8759fdfb5863db0c))

## [4.17.0](https://github.com/andymai/brepjs/compare/brepjs-v4.16.0...brepjs-v4.17.0) (2026-02-06)

### Features

- **site:** landing page + playground with spiral staircase hero ([#110](https://github.com/andymai/brepjs/issues/110)) ([55cacd3](https://github.com/andymai/brepjs/commit/55cacd395c29cfdd4447a8072d82325581543325))

## [4.16.0](https://github.com/andymai/brepjs/compare/brepjs-v4.15.0...brepjs-v4.16.0) (2026-02-06)

### Features

- quick wins phase 2 + comprehensive llms.txt rewrite ([#111](https://github.com/andymai/brepjs/issues/111)) ([1ff2f30](https://github.com/andymai/brepjs/commit/1ff2f30242e0e03bf3015abddd909435b1a9f879))

## [4.15.0](https://github.com/andymai/brepjs/compare/brepjs-v4.14.0...brepjs-v4.15.0) (2026-02-06)

### Features

- add quick wins — kernelCall, pipeline, BSpline curves, 3MF export, SVG import, and more ([#108](https://github.com/andymai/brepjs/issues/108)) ([7c48763](https://github.com/andymai/brepjs/commit/7c48763951ecfb321ab6f5b09a8c720f0807e8ec))

## [4.14.0](https://github.com/andymai/brepjs/compare/brepjs-v4.13.0...brepjs-v4.14.0) (2026-02-06)

### Features

- add auto-healing pipeline and surface curvature ([#100](https://github.com/andymai/brepjs/issues/100)) ([2d2ac6e](https://github.com/andymai/brepjs/commit/2d2ac6e2f4f3b014c06e72b408971008c67121a1))

## [4.13.0](https://github.com/andymai/brepjs/compare/brepjs-v4.12.0...brepjs-v4.13.0) (2026-02-06)

### Features

- add glTF PBR materials and DXF export ([#99](https://github.com/andymai/brepjs/issues/99)) ([85c7abe](https://github.com/andymai/brepjs/commit/85c7abe47e565bc3cf05aa1e2e3659d3b1bd5d12))

## [4.12.0](https://github.com/andymai/brepjs/compare/brepjs-v4.11.0...brepjs-v4.12.0) (2026-02-06)

### Features

- add vertex finder and topology query functions ([#97](https://github.com/andymai/brepjs/issues/97)) ([8031fa2](https://github.com/andymai/brepjs/commit/8031fa2d6b235596063619da6159557d26d5a6fc))

## [4.11.0](https://github.com/andymai/brepjs/compare/brepjs-v4.10.0...brepjs-v4.11.0) (2026-02-06)

### Features

- add slicing, measurement aliases, topo caching, AbortSignal ([#96](https://github.com/andymai/brepjs/issues/96)) ([47e5aef](https://github.com/andymai/brepjs/commit/47e5aefd99fa201a5ae11c370bab13e7ed3980b9))

## [4.10.0](https://github.com/andymai/brepjs/compare/brepjs-v4.9.0...brepjs-v4.10.0) (2026-02-06)

### Features

- add healing ops, point-in-face, and splitter to kernel ([#103](https://github.com/andymai/brepjs/issues/103)) ([9e27811](https://github.com/andymai/brepjs/commit/9e27811a1db3dd52eccba850765eee313ee34744))
- promote isValid, sew, offsetWire2D, distance into kernel ([#94](https://github.com/andymai/brepjs/issues/94)) ([37ca207](https://github.com/andymai/brepjs/commit/37ca207fbf37f7ff31d0c85f20f09e6367d9204b))

## [4.9.0](https://github.com/andymai/brepjs/compare/brepjs-v4.8.0...brepjs-v4.9.0) (2026-02-06)

### Features

- improve error handling and add deprecation tags ([#98](https://github.com/andymai/brepjs/issues/98)) ([918ff5b](https://github.com/andymai/brepjs/commit/918ff5bac559c160de78e2116c515522f4b312c2))

## [4.8.0](https://github.com/andymai/brepjs/compare/brepjs-v4.7.1...brepjs-v4.8.0) (2026-02-06)

### Features

- add IGES import/export support ([#90](https://github.com/andymai/brepjs/issues/90)) ([e6b75d4](https://github.com/andymai/brepjs/commit/e6b75d432180ec1a380d58b8ed3fd86401bd94b3))
- add parametric history module ([#89](https://github.com/andymai/brepjs/issues/89)) ([baad772](https://github.com/andymai/brepjs/commit/baad77215aa29c0d8403dd1012fe3e2a4740c100))
- add web worker protocol and helpers ([#91](https://github.com/andymai/brepjs/issues/91)) ([a7f4f06](https://github.com/andymai/brepjs/commit/a7f4f0676975222705279f9f1f44e8bd60b26924))

## [4.7.1](https://github.com/andymai/brepjs/compare/brepjs-v4.7.0...brepjs-v4.7.1) (2026-02-06)

### Bug Fixes

- widen brepjs-opencascade version range to accept 0.6.0 ([577e783](https://github.com/andymai/brepjs/commit/577e78306b06d5b52476f6b4f7f193674112c5f3))

## [4.7.0](https://github.com/andymai/brepjs/compare/brepjs-v4.6.0...brepjs-v4.7.0) (2026-02-06)

### Features

- add AbortSignal cancellation to long-running operations ([#79](https://github.com/andymai/brepjs/issues/79)) ([0031823](https://github.com/andymai/brepjs/commit/00318230a078b8616f2965dcde0291b79e11dc44))
- functional modifier operations (fillet, chamfer, shell, offset) ([#75](https://github.com/andymai/brepjs/issues/75)) ([8710738](https://github.com/andymai/brepjs/commit/8710738fb41ce5d94d4a1fe22c875b5932f2ef9b))
- shape healing and validation functions ([#77](https://github.com/andymai/brepjs/issues/77)) ([f783842](https://github.com/andymai/brepjs/commit/f7838423ee30e9d5b4ba938fe01c141b5304a723))
- topology adjacency queries ([#76](https://github.com/andymai/brepjs/issues/76)) ([4752fa3](https://github.com/andymai/brepjs/commit/4752fa3cf75dff8bfc9e077f4c4c981ffff1be54))
- type OcShape as TopoDS_Shape instead of any ([#78](https://github.com/andymai/brepjs/issues/78)) ([6112bc7](https://github.com/andymai/brepjs/commit/6112bc732d07134dd38e46bb84f132025d5b9ba3))

## [4.6.0](https://github.com/andymai/brepjs/compare/brepjs-v4.5.0...brepjs-v4.6.0) (2026-02-06)

### Features

- add glTF 2.0 and GLB export ([#69](https://github.com/andymai/brepjs/issues/69)) ([e16be4b](https://github.com/andymai/brepjs/commit/e16be4bf8e959e6c8d6950938cd9db30e5b07de5))
- add immutable assembly graph for shape hierarchies ([#70](https://github.com/andymai/brepjs/issues/70)) ([a4d1bd5](https://github.com/andymai/brepjs/commit/a4d1bd53d4904592a83d5df10c84c7fc6697de3d))
- add interference detection between shapes ([#73](https://github.com/andymai/brepjs/issues/73)) ([b03708c](https://github.com/andymai/brepjs/commit/b03708c10b2f5159904189a2427a573afa5d70a4))
- add subpath exports for core, query, and measurement ([#71](https://github.com/andymai/brepjs/issues/71)) ([f1d21db](https://github.com/andymai/brepjs/commit/f1d21db30a33102dabf5fe21c92ef9467fe340e0))
- add UV texture coordinates to mesh output ([#72](https://github.com/andymai/brepjs/issues/72)) ([bffbd9b](https://github.com/andymai/brepjs/commit/bffbd9ba0db5bbbfc1910103968de83ee78368c6))

## [4.5.0](https://github.com/andymai/brepjs/compare/brepjs-v4.4.0...brepjs-v4.5.0) (2026-02-06)

### Features

- add wireFinder() immutable wire query builder ([#67](https://github.com/andymai/brepjs/issues/67)) ([6bafa6d](https://github.com/andymai/brepjs/commit/6bafa6de12e5c15b17078b5fd57cee14df6aef28))

## [4.4.0](https://github.com/andymai/brepjs/compare/brepjs-v4.3.0...brepjs-v4.4.0) (2026-02-06)

### Features

- chamfer with distance + angle ([#65](https://github.com/andymai/brepjs/issues/65)) ([b2b6039](https://github.com/andymai/brepjs/commit/b2b6039a18ce1a94343063404b31dba4a34ae83a))

## [4.3.0](https://github.com/andymai/brepjs/compare/brepjs-v4.2.0...brepjs-v4.3.0) (2026-02-06)

### Features

- add lazy topology iterators ([#63](https://github.com/andymai/brepjs/issues/63)) ([c7f6de3](https://github.com/andymai/brepjs/commit/c7f6de36bf1c3d56f4c2c46846bc95cb8e932854))
- add linear and circular pattern operations ([#59](https://github.com/andymai/brepjs/issues/59)) ([7b20234](https://github.com/andymai/brepjs/commit/7b20234e5a6f189b72793b5fab17ffd81ee3af93))
- add optional metadata field to BrepError ([#61](https://github.com/andymai/brepjs/issues/61)) ([c74a378](https://github.com/andymai/brepjs/commit/c74a37852a227745a12cb7bcb2ba997de4bc07a3))
- add section/slice operation ([#60](https://github.com/andymai/brepjs/issues/60)) ([1debde8](https://github.com/andymai/brepjs/commit/1debde8bb5b559f1561f7cba488119b817b2e325))
- add Three.js BufferGeometry helpers ([#62](https://github.com/andymai/brepjs/issues/62)) ([889f81c](https://github.com/andymai/brepjs/commit/889f81c13483ac87829176aeb09b01a984723ad0))

## [4.2.0](https://github.com/andymai/brepjs/compare/brepjs-v4.1.0...brepjs-v4.2.0) (2026-02-06)

### Features

- add BrepErrorCode enum ([#57](https://github.com/andymai/brepjs/issues/57)) ([4046e81](https://github.com/andymai/brepjs/commit/4046e81a322df28da5fb216b01080ef0da2fcb14))

## [4.1.0](https://github.com/andymai/brepjs/compare/brepjs-v4.0.4...brepjs-v4.1.0) (2026-02-06)

### Features

- add cone and torus primitive constructors ([#56](https://github.com/andymai/brepjs/issues/56)) ([61a488d](https://github.com/andymai/brepjs/commit/61a488d79c6f1d8da1ac596e39e03babacb90242))

## [4.0.4](https://github.com/andymai/brepjs/compare/brepjs-v4.0.3...brepjs-v4.0.4) (2026-02-04)

### Performance Improvements

- cache asTopo lookup map ([4971a46](https://github.com/andymai/brepjs/commit/4971a46c12f2ad24fb397731a6af7f0010f350c7))
- cache topology type enum maps ([1cc4490](https://github.com/andymai/brepjs/commit/1cc4490b353d223b727f3151a2140be154652c96))
- single-pass element extraction in finders ([7430a86](https://github.com/andymai/brepjs/commit/7430a86bbe9fe18a9c16f376d37963014172cb42))
- use index ranges in fuseAllPairwise to avoid allocations ([30b7231](https://github.com/andymai/brepjs/commit/30b723172f0337dc51795194ec59e00c3acb2e3e))

## [4.0.3](https://github.com/andymai/brepjs/compare/brepjs-v4.0.2...brepjs-v4.0.3) (2026-02-04)

### Bug Fixes

- critical bug fixes from code review ([#51](https://github.com/andymai/brepjs/issues/51)) ([9f553e7](https://github.com/andymai/brepjs/commit/9f553e71129a4511af85deab12dfeee33acfdf5b))

## [4.0.2](https://github.com/andymai/brepjs/compare/brepjs-v4.0.1...brepjs-v4.0.2) (2026-02-04)

### Bug Fixes

- format BrepError in unwrap() for readable error messages ([4dd9c9d](https://github.com/andymai/brepjs/commit/4dd9c9d94fed47f83a45fc6fcb5513377c34c531))

## [4.0.1](https://github.com/andymai/brepjs/compare/brepjs-v4.0.0...brepjs-v4.0.1) (2026-02-04)

### Bug Fixes

- use OCCT shape type enum for isShape3D checks to avoid minification issues ([f3e0939](https://github.com/andymai/brepjs/commit/f3e09398d70c166de6c551f3cc3cbb6e0a207852))

## [4.0.0](https://github.com/andymai/brepjs/compare/brepjs-v3.0.2...brepjs-v4.0.0) (2026-02-04)

### ⚠ BREAKING CHANGES

- remove deprecated geometry classes from internal usage ([#40](https://github.com/andymai/brepjs/issues/40))
- remove all deprecated legacy APIs ([#37](https://github.com/andymai/brepjs/issues/37))
- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21))

### Features

- add functional API modules for topology, operations, query, measurement, and io ([721e04b](https://github.com/andymai/brepjs/commit/721e04b786893c9e35279d85195d9354b0453ade))
- add functional core type system and upgrade to TS 5.9 ([7d054fc](https://github.com/andymai/brepjs/commit/7d054fccba042b98ac5dd0b168685d8427b7ebe0))
- add Phase 2 functional 2D layer modules ([d738d83](https://github.com/andymai/brepjs/commit/d738d83262291c9d9770e74810dfcb71c88a4cdd))
- add Phase 3 sketching layer functional core ([a0faa97](https://github.com/andymai/brepjs/commit/a0faa97b20b6984ca2c07eacf60d1620e142c110))
- add Phase 4 projection camera functional API and text tests ([c7c1e34](https://github.com/andymai/brepjs/commit/c7c1e34e3e172240cdcaa88f1e26508ea20e9dd7))
- add Result&lt;T, E&gt; type and BrepError domain errors ([5b400f1](https://github.com/andymai/brepjs/commit/5b400f11ae3acf7410057e826ab3ddd3676319ef))
- focused improvement sprint - DX, quality, performance, production readiness ([#36](https://github.com/andymai/brepjs/issues/36)) ([2cebdd5](https://github.com/andymai/brepjs/commit/2cebdd56086eba999a35a8e02bbeea4d328657ea))
- **opencascade:** add multi-threaded WASM build ([e042efd](https://github.com/andymai/brepjs/commit/e042efd61cd2d296576798f56fa24ff761ab4d51))

### Bug Fixes

- add explicit permissions to workflow files ([#8](https://github.com/andymai/brepjs/issues/8)) ([4e78f95](https://github.com/andymai/brepjs/commit/4e78f95d7346a23c8d1b4182ffe9b9376cb0a1d0))
- add input validation to makeBezierCurve and CompoundSketch ([24d3580](https://github.com/andymai/brepjs/commit/24d3580ad6d12d78900ccc0d11d57f7a9453191b))
- add safety checks and fix memory leaks ([#29](https://github.com/andymai/brepjs/issues/29)) ([5260393](https://github.com/andymai/brepjs/commit/5260393283944ed234046e7112ce3c12d6aacdb2))
- add wire edges to non-planar face builder in kernel adapter ([340bdb3](https://github.com/andymai/brepjs/commit/340bdb370f6271dca1a0ead29959b5b374bebb65))
- align hashPoint precision with PRECISION_INTERSECTION ([#34](https://github.com/andymai/brepjs/issues/34)) ([bc84b64](https://github.com/andymai/brepjs/commit/bc84b641f7563b5d7eaff3ee6e7eec43036b3315))
- **brepjs-opencascade:** add repository field for npm provenance ([5f9edf7](https://github.com/andymai/brepjs/commit/5f9edf76f593dabb4702d5264550291d4231df7d))
- **ci:** pin ytt to v0.50.0 for opencascade build ([#12](https://github.com/andymai/brepjs/issues/12)) ([6a34f3a](https://github.com/andymai/brepjs/commit/6a34f3a402031e5d53e373d0beac8e60a16b7cb7))
- **ci:** use checked-in build-config instead of running ytt ([#14](https://github.com/andymai/brepjs/issues/14)) ([6cc2e53](https://github.com/andymai/brepjs/commit/6cc2e5388a0952ec41a5571302b56141efa5b420))
- comprehensive memory leak fixes across codebase ([#31](https://github.com/andymai/brepjs/issues/31)) ([207aa8e](https://github.com/andymai/brepjs/commit/207aa8e49451b7b324e436eef0ccc2e8a8de256d))
- correct bulgeArc Y-coordinate and resolve pre-existing typecheck errors ([fe15053](https://github.com/andymai/brepjs/commit/fe15053132b22a1074a79b2602662da1b05a0a65))
- delete leaked OCCT objects in buildLawFromProfile and buildCompoundOc ([8e1941c](https://github.com/andymai/brepjs/commit/8e1941ccbf137accf4e05b7f5608138848ef0d1a))
- delete leaked OCCT objects in ProjectionCamera.lookAt and 2D offset ([8d37047](https://github.com/andymai/brepjs/commit/8d37047e6e8fe5c81bc6655bfb8ba5be70e83660))
- delete transformer in Transformation.transform() to prevent memory leak ([2bff11f](https://github.com/andymai/brepjs/commit/2bff11f5f849980805bd4392f2083e488accd549))
- drawProjection crash, add coverage thresholds and pre-commit check ([a49e3e5](https://github.com/andymai/brepjs/commit/a49e3e563f5fcdfa9d5210b9713345b458feb0a7))
- ensure importSTEP/importSTL clean up on all paths ([5024479](https://github.com/andymai/brepjs/commit/5024479a2c4794ab957b0e1e173625b8a5146b98))
- guard against division by zero in miter offset and avoid array mutation in reverseSegment ([37cb6c1](https://github.com/andymai/brepjs/commit/37cb6c1b4c40ad6a95357bc5187b3035d6d09425))
- guard normalize2d against zero-length vector division ([ad42780](https://github.com/andymai/brepjs/commit/ad4278083601124ced05ded000b24636fec37681))
- improve error handling across multiple modules ([61e4f96](https://github.com/andymai/brepjs/commit/61e4f962611cff2c0557cb13038cec7d440024c9))
- make MeshData compatible with embind copy semantics ([#15](https://github.com/andymai/brepjs/issues/15)) ([5d7cb66](https://github.com/andymai/brepjs/commit/5d7cb665afc561f21add1ffb24fa62276d51bb2e))
- make WrappingObj.delete() idempotent ([1823bbd](https://github.com/andymai/brepjs/commit/1823bbd236b7eb81daa6509515f548a2a4623377))
- memory leaks and code quality improvements ([#30](https://github.com/andymai/brepjs/issues/30)) ([ee9fb2f](https://github.com/andymai/brepjs/commit/ee9fb2faffd5e0295e9b92da48a0d605ccebff5a))
- memory leaks on error paths and axis helpers ([#27](https://github.com/andymai/brepjs/issues/27)) ([8c2d469](https://github.com/andymai/brepjs/commit/8c2d469ebd51309faa04e686060d54bea007bc8a))
- memory leaks, file I/O race conditions, and dead code ([#24](https://github.com/andymai/brepjs/issues/24)) ([735e52f](https://github.com/andymai/brepjs/commit/735e52ffa8748627b751847c232408114aa6c3b5))
- memory management and correctness improvements ([#26](https://github.com/andymai/brepjs/issues/26)) ([acf8687](https://github.com/andymai/brepjs/commit/acf8687c6b35212a05887c9733aa5ab50d0ac138))
- **opencascade:** disable exception catching in threaded build ([c316b93](https://github.com/andymai/brepjs/commit/c316b93ae6d200cad5716299390c25069a6a63da))
- optimize mesh rendering and fix distance query memory leaks ([9b3fb30](https://github.com/andymai/brepjs/commit/9b3fb30e9e4c6a2a7998f8300ced1aaa81d24bec))
- pass required Message_ProgressRange to BRepExtrema Perform() ([28ae316](https://github.com/andymai/brepjs/commit/28ae31688250c546cfc3408d4c90a1abdef4bf85))
- plug intermediate Vector leaks in Plane methods ([888ec1e](https://github.com/andymai/brepjs/commit/888ec1e0ae88e20ff32fe3ff5e2875dd744625d7))
- plug memory leaks in edgesToDrawing, drawFaceOutline, and baseFace setter ([facf83f](https://github.com/andymai/brepjs/commit/facf83f2316bb18749f83c3570036c66cb2f20fd))
- plug memory leaks in occtAdapter for makeEdge, loft, sweep, mesh, importSTEP ([a087cb5](https://github.com/andymai/brepjs/commit/a087cb53ab97d157cdec9a03c48ef1397a913e17))
- plug Vector leaks in CompoundSketch.extrude and makePlaneFromFace ([df7d5f7](https://github.com/andymai/brepjs/commit/df7d5f7ae71419e3eba1af4be9d0fddd2c728036))
- plug Vector leaks in ProjectionCamera and makeTangentArc ([586fc42](https://github.com/andymai/brepjs/commit/586fc428bfcd9d4f18ff514853c8b9bd4693cbbb))
- plug Vector leaks in supportExtrude, complexExtrude, twistExtrude ([038606e](https://github.com/andymai/brepjs/commit/038606e7e30cdf567ded5aa9aea3827ab3395c46))
- plug Vector leaks in Transformation.translate and BoundingBox.repr ([d5721a0](https://github.com/andymai/brepjs/commit/d5721a082101a98815f65fb214bed63f1aa8c408))
- prevent memory leaks in Plane transforms and delete ([719fcce](https://github.com/andymai/brepjs/commit/719fccec5050b5df24e349928e0e145501418403))
- prevent memory leaks in Sketcher pointer and lifecycle ([a16155b](https://github.com/andymai/brepjs/commit/a16155b3ac6c4e82c264fc0e77d2f9227810dd57))
- remove console.error calls from library code ([74c58b3](https://github.com/andymai/brepjs/commit/74c58b3b17801851412b61058093338b79b81724))
- remove console.warn from fillet/chamfer corner operations ([17d0d17](https://github.com/andymai/brepjs/commit/17d0d17ad064cd42fdd3da68cff9b0040003851c))
- replace lazy text dependency injection with direct imports ([759e8e1](https://github.com/andymai/brepjs/commit/759e8e11e6e72e9616a96d334496f9e30f615926))
- resolve layer boundary violation — move bug/BrepBugError to utils ([ded6e68](https://github.com/andymai/brepjs/commit/ded6e6828e79efb5148135a8e10e74325a9679d5))
- stop compoundShapes from deleting caller-owned shapes ([c5a90e0](https://github.com/andymai/brepjs/commit/c5a90e070dbe79079ed195861f4558aa8ef9e46f))
- type blueprint sketchOnPlane/sketchOnFace, remove stale TODOs, add isCompSolid ([e0ba86a](https://github.com/andymai/brepjs/commit/e0ba86ae87c4daef5759e0e6b9f4306023aef1c3))
- type textBlueprints return as Blueprints and remove console.warn ([8fe3542](https://github.com/andymai/brepjs/commit/8fe3542b298621ef601ba725768873951ea2fdc1))
- use epsilon comparison for floating-point validation ([81de132](https://github.com/andymai/brepjs/commit/81de132b0f65a4e200f6c4ab8cd027be8d9e7671))
- use IsSame to prevent hash collisions in shape iteration ([09d1a04](https://github.com/andymai/brepjs/commit/09d1a041da1f53ca5e3759036f373e1dbeae4755))
- use recursive pairwise fuse in fuseAll instead of compounds ([#18](https://github.com/andymai/brepjs/issues/18)) ([8d161b8](https://github.com/andymai/brepjs/commit/8d161b88005db56ad88adcd441400db750dd900b))
- wrap smoothSplineTo in try-finally for exception-safe GC ([c3036a3](https://github.com/andymai/brepjs/commit/c3036a3d62bdd6d3b81a52a212afae90a7ea4a43))

### Performance Improvements

- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21)) ([f7ce008](https://github.com/andymai/brepjs/commit/f7ce00802d23174b3d29f189554f5cc9ba8f41c6))
- bulk C++ mesh extraction with unified APIs ([#9](https://github.com/andymai/brepjs/issues/9)) ([65709bf](https://github.com/andymai/brepjs/commit/65709bf7f19eaf454da1491279e77b820409b86a))
- cache hot-path maps and fix builder leak in kernel adapter ([e77a65e](https://github.com/andymai/brepjs/commit/e77a65e310a26bb7517362a9e91a5f81f6c97df9))
- edge mesh caching and bulk C++ extractors ([#23](https://github.com/andymai/brepjs/issues/23)) ([347f5a3](https://github.com/andymai/brepjs/commit/347f5a35fec301a608cbdf0cad5d2c83a50d2d65))
- optimize O(n²) to O(1) lookup in boolean operations ([#32](https://github.com/andymai/brepjs/issues/32)) ([8c64db6](https://github.com/andymai/brepjs/commit/8c64db6f371951beaac4267223473efb0c4d580e))

### Code Refactoring

- remove all deprecated legacy APIs ([#37](https://github.com/andymai/brepjs/issues/37)) ([cf2739f](https://github.com/andymai/brepjs/commit/cf2739fd2088b5d94925dc41023d0715f195d156))
- remove deprecated geometry classes from internal usage ([#40](https://github.com/andymai/brepjs/issues/40)) ([7269c95](https://github.com/andymai/brepjs/commit/7269c951fa69987a6658db15d0076145fb71bbc7))

## [3.0.2](https://github.com/andymai/brepjs/compare/brepjs-v3.0.1...brepjs-v3.0.2) (2026-02-04)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - brepjs-opencascade bumped from ^0.4.1 to ^0.5.1
  - peerDependencies
    - brepjs-opencascade bumped from ^0.4.1 to ^0.5.1

## [3.0.1](https://github.com/andymai/brepjs/compare/brepjs-v3.0.0...brepjs-v3.0.1) (2026-02-04)

### Bug Fixes

- **brepjs-opencascade:** add repository field for npm provenance ([5f9edf7](https://github.com/andymai/brepjs/commit/5f9edf76f593dabb4702d5264550291d4231df7d))

## [3.0.0](https://github.com/andymai/brepjs/compare/brepjs-v2.0.4...brepjs-v3.0.0) (2026-02-04)

### ⚠ BREAKING CHANGES

- remove deprecated geometry classes from internal usage ([#40](https://github.com/andymai/brepjs/issues/40))
- remove all deprecated legacy APIs ([#37](https://github.com/andymai/brepjs/issues/37))
- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21))

### Features

- add functional API modules for topology, operations, query, measurement, and io ([721e04b](https://github.com/andymai/brepjs/commit/721e04b786893c9e35279d85195d9354b0453ade))
- add functional core type system and upgrade to TS 5.9 ([7d054fc](https://github.com/andymai/brepjs/commit/7d054fccba042b98ac5dd0b168685d8427b7ebe0))
- add Phase 2 functional 2D layer modules ([d738d83](https://github.com/andymai/brepjs/commit/d738d83262291c9d9770e74810dfcb71c88a4cdd))
- add Phase 3 sketching layer functional core ([a0faa97](https://github.com/andymai/brepjs/commit/a0faa97b20b6984ca2c07eacf60d1620e142c110))
- add Phase 4 projection camera functional API and text tests ([c7c1e34](https://github.com/andymai/brepjs/commit/c7c1e34e3e172240cdcaa88f1e26508ea20e9dd7))
- add Result&lt;T, E&gt; type and BrepError domain errors ([5b400f1](https://github.com/andymai/brepjs/commit/5b400f11ae3acf7410057e826ab3ddd3676319ef))
- focused improvement sprint - DX, quality, performance, production readiness ([#36](https://github.com/andymai/brepjs/issues/36)) ([2cebdd5](https://github.com/andymai/brepjs/commit/2cebdd56086eba999a35a8e02bbeea4d328657ea))
- **opencascade:** add multi-threaded WASM build ([e042efd](https://github.com/andymai/brepjs/commit/e042efd61cd2d296576798f56fa24ff761ab4d51))

### Bug Fixes

- add explicit permissions to workflow files ([#8](https://github.com/andymai/brepjs/issues/8)) ([4e78f95](https://github.com/andymai/brepjs/commit/4e78f95d7346a23c8d1b4182ffe9b9376cb0a1d0))
- add input validation to makeBezierCurve and CompoundSketch ([24d3580](https://github.com/andymai/brepjs/commit/24d3580ad6d12d78900ccc0d11d57f7a9453191b))
- add safety checks and fix memory leaks ([#29](https://github.com/andymai/brepjs/issues/29)) ([5260393](https://github.com/andymai/brepjs/commit/5260393283944ed234046e7112ce3c12d6aacdb2))
- add wire edges to non-planar face builder in kernel adapter ([340bdb3](https://github.com/andymai/brepjs/commit/340bdb370f6271dca1a0ead29959b5b374bebb65))
- align hashPoint precision with PRECISION_INTERSECTION ([#34](https://github.com/andymai/brepjs/issues/34)) ([bc84b64](https://github.com/andymai/brepjs/commit/bc84b641f7563b5d7eaff3ee6e7eec43036b3315))
- **ci:** pin ytt to v0.50.0 for opencascade build ([#12](https://github.com/andymai/brepjs/issues/12)) ([6a34f3a](https://github.com/andymai/brepjs/commit/6a34f3a402031e5d53e373d0beac8e60a16b7cb7))
- **ci:** use checked-in build-config instead of running ytt ([#14](https://github.com/andymai/brepjs/issues/14)) ([6cc2e53](https://github.com/andymai/brepjs/commit/6cc2e5388a0952ec41a5571302b56141efa5b420))
- comprehensive memory leak fixes across codebase ([#31](https://github.com/andymai/brepjs/issues/31)) ([207aa8e](https://github.com/andymai/brepjs/commit/207aa8e49451b7b324e436eef0ccc2e8a8de256d))
- correct bulgeArc Y-coordinate and resolve pre-existing typecheck errors ([fe15053](https://github.com/andymai/brepjs/commit/fe15053132b22a1074a79b2602662da1b05a0a65))
- delete leaked OCCT objects in buildLawFromProfile and buildCompoundOc ([8e1941c](https://github.com/andymai/brepjs/commit/8e1941ccbf137accf4e05b7f5608138848ef0d1a))
- delete leaked OCCT objects in ProjectionCamera.lookAt and 2D offset ([8d37047](https://github.com/andymai/brepjs/commit/8d37047e6e8fe5c81bc6655bfb8ba5be70e83660))
- delete transformer in Transformation.transform() to prevent memory leak ([2bff11f](https://github.com/andymai/brepjs/commit/2bff11f5f849980805bd4392f2083e488accd549))
- drawProjection crash, add coverage thresholds and pre-commit check ([a49e3e5](https://github.com/andymai/brepjs/commit/a49e3e563f5fcdfa9d5210b9713345b458feb0a7))
- ensure importSTEP/importSTL clean up on all paths ([5024479](https://github.com/andymai/brepjs/commit/5024479a2c4794ab957b0e1e173625b8a5146b98))
- guard against division by zero in miter offset and avoid array mutation in reverseSegment ([37cb6c1](https://github.com/andymai/brepjs/commit/37cb6c1b4c40ad6a95357bc5187b3035d6d09425))
- guard normalize2d against zero-length vector division ([ad42780](https://github.com/andymai/brepjs/commit/ad4278083601124ced05ded000b24636fec37681))
- improve error handling across multiple modules ([61e4f96](https://github.com/andymai/brepjs/commit/61e4f962611cff2c0557cb13038cec7d440024c9))
- make MeshData compatible with embind copy semantics ([#15](https://github.com/andymai/brepjs/issues/15)) ([5d7cb66](https://github.com/andymai/brepjs/commit/5d7cb665afc561f21add1ffb24fa62276d51bb2e))
- make WrappingObj.delete() idempotent ([1823bbd](https://github.com/andymai/brepjs/commit/1823bbd236b7eb81daa6509515f548a2a4623377))
- memory leaks and code quality improvements ([#30](https://github.com/andymai/brepjs/issues/30)) ([ee9fb2f](https://github.com/andymai/brepjs/commit/ee9fb2faffd5e0295e9b92da48a0d605ccebff5a))
- memory leaks on error paths and axis helpers ([#27](https://github.com/andymai/brepjs/issues/27)) ([8c2d469](https://github.com/andymai/brepjs/commit/8c2d469ebd51309faa04e686060d54bea007bc8a))
- memory leaks, file I/O race conditions, and dead code ([#24](https://github.com/andymai/brepjs/issues/24)) ([735e52f](https://github.com/andymai/brepjs/commit/735e52ffa8748627b751847c232408114aa6c3b5))
- memory management and correctness improvements ([#26](https://github.com/andymai/brepjs/issues/26)) ([acf8687](https://github.com/andymai/brepjs/commit/acf8687c6b35212a05887c9733aa5ab50d0ac138))
- **opencascade:** disable exception catching in threaded build ([c316b93](https://github.com/andymai/brepjs/commit/c316b93ae6d200cad5716299390c25069a6a63da))
- optimize mesh rendering and fix distance query memory leaks ([9b3fb30](https://github.com/andymai/brepjs/commit/9b3fb30e9e4c6a2a7998f8300ced1aaa81d24bec))
- pass required Message_ProgressRange to BRepExtrema Perform() ([28ae316](https://github.com/andymai/brepjs/commit/28ae31688250c546cfc3408d4c90a1abdef4bf85))
- plug intermediate Vector leaks in Plane methods ([888ec1e](https://github.com/andymai/brepjs/commit/888ec1e0ae88e20ff32fe3ff5e2875dd744625d7))
- plug memory leaks in edgesToDrawing, drawFaceOutline, and baseFace setter ([facf83f](https://github.com/andymai/brepjs/commit/facf83f2316bb18749f83c3570036c66cb2f20fd))
- plug memory leaks in occtAdapter for makeEdge, loft, sweep, mesh, importSTEP ([a087cb5](https://github.com/andymai/brepjs/commit/a087cb53ab97d157cdec9a03c48ef1397a913e17))
- plug Vector leaks in CompoundSketch.extrude and makePlaneFromFace ([df7d5f7](https://github.com/andymai/brepjs/commit/df7d5f7ae71419e3eba1af4be9d0fddd2c728036))
- plug Vector leaks in ProjectionCamera and makeTangentArc ([586fc42](https://github.com/andymai/brepjs/commit/586fc428bfcd9d4f18ff514853c8b9bd4693cbbb))
- plug Vector leaks in supportExtrude, complexExtrude, twistExtrude ([038606e](https://github.com/andymai/brepjs/commit/038606e7e30cdf567ded5aa9aea3827ab3395c46))
- plug Vector leaks in Transformation.translate and BoundingBox.repr ([d5721a0](https://github.com/andymai/brepjs/commit/d5721a082101a98815f65fb214bed63f1aa8c408))
- prevent memory leaks in Plane transforms and delete ([719fcce](https://github.com/andymai/brepjs/commit/719fccec5050b5df24e349928e0e145501418403))
- prevent memory leaks in Sketcher pointer and lifecycle ([a16155b](https://github.com/andymai/brepjs/commit/a16155b3ac6c4e82c264fc0e77d2f9227810dd57))
- remove console.error calls from library code ([74c58b3](https://github.com/andymai/brepjs/commit/74c58b3b17801851412b61058093338b79b81724))
- remove console.warn from fillet/chamfer corner operations ([17d0d17](https://github.com/andymai/brepjs/commit/17d0d17ad064cd42fdd3da68cff9b0040003851c))
- replace lazy text dependency injection with direct imports ([759e8e1](https://github.com/andymai/brepjs/commit/759e8e11e6e72e9616a96d334496f9e30f615926))
- resolve layer boundary violation — move bug/BrepBugError to utils ([ded6e68](https://github.com/andymai/brepjs/commit/ded6e6828e79efb5148135a8e10e74325a9679d5))
- stop compoundShapes from deleting caller-owned shapes ([c5a90e0](https://github.com/andymai/brepjs/commit/c5a90e070dbe79079ed195861f4558aa8ef9e46f))
- type blueprint sketchOnPlane/sketchOnFace, remove stale TODOs, add isCompSolid ([e0ba86a](https://github.com/andymai/brepjs/commit/e0ba86ae87c4daef5759e0e6b9f4306023aef1c3))
- type textBlueprints return as Blueprints and remove console.warn ([8fe3542](https://github.com/andymai/brepjs/commit/8fe3542b298621ef601ba725768873951ea2fdc1))
- use epsilon comparison for floating-point validation ([81de132](https://github.com/andymai/brepjs/commit/81de132b0f65a4e200f6c4ab8cd027be8d9e7671))
- use IsSame to prevent hash collisions in shape iteration ([09d1a04](https://github.com/andymai/brepjs/commit/09d1a041da1f53ca5e3759036f373e1dbeae4755))
- use recursive pairwise fuse in fuseAll instead of compounds ([#18](https://github.com/andymai/brepjs/issues/18)) ([8d161b8](https://github.com/andymai/brepjs/commit/8d161b88005db56ad88adcd441400db750dd900b))
- wrap smoothSplineTo in try-finally for exception-safe GC ([c3036a3](https://github.com/andymai/brepjs/commit/c3036a3d62bdd6d3b81a52a212afae90a7ea4a43))

### Performance Improvements

- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21)) ([f7ce008](https://github.com/andymai/brepjs/commit/f7ce00802d23174b3d29f189554f5cc9ba8f41c6))
- bulk C++ mesh extraction with unified APIs ([#9](https://github.com/andymai/brepjs/issues/9)) ([65709bf](https://github.com/andymai/brepjs/commit/65709bf7f19eaf454da1491279e77b820409b86a))
- cache hot-path maps and fix builder leak in kernel adapter ([e77a65e](https://github.com/andymai/brepjs/commit/e77a65e310a26bb7517362a9e91a5f81f6c97df9))
- edge mesh caching and bulk C++ extractors ([#23](https://github.com/andymai/brepjs/issues/23)) ([347f5a3](https://github.com/andymai/brepjs/commit/347f5a35fec301a608cbdf0cad5d2c83a50d2d65))
- optimize O(n²) to O(1) lookup in boolean operations ([#32](https://github.com/andymai/brepjs/issues/32)) ([8c64db6](https://github.com/andymai/brepjs/commit/8c64db6f371951beaac4267223473efb0c4d580e))

### Code Refactoring

- remove all deprecated legacy APIs ([#37](https://github.com/andymai/brepjs/issues/37)) ([cf2739f](https://github.com/andymai/brepjs/commit/cf2739fd2088b5d94925dc41023d0715f195d156))
- remove deprecated geometry classes from internal usage ([#40](https://github.com/andymai/brepjs/issues/40)) ([7269c95](https://github.com/andymai/brepjs/commit/7269c951fa69987a6658db15d0076145fb71bbc7))

## [2.1.0](https://github.com/andymai/brepjs/compare/v2.0.2...v2.1.0) (2026-02-03)

### Features

- **opencascade:** add multi-threaded WASM build ([e042efd](https://github.com/andymai/brepjs/commit/e042efd61cd2d296576798f56fa24ff761ab4d51))

## [2.0.2](https://github.com/andymai/brepjs/compare/v2.0.1...v2.0.2) (2026-02-03)

### Bug Fixes

- align hashPoint precision with PRECISION_INTERSECTION ([#34](https://github.com/andymai/brepjs/issues/34)) ([bc84b64](https://github.com/andymai/brepjs/commit/bc84b641f7563b5d7eaff3ee6e7eec43036b3315))

## [2.0.1](https://github.com/andymai/brepjs/compare/v2.0.0...v2.0.1) (2026-02-03)

### Bug Fixes

- add safety checks and fix memory leaks ([#29](https://github.com/andymai/brepjs/issues/29)) ([5260393](https://github.com/andymai/brepjs/commit/5260393283944ed234046e7112ce3c12d6aacdb2))
- comprehensive memory leak fixes across codebase ([#31](https://github.com/andymai/brepjs/issues/31)) ([207aa8e](https://github.com/andymai/brepjs/commit/207aa8e49451b7b324e436eef0ccc2e8a8de256d))
- memory leaks and code quality improvements ([#30](https://github.com/andymai/brepjs/issues/30)) ([ee9fb2f](https://github.com/andymai/brepjs/commit/ee9fb2faffd5e0295e9b92da48a0d605ccebff5a))
- memory leaks on error paths and axis helpers ([#27](https://github.com/andymai/brepjs/issues/27)) ([8c2d469](https://github.com/andymai/brepjs/commit/8c2d469ebd51309faa04e686060d54bea007bc8a))
- memory leaks, file I/O race conditions, and dead code ([#24](https://github.com/andymai/brepjs/issues/24)) ([735e52f](https://github.com/andymai/brepjs/commit/735e52ffa8748627b751847c232408114aa6c3b5))
- memory management and correctness improvements ([#26](https://github.com/andymai/brepjs/issues/26)) ([acf8687](https://github.com/andymai/brepjs/commit/acf8687c6b35212a05887c9733aa5ab50d0ac138))
- use epsilon comparison for floating-point validation ([81de132](https://github.com/andymai/brepjs/commit/81de132b0f65a4e200f6c4ab8cd027be8d9e7671))

### Performance Improvements

- optimize O(n²) to O(1) lookup in boolean operations ([#32](https://github.com/andymai/brepjs/issues/32)) ([8c64db6](https://github.com/andymai/brepjs/commit/8c64db6f371951beaac4267223473efb0c4d580e))

## [2.0.0](https://github.com/andymai/brepjs/compare/v1.0.4...v2.0.0) (2026-02-03)

### ⚠ BREAKING CHANGES

- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21))

### Performance Improvements

- boolean operation and meshing performance optimizations ([#21](https://github.com/andymai/brepjs/issues/21)) ([f7ce008](https://github.com/andymai/brepjs/commit/f7ce00802d23174b3d29f189554f5cc9ba8f41c6))
- edge mesh caching and bulk C++ extractors ([#23](https://github.com/andymai/brepjs/issues/23)) ([347f5a3](https://github.com/andymai/brepjs/commit/347f5a35fec301a608cbdf0cad5d2c83a50d2d65))

## [1.0.4](https://github.com/andymai/brepjs/compare/v1.0.3...v1.0.4) (2026-02-02)

### Bug Fixes

- use recursive pairwise fuse in fuseAll instead of compounds ([#18](https://github.com/andymai/brepjs/issues/18)) ([8d161b8](https://github.com/andymai/brepjs/commit/8d161b88005db56ad88adcd441400db750dd900b))

## [1.0.3](https://github.com/andymai/brepjs/compare/v1.0.2...v1.0.3) (2026-02-02)

### Bug Fixes

- **ci:** pin ytt to v0.50.0 for opencascade build ([#12](https://github.com/andymai/brepjs/issues/12)) ([6a34f3a](https://github.com/andymai/brepjs/commit/6a34f3a402031e5d53e373d0beac8e60a16b7cb7))
- **ci:** use checked-in build-config instead of running ytt ([#14](https://github.com/andymai/brepjs/issues/14)) ([6cc2e53](https://github.com/andymai/brepjs/commit/6cc2e5388a0952ec41a5571302b56141efa5b420))
- make MeshData compatible with embind copy semantics ([#15](https://github.com/andymai/brepjs/issues/15)) ([5d7cb66](https://github.com/andymai/brepjs/commit/5d7cb665afc561f21add1ffb24fa62276d51bb2e))

## [1.0.2](https://github.com/andymai/brepjs/compare/v1.0.1...v1.0.2) (2026-02-02)

### Performance Improvements

- bulk C++ mesh extraction with unified APIs ([#9](https://github.com/andymai/brepjs/issues/9)) ([65709bf](https://github.com/andymai/brepjs/commit/65709bf7f19eaf454da1491279e77b820409b86a))

## [1.0.1](https://github.com/andymai/brepjs/compare/v1.0.0...v1.0.1) (2026-02-02)

### Bug Fixes

- add explicit permissions to workflow files ([#8](https://github.com/andymai/brepjs/issues/8)) ([4e78f95](https://github.com/andymai/brepjs/commit/4e78f95d7346a23c8d1b4182ffe9b9376cb0a1d0))

### Performance Improvements

- cache hot-path maps and fix builder leak in kernel adapter ([e77a65e](https://github.com/andymai/brepjs/commit/e77a65e310a26bb7517362a9e91a5f81f6c97df9))

## 1.0.0 (2026-02-02)

### Features

- add functional API modules for topology, operations, query, measurement, and io ([721e04b](https://github.com/andymai/brepjs/commit/721e04b786893c9e35279d85195d9354b0453ade))
- add functional core type system and upgrade to TS 5.9 ([7d054fc](https://github.com/andymai/brepjs/commit/7d054fccba042b98ac5dd0b168685d8427b7ebe0))
- add Phase 2 functional 2D layer modules ([d738d83](https://github.com/andymai/brepjs/commit/d738d83262291c9d9770e74810dfcb71c88a4cdd))
- add Phase 3 sketching layer functional core ([a0faa97](https://github.com/andymai/brepjs/commit/a0faa97b20b6984ca2c07eacf60d1620e142c110))
- add Phase 4 projection camera functional API and text tests ([c7c1e34](https://github.com/andymai/brepjs/commit/c7c1e34e3e172240cdcaa88f1e26508ea20e9dd7))
- add Result&lt;T, E&gt; type and BrepError domain errors ([5b400f1](https://github.com/andymai/brepjs/commit/5b400f11ae3acf7410057e826ab3ddd3676319ef))

### Bug Fixes

- add input validation to makeBezierCurve and CompoundSketch ([24d3580](https://github.com/andymai/brepjs/commit/24d3580ad6d12d78900ccc0d11d57f7a9453191b))
- add wire edges to non-planar face builder in kernel adapter ([340bdb3](https://github.com/andymai/brepjs/commit/340bdb370f6271dca1a0ead29959b5b374bebb65))
- correct bulgeArc Y-coordinate and resolve pre-existing typecheck errors ([fe15053](https://github.com/andymai/brepjs/commit/fe15053132b22a1074a79b2602662da1b05a0a65))
- delete leaked OCCT objects in buildLawFromProfile and buildCompoundOc ([8e1941c](https://github.com/andymai/brepjs/commit/8e1941ccbf137accf4e05b7f5608138848ef0d1a))
- delete leaked OCCT objects in ProjectionCamera.lookAt and 2D offset ([8d37047](https://github.com/andymai/brepjs/commit/8d37047e6e8fe5c81bc6655bfb8ba5be70e83660))
- delete transformer in Transformation.transform() to prevent memory leak ([2bff11f](https://github.com/andymai/brepjs/commit/2bff11f5f849980805bd4392f2083e488accd549))
- drawProjection crash, add coverage thresholds and pre-commit check ([a49e3e5](https://github.com/andymai/brepjs/commit/a49e3e563f5fcdfa9d5210b9713345b458feb0a7))
- ensure importSTEP/importSTL clean up on all paths ([5024479](https://github.com/andymai/brepjs/commit/5024479a2c4794ab957b0e1e173625b8a5146b98))
- guard against division by zero in miter offset and avoid array mutation in reverseSegment ([37cb6c1](https://github.com/andymai/brepjs/commit/37cb6c1b4c40ad6a95357bc5187b3035d6d09425))
- guard normalize2d against zero-length vector division ([ad42780](https://github.com/andymai/brepjs/commit/ad4278083601124ced05ded000b24636fec37681))
- improve error handling across multiple modules ([61e4f96](https://github.com/andymai/brepjs/commit/61e4f962611cff2c0557cb13038cec7d440024c9))
- make WrappingObj.delete() idempotent ([1823bbd](https://github.com/andymai/brepjs/commit/1823bbd236b7eb81daa6509515f548a2a4623377))
- optimize mesh rendering and fix distance query memory leaks ([9b3fb30](https://github.com/andymai/brepjs/commit/9b3fb30e9e4c6a2a7998f8300ced1aaa81d24bec))
- pass required Message_ProgressRange to BRepExtrema Perform() ([28ae316](https://github.com/andymai/brepjs/commit/28ae31688250c546cfc3408d4c90a1abdef4bf85))
- plug intermediate Vector leaks in Plane methods ([888ec1e](https://github.com/andymai/brepjs/commit/888ec1e0ae88e20ff32fe3ff5e2875dd744625d7))
- plug memory leaks in edgesToDrawing, drawFaceOutline, and baseFace setter ([facf83f](https://github.com/andymai/brepjs/commit/facf83f2316bb18749f83c3570036c66cb2f20fd))
- plug memory leaks in occtAdapter for makeEdge, loft, sweep, mesh, importSTEP ([a087cb5](https://github.com/andymai/brepjs/commit/a087cb53ab97d157cdec9a03c48ef1397a913e17))
- plug Vector leaks in CompoundSketch.extrude and makePlaneFromFace ([df7d5f7](https://github.com/andymai/brepjs/commit/df7d5f7ae71419e3eba1af4be9d0fddd2c728036))
- plug Vector leaks in ProjectionCamera and makeTangentArc ([586fc42](https://github.com/andymai/brepjs/commit/586fc428bfcd9d4f18ff514853c8b9bd4693cbbb))
- plug Vector leaks in supportExtrude, complexExtrude, twistExtrude ([038606e](https://github.com/andymai/brepjs/commit/038606e7e30cdf567ded5aa9aea3827ab3395c46))
- plug Vector leaks in Transformation.translate and BoundingBox.repr ([d5721a0](https://github.com/andymai/brepjs/commit/d5721a082101a98815f65fb214bed63f1aa8c408))
- prevent memory leaks in Plane transforms and delete ([719fcce](https://github.com/andymai/brepjs/commit/719fccec5050b5df24e349928e0e145501418403))
- prevent memory leaks in Sketcher pointer and lifecycle ([a16155b](https://github.com/andymai/brepjs/commit/a16155b3ac6c4e82c264fc0e77d2f9227810dd57))
- remove console.error calls from library code ([74c58b3](https://github.com/andymai/brepjs/commit/74c58b3b17801851412b61058093338b79b81724))
- remove console.warn from fillet/chamfer corner operations ([17d0d17](https://github.com/andymai/brepjs/commit/17d0d17ad064cd42fdd3da68cff9b0040003851c))
- replace lazy text dependency injection with direct imports ([759e8e1](https://github.com/andymai/brepjs/commit/759e8e11e6e72e9616a96d334496f9e30f615926))
- resolve layer boundary violation — move bug/BrepBugError to utils ([ded6e68](https://github.com/andymai/brepjs/commit/ded6e6828e79efb5148135a8e10e74325a9679d5))
- stop compoundShapes from deleting caller-owned shapes ([c5a90e0](https://github.com/andymai/brepjs/commit/c5a90e070dbe79079ed195861f4558aa8ef9e46f))
- type blueprint sketchOnPlane/sketchOnFace, remove stale TODOs, add isCompSolid ([e0ba86a](https://github.com/andymai/brepjs/commit/e0ba86ae87c4daef5759e0e6b9f4306023aef1c3))
- type textBlueprints return as Blueprints and remove console.warn ([8fe3542](https://github.com/andymai/brepjs/commit/8fe3542b298621ef601ba725768873951ea2fdc1))
- use IsSame to prevent hash collisions in shape iteration ([09d1a04](https://github.com/andymai/brepjs/commit/09d1a041da1f53ca5e3759036f373e1dbeae4755))
- wrap smoothSplineTo in try-finally for exception-safe GC ([c3036a3](https://github.com/andymai/brepjs/commit/c3036a3d62bdd6d3b81a52a212afae90a7ea4a43))
