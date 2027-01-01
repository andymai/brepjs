# Changelog

## [0.35.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.34.2...brepjs-bim-v0.35.0) (2026-12-31)


### ⚠ BREAKING CHANGES

* **families,bim:** `tag`, `description`, `objectType`, `appearance`, `definition` and `definitionKey` are reserved props of each family. A family that uses one of these names for a different value throws, and a text `tag` goes to the IFC Tag. A JSX `name` overrides `OccurrenceIntent.metadata.name`. Each wrapper above the mapped family gives its `name`, `psets`, `material` and `classification` to the element. familiesToBim rejects a `classification` that is not `{ system, code }` or that is on a grouping family with no IFC object.

### Features

* **families,bim:** add declarative type identity, occurrence metadata, and appearance ([#2851](https://github.com/andymai/brepjs/issues/2851)) ([b855ee8](https://github.com/andymai/brepjs/commit/b855ee895275c945209bb8f6c2bf36adc0616bb5)), refs [#2850](https://github.com/andymai/brepjs/issues/2850)

## [0.34.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.34.1...brepjs-bim-v0.34.2) (2026-12-31)


### Bug Fixes

* **bim:** export a door that is drawn open at the position of its opening ([#3110](https://github.com/andymai/brepjs/issues/3110)) ([8a1e994](https://github.com/andymai/brepjs/commit/8a1e99440d1b295b39017821fd55a2b68fc1f025))

## [0.34.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.34.0...brepjs-bim-v0.34.1) (2026-12-28)


### Bug Fixes

* **operations:** build the correct roof for a footprint with more than three corners ([#2997](https://github.com/andymai/brepjs/issues/2997)) ([5a6f7f1](https://github.com/andymai/brepjs/commit/5a6f7f11428a0c75e83b7b6a0ee160932b620bce))

## [0.34.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.33.2...brepjs-bim-v0.34.0) (2026-12-28)


### ⚠ BREAKING CHANGES

* **bim,families:** familiesToBim returns an error for a cutter that an IFC wall opening cannot represent: a cutter that is empty, is not a rectangular box, does not go through the full wall, or is turned out of the wall. A fill without its own `opening` uses its solid as the cutter.

### Bug Fixes

* **bim,families:** align exported wall openings with fill opening cutters ([#2849](https://github.com/andymai/brepjs/issues/2849)) ([4bec00c](https://github.com/andymai/brepjs/commit/4bec00ccb518bd3b7e8cb812ebd4a5e409739db1)), refs [#2845](https://github.com/andymai/brepjs/issues/2845)

## [0.33.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.33.1...brepjs-bim-v0.33.2) (2026-12-27)


### Bug Fixes

* **topology:** return an error when the kernel throws in a boolean operation ([#2915](https://github.com/andymai/brepjs/issues/2915)) ([a01f809](https://github.com/andymai/brepjs/commit/a01f809b05e43c0afaadc46c611f67355a335aeb))

## [0.33.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.33.0...brepjs-bim-v0.33.1) (2026-12-27)


### Bug Fixes

* **bim:** reject a door in the voids of a Proxy instead of dropping it ([#2861](https://github.com/andymai/brepjs/issues/2861)) ([c45867f](https://github.com/andymai/brepjs/commit/c45867f71e875aefbeeead7c147e6c021c4da885))
* **bim:** write the wall axis in ifc exports again ([#2907](https://github.com/andymai/brepjs/issues/2907)) ([932dad5](https://github.com/andymai/brepjs/commit/932dad5f02ee92067c7ddb7095580b6ba1e6cb2e))

## [0.33.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.32.2...brepjs-bim-v0.33.0) (2026-12-22)


### Features

* **families:** allow fill-role families to declare an independent opening cutter ([#2833](https://github.com/andymai/brepjs/issues/2833)) ([5cca0d1](https://github.com/andymai/brepjs/commit/5cca0d1ddcdc5ca0daa46b4437d92c76b7c1a770))

## [0.32.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.32.1...brepjs-bim-v0.32.2) (2026-12-22)


### Bug Fixes

* **bim:** preserve authored name in familiesToBim across recipe, civil, and fill routes ([#2829](https://github.com/andymai/brepjs/issues/2829)) ([ad367fc](https://github.com/andymai/brepjs/commit/ad367fc0b35dd973ff4478cbc7c22c406db78c87))

## [0.32.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.32.0...brepjs-bim-v0.32.1) (2026-12-03)


### Bug Fixes

* **bim:** write a space in a storey as IfcRelAggregates on IFC export ([#2793](https://github.com/andymai/brepjs/issues/2793)) ([810e156](https://github.com/andymai/brepjs/commit/810e156fff097f67ce036021c41fa3dd3bb8d476))

## [0.32.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.31.4...brepjs-bim-v0.32.0) (2026-12-03)


### Features

* **bim:** isolate document and adapter entrypoints ([#2787](https://github.com/andymai/brepjs/issues/2787)) ([8d1979b](https://github.com/andymai/brepjs/commit/8d1979b7af031fe93df648c9bf9e58c67b979100))

## [0.31.4](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.31.3...brepjs-bim-v0.31.4) (2026-12-02)


### Bug Fixes

* **bim,families:** follow SPS007 spatial containment on IFC export ([#2786](https://github.com/andymai/brepjs/issues/2786)) ([3113efb](https://github.com/andymai/brepjs/commit/3113efb2c7efac3bac0a701845e5d0e29dd703de))

## [0.31.3](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.31.2...brepjs-bim-v0.31.3) (2026-12-02)


### Bug Fixes

* **bim:** reject a direct occurrence outside a storey ([#2773](https://github.com/andymai/brepjs/issues/2773)) ([fb20d22](https://github.com/andymai/brepjs/commit/fb20d2242e4680194f87fd82dc5f65decb80467c))

## [0.31.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.31.1...brepjs-bim-v0.31.2) (2026-12-01)


### Bug Fixes

* **bim:** require brepjs-families 0.16.0 and correct the export docs ([#2768](https://github.com/andymai/brepjs/issues/2768)) ([df61300](https://github.com/andymai/brepjs/commit/df61300993d3c4997e5efe0d39b919ff21c58da7))

## [0.31.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.31.0...brepjs-bim-v0.31.1) (2026-12-01)


### Bug Fixes

* **bim:** accept Status in any case and fix three IFC import gaps ([#2767](https://github.com/andymai/brepjs/issues/2767)) ([fd0869a](https://github.com/andymai/brepjs/commit/fd0869af2e4b6e1b484c438d08bbf305f5687b31))

## [0.31.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.30.0...brepjs-bim-v0.31.0) (2026-12-01)


### Features

* **bim:** project explicit Family occurrences into documents ([#2759](https://github.com/andymai/brepjs/issues/2759)) ([a59a0b4](https://github.com/andymai/brepjs/commit/a59a0b4cf99646c178763a7f7fd263465dd31952))

## [0.30.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.29.0...brepjs-bim-v0.30.0) (2026-11-30)


### Features

* **bim:** preserve IFC semantics and geometry through exchange ([#2754](https://github.com/andymai/brepjs/issues/2754)) ([c2f181b](https://github.com/andymai/brepjs/commit/c2f181bae1b7c77567539716ce45290ae724c7a1))

## [0.29.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.28.0...brepjs-bim-v0.29.0) (2026-11-28)


### Features

* **bim:** resolve placement in BimDocument (migration step 3) ([#2746](https://github.com/andymai/brepjs/issues/2746)) ([6d3e5ca](https://github.com/andymai/brepjs/commit/6d3e5ca16b45b2fb162ce65e6666b53cd98e9325))

## [0.28.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.27.3...brepjs-bim-v0.28.0) (2026-11-25)


### Features

* **bim:** unify Body ownership and verify IfcMember and IfcSign extensions ([#2735](https://github.com/andymai/brepjs/issues/2735)) ([3610209](https://github.com/andymai/brepjs/commit/361020945cba637fe9c971804c6f0fb0f9d82b34))

## [0.27.3](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.27.2...brepjs-bim-v0.27.3) (2026-11-25)


### Bug Fixes

* **bim:** keep profile geometry the same in authoring, IFC export, and import ([#2739](https://github.com/andymai/brepjs/issues/2739)) ([bda7eba](https://github.com/andymai/brepjs/commit/bda7ebaae20bd5066495b6ae939434ab44c588b6))

## [0.27.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.27.1...brepjs-bim-v0.27.2) (2026-11-25)


### Bug Fixes

* **bim:** preserve cross-section orientation for extended beam profiles ([#2736](https://github.com/andymai/brepjs/issues/2736)) ([42327e8](https://github.com/andymai/brepjs/commit/42327e8b4cb94358dbddf7eab4e06f8f420c4f2b))

## [0.27.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.27.0...brepjs-bim-v0.27.1) (2026-10-28)


### Bug Fixes

* **brepjs-bim:** write and read BCF 3.0 in the layout its schemas define ([#2461](https://github.com/andymai/brepjs/issues/2461)) ([d10cf23](https://github.com/andymai/brepjs/commit/d10cf23beb1bbd9ec05c547f69e3aaa79c859fd9))

## [0.27.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.26.0...brepjs-bim-v0.27.0) (2026-10-24)


### Features

* **deps:** bump zod from 4.6.5 to 4.6.7 ([#2418](https://github.com/andymai/brepjs/issues/2418)) ([c18893a](https://github.com/andymai/brepjs/commit/c18893a2b90035f7e5c9ba0c0ef83bd5dcf0ae1d))

## [0.26.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.25.1...brepjs-bim-v0.26.0) (2026-10-05)


### Features

* **bim:** complete multi-solid ProductBody ownership and public API ([#2357](https://github.com/andymai/brepjs/issues/2357)) ([955f041](https://github.com/andymai/brepjs/commit/955f041de9a59ff4bbdbbf48a0f9e1fcecfff0a4))

## [0.25.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.25.0...brepjs-bim-v0.25.1) (2026-10-05)


### Bug Fixes

* **bim:** compare product Bodies without glue ([#2369](https://github.com/andymai/brepjs/issues/2369)) ([e5a2488](https://github.com/andymai/brepjs/commit/e5a2488fad1edc00e9440f2c83e6bd32e179109a))

## [0.25.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.5...brepjs-bim-v0.25.0) (2026-09-27)


### Features

* **bim:** export retained Wall and Railing items with Reference openings ([#2350](https://github.com/andymai/brepjs/issues/2350)) ([cdbcd1d](https://github.com/andymai/brepjs/commit/cdbcd1ddb002ccf2ba119c5a2a67e7c09849b21c))

## [0.24.5](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.4...brepjs-bim-v0.24.5) (2026-09-26)


### Bug Fixes

* **bim:** retain every imported opening-cut survivor ([#2344](https://github.com/andymai/brepjs/issues/2344)) ([d324142](https://github.com/andymai/brepjs/commit/d324142b4c4bf431377852e52ff89751b30be73e))

## [0.24.4](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.3...brepjs-bim-v0.24.4) (2026-09-23)


### Bug Fixes

* **bim:** report retained Wall quantity failures from serialization ([#2342](https://github.com/andymai/brepjs/issues/2342)) ([9757b5a](https://github.com/andymai/brepjs/commit/9757b5a4ba09a543339eceb01dddbd0b4e20878b))

## [0.24.3](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.2...brepjs-bim-v0.24.3) (2026-09-22)


### Bug Fixes

* **bim:** measure borrowed Body items with owned temporary cleanup ([#2339](https://github.com/andymai/brepjs/issues/2339)) ([548d28b](https://github.com/andymai/brepjs/commit/548d28b8b96e5464eb2beabd3927a2f124f7a4d3))

## [0.24.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.1...brepjs-bim-v0.24.2) (2026-09-21)


### ⚠ BREAKING CHANGES

* **bim:** validate rigid frames before native placement ([#2328](https://github.com/andymai/brepjs/issues/2328)). `FrameInput` axes (`placedSolids` parent frames, element spec and Families `axisX`/`axisZ`) must be finite unit vectors that are orthogonal and right-handed; non-unit, skewed or reflected axes return `INVALID_RIGID_FRAME` instead of being normalized silently. `tRotate` axes and IFC direction ratios are still normalized, but zero or parallel directions and malformed supplied IFC placement references are rejected (`PLACEMENT_READ_FAILED` on import) instead of falling back to default axes.

### Bug Fixes

* **bim:** index GlobalIds for every IFC root ([#2329](https://github.com/andymai/brepjs/issues/2329)) ([90b4225](https://github.com/andymai/brepjs/commit/90b422586ee6d214540c9728a9b4c89b2f96b2c6))
* **bim:** validate rigid frames before native placement ([#2328](https://github.com/andymai/brepjs/issues/2328)) ([4835e24](https://github.com/andymai/brepjs/commit/4835e24cac152533ea4bb0128b8daf2d1e47b614))

## [0.24.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.24.0...brepjs-bim-v0.24.1) (2026-09-04)


### Bug Fixes

* **bim:** preserve authoritative civil Product Bodies ([#2295](https://github.com/andymai/brepjs/issues/2295)) ([679e02b](https://github.com/andymai/brepjs/commit/679e02bab24008101635334bfe51e3cb831ceb5c))

## [0.24.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.23.2...brepjs-bim-v0.24.0) (2026-09-03)


### ⚠ BREAKING CHANGES

* **bim:** preserve authoritative exact Product Bodies ([#2286](https://github.com/andymai/brepjs/issues/2286))

### Bug Fixes

* **bim:** preserve authoritative exact Product Bodies ([#2286](https://github.com/andymai/brepjs/issues/2286)) ([15871a0](https://github.com/andymai/brepjs/commit/15871a0bcb0f7665593196329b8114f3228abe15))

## [0.23.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.23.1...brepjs-bim-v0.23.2) (2026-09-02)


### Bug Fixes

* **bim:** import every Product Body representation item ([#2278](https://github.com/andymai/brepjs/issues/2278)) ([747c69b](https://github.com/andymai/brepjs/commit/747c69b8a115126c728a58e68aaa0abb9a9aedf7))

## [0.23.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.23.0...brepjs-bim-v0.23.1) (2026-09-02)


### Bug Fixes

* **bim:** keep element placement through the IFC round trip ([#2273](https://github.com/andymai/brepjs/issues/2273)) ([141d919](https://github.com/andymai/brepjs/commit/141d919d6542547db6168dc2f876622b9cb6161d))

## [0.23.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.22.0...brepjs-bim-v0.23.0) (2026-08-28)


### Features

* **bim:** fold tRotate into IFC placement for typed products and civil nodes ([#2260](https://github.com/andymai/brepjs/issues/2260)) ([a705ab3](https://github.com/andymai/brepjs/commit/a705ab3bbdb6d278f9e73bd23d488bcd08fffb9a))

## [0.22.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.21.0...brepjs-bim-v0.22.0) (2026-08-27)


### Features

* **bim:** add civil semantics and bridge projection ([#2253](https://github.com/andymai/brepjs/issues/2253)) ([3824bc6](https://github.com/andymai/brepjs/commit/3824bc6f2fa0e90616f60b92c777d3acd4652b07))

## [0.21.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.20.0...brepjs-bim-v0.21.0) (2026-08-26)


### Features

* **brepjs-bim:** route footing, pile, railing, ramp, covering, curtain wall, and space through familiesToBim ([#2232](https://github.com/andymai/brepjs/issues/2232)) ([1971005](https://github.com/andymai/brepjs/commit/1971005db46e51d37f7a688de4872b9334fb56d3))

## [0.20.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.19.0...brepjs-bim-v0.20.0) (2026-08-22)


### Features

* **families:** route BIM export on a declared archetype, not the family name ([#2222](https://github.com/andymai/brepjs/issues/2222)) ([53c90ae](https://github.com/andymai/brepjs/commit/53c90aef092ad24d11483fc2fbbff99b0e8eb285))

## [0.19.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.18.0...brepjs-bim-v0.19.0) (2026-08-22)


### Features

* **bim:** proxy escape hatch for unrouted families geometry ([#2212](https://github.com/andymai/brepjs/issues/2212)) ([2b45e72](https://github.com/andymai/brepjs/commit/2b45e72e9179c6ca1c82236dbff277d490baf995))

## [0.18.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.17.2...brepjs-bim-v0.18.0) (2026-08-21)


### Features

* **families:** structural composition — children, hierarchical transforms, rotation ([#2196](https://github.com/andymai/brepjs/issues/2196)) ([f0659e6](https://github.com/andymai/brepjs/commit/f0659e6aaa2d06778eb738f38d525a9fb6c454a3))

## [0.17.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.17.1...brepjs-bim-v0.17.2) (2026-08-21)


### Bug Fixes

* **families:** carry identity props past zod schemas into BIM export ([#2188](https://github.com/andymai/brepjs/issues/2188)) ([f80bda6](https://github.com/andymai/brepjs/commit/f80bda6c321b24f33309fac4d0ac99f252d50fc2))

## [0.17.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.17.0...brepjs-bim-v0.17.1) (2026-08-21)


### Bug Fixes

* **bim:** return proxy solids from placedSolids ([#2180](https://github.com/andymai/brepjs/issues/2180)) ([e289cc8](https://github.com/andymai/brepjs/commit/e289cc821d96cb0ff156d505ff7095916d5527b2))

## [0.17.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.16.1...brepjs-bim-v0.17.0) (2026-08-21)


### Features

* **playground:** add bim-professional examples, fix placedSolids gaps ([#2177](https://github.com/andymai/brepjs/issues/2177)) ([dbebf82](https://github.com/andymai/brepjs/commit/dbebf82889a428c6ca3883d08be0638e68192e53))

## [0.16.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.16.0...brepjs-bim-v0.16.1) (2026-08-18)


### Bug Fixes

* **bim:** clear the gherkin-layer findings and gate them locally ([#2157](https://github.com/andymai/brepjs/issues/2157)) ([35b51c2](https://github.com/andymai/brepjs/commit/35b51c2926d4ee121ea759d8316fd5122f531fb3))

## [0.16.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.15.2...brepjs-bim-v0.16.0) (2026-08-18)


### Features

* **bim:** ids checker passes the full official conformance suite ([#2152](https://github.com/andymai/brepjs/issues/2152)) ([468a6d3](https://github.com/andymai/brepjs/commit/468a6d39727cb259e894b75cfdb432fb3ed325f0))

## [0.15.2](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.15.1...brepjs-bim-v0.15.2) (2026-08-18)


### Bug Fixes

* **bim:** sweep the buildingsmart semantic findings, gate them locally ([#2151](https://github.com/andymai/brepjs/issues/2151)) ([0e54661](https://github.com/andymai/brepjs/commit/0e5466118207de654fb80c6342bb13610f69743b))

## [0.15.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.15.0...brepjs-bim-v0.15.1) (2026-08-18)


### Bug Fixes

* **bim:** normalize bare scientific reals to valid step tokens ([#2148](https://github.com/andymai/brepjs/issues/2148)) ([bcb5570](https://github.com/andymai/brepjs/commit/bcb557049ba9be82c92bce7c4b864150f01e9857))

## [0.15.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.14.0...brepjs-bim-v0.15.0) (2026-08-18)


### Features

* **bim:** spatial and group adds return Result like the rest of the api ([#2145](https://github.com/andymai/brepjs/issues/2145)) ([d895092](https://github.com/andymai/brepjs/commit/d895092d62756a2ef1784b24564a5a07fcfc6ae0))

## [0.14.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.13.0...brepjs-bim-v0.14.0) (2026-08-18)


### Features

* **bim:** accept stable identity keys on every element-minting method ([#2140](https://github.com/andymai/brepjs/issues/2140)) ([32a2c15](https://github.com/andymai/brepjs/commit/32a2c1520a1634bab6af3bb1c1fb0b1e33365dfe))

## [0.13.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.12.0...brepjs-bim-v0.13.0) (2026-08-18)


### Features

* **bim:** interop fixture, external-tool checklist, closed tessellation fix ([#2137](https://github.com/andymai/brepjs/issues/2137)) ([d0d0d78](https://github.com/andymai/brepjs/commit/d0d0d78e32848e0e3bbdd92fc36296db231ec514))

## [0.12.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.11.0...brepjs-bim-v0.12.0) (2026-08-18)


### Features

* **families:** roof mapping with shaped geometry, profile-bridge hardening ([#2129](https://github.com/andymai/brepjs/issues/2129)) ([4306fb1](https://github.com/andymai/brepjs/commit/4306fb1358d79ce6fb69463fa634ec5d5e470bc4))
* **families:** stair mapping with per-flight placement and honest assembly ids ([#2136](https://github.com/andymai/brepjs/issues/2136)) ([bdb2c79](https://github.com/andymai/brepjs/commit/bdb2c79744884e55b2a1554156b443fa8333b53c))

## [0.11.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.10.0...brepjs-bim-v0.11.0) (2026-08-18)


### Features

* **families:** beam mapping and the profile bridge for columns and beams ([#2125](https://github.com/andymai/brepjs/issues/2125)) ([705bbbb](https://github.com/andymai/brepjs/commit/705bbbb44baba0b468076e6c8e9897d411cbfb95))

## [0.10.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.9.0...brepjs-bim-v0.10.0) (2026-08-18)


### Features

* **families:** map circular columns onto IfcColumn through the adapter ([#2121](https://github.com/andymai/brepjs/issues/2121)) ([c8fc51e](https://github.com/andymai/brepjs/commit/c8fc51eaab8b07bdf4c048c63fd3a313d757b2e0))

## [0.9.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.8.1...brepjs-bim-v0.9.0) (2026-08-18)


### Features

* **families:** ship built dist with type declarations ([#2116](https://github.com/andymai/brepjs/issues/2116)) ([7f75bff](https://github.com/andymai/brepjs/commit/7f75bffe9778ab2eabb4f1d679b5d538d0fc00dd))

## [0.8.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.8.0...brepjs-bim-v0.8.1) (2026-08-18)


### Bug Fixes

* **release:** remove node-workspace re-pinning and widen the bim pin ([#2113](https://github.com/andymai/brepjs/issues/2113)) ([858cb16](https://github.com/andymai/brepjs/commit/858cb165c6dcfe73cd545f3b81d8e27b5b3ee2ae))

## [0.8.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.7.1...brepjs-bim-v0.8.0) (2026-08-18)


### Features

* **bim:** add the declarative families sample building with IfcOpenShell gate ([#2079](https://github.com/andymai/brepjs/issues/2079)) ([f54dd42](https://github.com/andymai/brepjs/commit/f54dd42ed4838d500738ae2a67cd7cb7a8e3a8f5))
* **bim:** add the families-to-bim adapter with key-path identity ([#2063](https://github.com/andymai/brepjs/issues/2063)) ([93eeacf](https://github.com/andymai/brepjs/commit/93eeacf01c97c583901c35efdef6eb6048dc2366))
* **bim:** map families openings onto doors, windows, and IfcRelVoids ([#2067](https://github.com/andymai/brepjs/issues/2067)) ([cfe2f76](https://github.com/andymai/brepjs/commit/cfe2f767517b18094bbe0e43671c83a0583b3561))
* **families:** validate props with zod and require keys for identity ([#2074](https://github.com/andymai/brepjs/issues/2074)) ([205f924](https://github.com/andymai/brepjs/commit/205f924d26aee340b9f9b790b80834f680476c9e))


### Bug Fixes

* **bim:** make BCF XML tokenizer linear (polynomial ReDoS) ([#1666](https://github.com/andymai/brepjs/issues/1666)) ([3c93f03](https://github.com/andymai/brepjs/commit/3c93f036827b5daf158e2a339362c38bf3ea2864))

## [0.7.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.6.0...brepjs-bim-v0.7.0) (2026-08-17)


### Features

* **bim:** add the declarative families sample building with IfcOpenShell gate ([#2079](https://github.com/andymai/brepjs/issues/2079)) ([f54dd42](https://github.com/andymai/brepjs/commit/f54dd42ed4838d500738ae2a67cd7cb7a8e3a8f5))

## [0.6.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.5.0...brepjs-bim-v0.6.0) (2026-08-17)


### Features

* **families:** validate props with zod and require keys for identity ([#2074](https://github.com/andymai/brepjs/issues/2074)) ([205f924](https://github.com/andymai/brepjs/commit/205f924d26aee340b9f9b790b80834f680476c9e))

## [0.5.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.4.0...brepjs-bim-v0.5.0) (2026-08-17)


### Features

* **bim:** map families openings onto doors, windows, and IfcRelVoids ([#2067](https://github.com/andymai/brepjs/issues/2067)) ([cfe2f76](https://github.com/andymai/brepjs/commit/cfe2f767517b18094bbe0e43671c83a0583b3561))


### Dependencies

* The following workspace dependencies were updated
  * peerDependencies
    * brepjs bumped from >=18.0.0 to >=18.135.0

## [0.4.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.3.1...brepjs-bim-v0.4.0) (2026-08-17)


### Features

* **bim:** add the families-to-bim adapter with key-path identity ([#2063](https://github.com/andymai/brepjs/issues/2063)) ([93eeacf](https://github.com/andymai/brepjs/commit/93eeacf01c97c583901c35efdef6eb6048dc2366))

## [0.3.1](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.3.0...brepjs-bim-v0.3.1) (2026-06-25)


### Bug Fixes

* **bim:** make BCF XML tokenizer linear (polynomial ReDoS) ([#1666](https://github.com/andymai/brepjs/issues/1666)) ([3c93f03](https://github.com/andymai/brepjs/commit/3c93f036827b5daf158e2a339362c38bf3ea2864))


### Dependencies

* The following workspace dependencies were updated
  * peerDependencies
    * brepjs bumped from >=18.0.0 to >=18.117.1

## [0.3.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.2.0...brepjs-bim-v0.3.0) (2026-06-18)


### Features

* **brepjs-bim:** real roof shapes, posted railings, placed-geometry accessor ([#1476](https://github.com/andymai/brepjs/issues/1476)) ([d99af0b](https://github.com/andymai/brepjs/commit/d99af0b3a02cc27e8ee1a90e187fb78190cccdfd))

## [0.2.0](https://github.com/andymai/brepjs/compare/brepjs-bim-v0.1.0...brepjs-bim-v0.2.0) (2026-06-17)


### Features

* **bim:** add brepjs-bim package — IFC4 wall round-trip M1 ([#1061](https://github.com/andymai/brepjs/issues/1061)) ([89112df](https://github.com/andymai/brepjs/commit/89112df15b39a42b8fc3311d3bf3e03a05c3110a))
* **bim:** add Openings, Doors, and Windows — M3 ([#1065](https://github.com/andymai/brepjs/issues/1065)) ([66d1cfe](https://github.com/andymai/brepjs/commit/66d1cfe7cd9c40a94170c3166b8a1c36e89bf9c7))
* **bim:** add Psets, Qtos, and material grouping — M2 ([#1063](https://github.com/andymai/brepjs/issues/1063)) ([277bde0](https://github.com/andymai/brepjs/commit/277bde0eae2440075616ccc6a4bd6bc51ddf51f5))
* **bim:** beams & columns with profile family — M7 ([#1075](https://github.com/andymai/brepjs/issues/1075)) ([dd27d7f](https://github.com/andymai/brepjs/commit/dd27d7fe5b73f6f1d0cdc913a186e02efdc49a7b))
* **bim:** BIM model tree panel + architectural-scale camera ([#1459](https://github.com/andymai/brepjs/issues/1459)) ([df4f51e](https://github.com/andymai/brepjs/commit/df4f51e109b421fd646164e762c82e09448a919f))
* **bim:** boolean-cut walls + net quantities — M4 ([#1069](https://github.com/andymai/brepjs/issues/1069)) ([097b62d](https://github.com/andymai/brepjs/commit/097b62d5738c4c6554d8237eb236d79e05f29684))
* **bim:** export and download BIM models as IFC from the playground ([#1465](https://github.com/andymai/brepjs/issues/1465)) ([ecc8bca](https://github.com/andymai/brepjs/commit/ecc8bcace766a801113a19955065a95a2e312f4a))
* **bim:** phase 1 foundations — deterministic guids, type layer, mvd, validation gates ([#1156](https://github.com/andymai/brepjs/issues/1156)) ([cf70425](https://github.com/andymai/brepjs/commit/cf70425ac496de7f7b7e822d36f0b653350ad27c))
* **bim:** phase 2 data conformance + geometry-representation breadth ([#1166](https://github.com/andymai/brepjs/issues/1166)) ([bafb95e](https://github.com/andymai/brepjs/commit/bafb95ea04687a4fb0d2ecb7b55f3f7a1d150a1d))
* **bim:** phase 3 element & profile breadth ([#1158](https://github.com/andymai/brepjs/issues/1158)) ([2dad1aa](https://github.com/andymai/brepjs/commit/2dad1aa07ac8f7ad2ccdb9cdc5527a0c0d7c31de))
* **bim:** phase 4 IFC import & symmetric round-trip ([#1159](https://github.com/andymai/brepjs/issues/1159)) ([f15ce9b](https://github.com/andymai/brepjs/commit/f15ce9b87260dde01a60809319df2bcccaa04b49))
* **bim:** phase 5 certification, IDS, BCF & FM deliverables ([#1160](https://github.com/andymai/brepjs/issues/1160)) ([addc71f](https://github.com/andymai/brepjs/commit/addc71fb34c2862ee38ea36414afd55636be7bbb))
* **bim:** slab openings — M6 ([#1073](https://github.com/andymai/brepjs/issues/1073)) ([8fec5dd](https://github.com/andymai/brepjs/commit/8fec5dd9a2f9cfe1e4e6ef5097e98e273f965508))
* **bim:** slabs & roofs (IfcSlab + Pset_SlabCommon + Qto) — M5 ([#1071](https://github.com/andymai/brepjs/issues/1071)) ([1a136a6](https://github.com/andymai/brepjs/commit/1a136a6045afa272abb2fa97b7cc3ae39a9364b5))
* **playground:** make truss, I-beam, and enclosure examples true to life ([#1464](https://github.com/andymai/brepjs/issues/1464)) ([b491021](https://github.com/andymai/brepjs/commit/b4910214e98ca86142eb4a4587142e12517d4f7b))


### Bug Fixes

* **bim:** spec-conformant IFC GlobalIds + FILE_NAME header (independently validated) ([#1463](https://github.com/andymai/brepjs/issues/1463)) ([cb4301a](https://github.com/andymai/brepjs/commit/cb4301acca129c109067a23c5d738b0d621e042d))
