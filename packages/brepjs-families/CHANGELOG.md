# Changelog

## [0.19.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.18.0...brepjs-families-v0.19.0) (2026-12-31)


### ⚠ BREAKING CHANGES

* **families,bim:** `tag`, `description`, `objectType`, `appearance`, `definition` and `definitionKey` are reserved props of each family. A family that uses one of these names for a different value throws, and a text `tag` goes to the IFC Tag. A JSX `name` overrides `OccurrenceIntent.metadata.name`. Each wrapper above the mapped family gives its `name`, `psets`, `material` and `classification` to the element. familiesToBim rejects a `classification` that is not `{ system, code }` or that is on a grouping family with no IFC object.

### Features

* **families,bim:** add declarative type identity, occurrence metadata, and appearance ([#2851](https://github.com/andymai/brepjs/issues/2851)) ([b855ee8](https://github.com/andymai/brepjs/commit/b855ee895275c945209bb8f6c2bf36adc0616bb5)), refs [#2850](https://github.com/andymai/brepjs/issues/2850)

## [0.18.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.17.1...brepjs-families-v0.18.0) (2026-12-28)


### ⚠ BREAKING CHANGES

* **bim,families:** familiesToBim returns an error for a cutter that an IFC wall opening cannot represent: a cutter that is empty, is not a rectangular box, does not go through the full wall, or is turned out of the wall. A fill without its own `opening` uses its solid as the cutter.

### Bug Fixes

* **bim,families:** align exported wall openings with fill opening cutters ([#2849](https://github.com/andymai/brepjs/issues/2849)) ([4bec00c](https://github.com/andymai/brepjs/commit/4bec00ccb518bd3b7e8cb812ebd4a5e409739db1)), refs [#2845](https://github.com/andymai/brepjs/issues/2845)

## [0.17.1](https://github.com/andymai/brepjs/compare/brepjs-families-v0.17.0...brepjs-families-v0.17.1) (2026-12-27)


### Bug Fixes

* **bim:** reject a door in the voids of a Proxy instead of dropping it ([#2861](https://github.com/andymai/brepjs/issues/2861)) ([c45867f](https://github.com/andymai/brepjs/commit/c45867f71e875aefbeeead7c147e6c021c4da885))

## [0.17.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.16.1...brepjs-families-v0.17.0) (2026-12-22)


### Features

* **families:** allow fill-role families to declare an independent opening cutter ([#2833](https://github.com/andymai/brepjs/issues/2833)) ([5cca0d1](https://github.com/andymai/brepjs/commit/5cca0d1ddcdc5ca0daa46b4437d92c76b7c1a770))

## [0.16.1](https://github.com/andymai/brepjs/compare/brepjs-families-v0.16.0...brepjs-families-v0.16.1) (2026-12-02)


### Bug Fixes

* **bim,families:** follow SPS007 spatial containment on IFC export ([#2786](https://github.com/andymai/brepjs/issues/2786)) ([3113efb](https://github.com/andymai/brepjs/commit/3113efb2c7efac3bac0a701845e5d0e29dd703de))

## [0.16.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.15.0...brepjs-families-v0.16.0) (2026-12-01)


### Features

* **bim:** project explicit Family occurrences into documents ([#2759](https://github.com/andymai/brepjs/issues/2759)) ([a59a0b4](https://github.com/andymai/brepjs/commit/a59a0b4cf99646c178763a7f7fd263465dd31952))

## [0.15.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.14.0...brepjs-families-v0.15.0) (2026-11-28)


### Features

* **bim:** resolve placement in BimDocument (migration step 3) ([#2746](https://github.com/andymai/brepjs/issues/2746)) ([6d3e5ca](https://github.com/andymai/brepjs/commit/6d3e5ca16b45b2fb162ce65e6666b53cd98e9325))

## [0.14.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.13.0...brepjs-families-v0.14.0) (2026-10-27)


### Features

* **brepjs-cad:** tell agents which line authors each element ([#2456](https://github.com/andymai/brepjs/issues/2456)) ([5a655b6](https://github.com/andymai/brepjs/commit/5a655b68912c887a694e4bea20d6a6dff246fb7e))

## [0.13.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.12.0...brepjs-families-v0.13.0) (2026-10-23)


### Features

* **deps:** bump zod from 4.6.5 to 4.6.7 ([#2418](https://github.com/andymai/brepjs/issues/2418)) ([c18893a](https://github.com/andymai/brepjs/commit/c18893a2b90035f7e5c9ba0c0ef83bd5dcf0ae1d))

## [0.12.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.11.0...brepjs-families-v0.12.0) (2026-08-28)


### Features

* **bim:** fold tRotate into IFC placement for typed products and civil nodes ([#2260](https://github.com/andymai/brepjs/issues/2260)) ([a705ab3](https://github.com/andymai/brepjs/commit/a705ab3bbdb6d278f9e73bd23d488bcd08fffb9a))

## [0.11.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.10.0...brepjs-families-v0.11.0) (2026-08-27)


### Features

* **bim:** add civil semantics and bridge projection ([#2253](https://github.com/andymai/brepjs/issues/2253)) ([3824bc6](https://github.com/andymai/brepjs/commit/3824bc6f2fa0e90616f60b92c777d3acd4652b07))

## [0.10.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.9.0...brepjs-families-v0.10.0) (2026-08-22)


### Features

* **families:** route BIM export on a declared archetype, not the family name ([#2222](https://github.com/andymai/brepjs/issues/2222)) ([53c90ae](https://github.com/andymai/brepjs/commit/53c90aef092ad24d11483fc2fbbff99b0e8eb285))

## [0.9.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.8.1...brepjs-families-v0.9.0) (2026-08-22)


### Features

* **families:** typed JSX intrinsics and a compiled-path gate ([#2207](https://github.com/andymai/brepjs/issues/2207)) ([27fd27d](https://github.com/andymai/brepjs/commit/27fd27d0860982edf701d1f0fbbe72b6f89f634b))

## [0.8.1](https://github.com/andymai/brepjs/compare/brepjs-families-v0.8.0...brepjs-families-v0.8.1) (2026-08-21)


### Bug Fixes

* **families:** give the dome roof a true hemispherical cap ([#2202](https://github.com/andymai/brepjs/issues/2202)) ([0841379](https://github.com/andymai/brepjs/commit/0841379ef59a139f499ae1721c5e46b8f4d76a6b))

## [0.8.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.7.2...brepjs-families-v0.8.0) (2026-08-21)


### Features

* **families:** structural composition — children, hierarchical transforms, rotation ([#2196](https://github.com/andymai/brepjs/issues/2196)) ([f0659e6](https://github.com/andymai/brepjs/commit/f0659e6aaa2d06778eb738f38d525a9fb6c454a3))

## [0.7.2](https://github.com/andymai/brepjs/compare/brepjs-families-v0.7.1...brepjs-families-v0.7.2) (2026-08-21)


### Bug Fixes

* **families:** carry identity props past zod schemas into BIM export ([#2188](https://github.com/andymai/brepjs/issues/2188)) ([f80bda6](https://github.com/andymai/brepjs/commit/f80bda6c321b24f33309fac4d0ac99f252d50fc2))

## [0.7.1](https://github.com/andymai/brepjs/compare/brepjs-families-v0.7.0...brepjs-families-v0.7.1) (2026-08-21)


### Bug Fixes

* **playground:** correct bim placement defects and cover the mapped catalog ([#2171](https://github.com/andymai/brepjs/issues/2171)) ([9da38fd](https://github.com/andymai/brepjs/commit/9da38fde50f5a884e4d633df5adbee44be197358))

## [0.7.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.6.0...brepjs-families-v0.7.0) (2026-08-18)


### Features

* **families:** stair mapping with per-flight placement and honest assembly ids ([#2136](https://github.com/andymai/brepjs/issues/2136)) ([bdb2c79](https://github.com/andymai/brepjs/commit/bdb2c79744884e55b2a1554156b443fa8333b53c))

## [0.6.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.5.0...brepjs-families-v0.6.0) (2026-08-18)


### Features

* **families:** roof mapping with shaped geometry, profile-bridge hardening ([#2129](https://github.com/andymai/brepjs/issues/2129)) ([4306fb1](https://github.com/andymai/brepjs/commit/4306fb1358d79ce6fb69463fa634ec5d5e470bc4))

## [0.5.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.4.0...brepjs-families-v0.5.0) (2026-08-18)


### Features

* **families:** beam mapping and the profile bridge for columns and beams ([#2125](https://github.com/andymai/brepjs/issues/2125)) ([705bbbb](https://github.com/andymai/brepjs/commit/705bbbb44baba0b468076e6c8e9897d411cbfb95))

## [0.4.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.3.0...brepjs-families-v0.4.0) (2026-08-18)


### Features

* **families:** map circular columns onto IfcColumn through the adapter ([#2121](https://github.com/andymai/brepjs/issues/2121)) ([c8fc51e](https://github.com/andymai/brepjs/commit/c8fc51eaab8b07bdf4c048c63fd3a313d757b2e0))

## [0.3.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.2.0...brepjs-families-v0.3.0) (2026-08-18)


### Features

* **families:** ship built dist with type declarations ([#2116](https://github.com/andymai/brepjs/issues/2116)) ([7f75bff](https://github.com/andymai/brepjs/commit/7f75bffe9778ab2eabb4f1d679b5d538d0fc00dd))

## [0.2.0](https://github.com/andymai/brepjs/compare/brepjs-families-v0.1.0...brepjs-families-v0.2.0) (2026-08-18)


### Features

* **bim:** add the families-to-bim adapter with key-path identity ([#2063](https://github.com/andymai/brepjs/issues/2063)) ([93eeacf](https://github.com/andymai/brepjs/commit/93eeacf01c97c583901c35efdef6eb6048dc2366))
* **families:** add cylinder and geometry intrinsics ([#2102](https://github.com/andymai/brepjs/issues/2102)) ([cce2446](https://github.com/andymai/brepjs/commit/cce24469420efdbcd1a0642471c9f8af01c493c9))
* **families:** add the starter registry with manifest and version markers ([#2080](https://github.com/andymai/brepjs/issues/2080)) ([59a0c8d](https://github.com/andymai/brepjs/commit/59a0c8d90c3f0be149305da54ad2cb718db2b899))
* **families:** make meshes the primary evaluateModel output ([#2068](https://github.com/andymai/brepjs/issues/2068)) ([24f826a](https://github.com/andymai/brepjs/commit/24f826afa30e5cc86fd5ab36ac1523cee3bfb0e3))
* **families:** scaffold the brepjs-families package ([#2051](https://github.com/andymai/brepjs/issues/2051)) ([11fb885](https://github.com/andymai/brepjs/commit/11fb885bdd6d17bd0b0b43b243f86ea4826db403))
* **families:** validate props with zod and require keys for identity ([#2074](https://github.com/andymai/brepjs/issues/2074)) ([205f924](https://github.com/andymai/brepjs/commit/205f924d26aee340b9f9b790b80834f680476c9e))
