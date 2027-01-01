# Changelog

## [0.199.10](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.9...brepjs-cad-v0.199.10) (2027-01-01)


### Bug Fixes

* **cad:** leave the CommonJS files that do nothing out of the package ([#3156](https://github.com/andymai/brepjs/issues/3156)) ([e027f5c](https://github.com/andymai/brepjs/commit/e027f5ceee5b388039853bae68650636db0307dd))

## [0.199.9](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.8...brepjs-cad-v0.199.9) (2026-12-28)


### Bug Fixes

* **deps:** update rhino3dm to 9.2.0 and keep the Rhino 8 file format ([#2953](https://github.com/andymai/brepjs/issues/2953)) ([7748c14](https://github.com/andymai/brepjs/commit/7748c142dab1a2f4e3520f1d3e5d34e9752034c5))

## [0.199.8](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.7...brepjs-cad-v0.199.8) (2026-12-28)


### Bug Fixes

* correct the suggestions of fillet, chamfer and variableFillet ([#2945](https://github.com/andymai/brepjs/issues/2945)) ([c5a4a6e](https://github.com/andymai/brepjs/commit/c5a4a6e5c983fa0dbb5d59f11ff94fd11a527ae3))

## [0.199.7](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.6...brepjs-cad-v0.199.7) (2026-12-28)


### Bug Fixes

* return an error when a pattern, thread or revolve gets a value that is not finite ([#2944](https://github.com/andymai/brepjs/issues/2944)) ([2e6f766](https://github.com/andymai/brepjs/commit/2e6f766490d17754674da05e742aedd78c22cb0c))

## [0.199.6](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.5...brepjs-cad-v0.199.6) (2026-12-27)


### Bug Fixes

* return an error when a size is not a finite number ([#2935](https://github.com/andymai/brepjs/issues/2935)) ([977da14](https://github.com/andymai/brepjs/commit/977da14daa707e47be71f033c403a7b4b793095f))

## [0.199.5](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.4...brepjs-cad-v0.199.5) (2026-12-27)


### Bug Fixes

* correct the error hints that the code contradicts ([#2932](https://github.com/andymai/brepjs/issues/2932)) ([18d7f91](https://github.com/andymai/brepjs/commit/18d7f91ff58a770a9e172be4b628d39b6cdc81ac))

## [0.199.4](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.3...brepjs-cad-v0.199.4) (2026-12-27)


### Bug Fixes

* **cad:** report no body for a part without a solid ([#2879](https://github.com/andymai/brepjs/issues/2879)) ([18f0adb](https://github.com/andymai/brepjs/commit/18f0adb4fce985cb2ad0318dd849c5b9f313a07c))

## [0.199.3](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.2...brepjs-cad-v0.199.3) (2026-12-27)


### Bug Fixes

* **cad:** keep the preview and snapshot servers alive after a bad request ([#2862](https://github.com/andymai/brepjs/issues/2862)) ([23cb218](https://github.com/andymai/brepjs/commit/23cb218047db0c6f150c8e07d87d3ebfe7d64b94))

## [0.199.2](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.1...brepjs-cad-v0.199.2) (2026-12-26)


### Bug Fixes

* **cad:** serve the viewer only to a loopback Host ([#2852](https://github.com/andymai/brepjs/issues/2852)) ([bf90dfd](https://github.com/andymai/brepjs/commit/bf90dfd4a0a038dd387490c1322957f64d861dd1))

## [0.199.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.199.0...brepjs-cad-v0.199.1) (2026-12-03)


### Bug Fixes

* **cad:** report a brepjs-bim that fails to load instead of calling it missing ([#2800](https://github.com/andymai/brepjs/issues/2800)) ([bced583](https://github.com/andymai/brepjs/commit/bced58316290ab21113afe9fad572235f5967288))

## [0.199.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.198.2...brepjs-cad-v0.199.0) (2026-12-03)


### Features

* **bim:** isolate document and adapter entrypoints ([#2787](https://github.com/andymai/brepjs/issues/2787)) ([8d1979b](https://github.com/andymai/brepjs/commit/8d1979b7af031fe93df648c9bf9e58c67b979100))

## [0.198.2](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.198.1...brepjs-cad-v0.198.2) (2026-12-02)


### Bug Fixes

* **bim,families:** follow SPS007 spatial containment on IFC export ([#2786](https://github.com/andymai/brepjs/issues/2786)) ([3113efb](https://github.com/andymai/brepjs/commit/3113efb2c7efac3bac0a701845e5d0e29dd703de))

## [0.198.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.198.0...brepjs-cad-v0.198.1) (2026-12-02)


### Bug Fixes

* **bim:** reject a direct occurrence outside a storey ([#2773](https://github.com/andymai/brepjs/issues/2773)) ([fb20d22](https://github.com/andymai/brepjs/commit/fb20d2242e4680194f87fd82dc5f65decb80467c))

## [0.198.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.197.0...brepjs-cad-v0.198.0) (2026-12-01)


### Features

* **bim:** project explicit Family occurrences into documents ([#2759](https://github.com/andymai/brepjs/issues/2759)) ([a59a0b4](https://github.com/andymai/brepjs/commit/a59a0b4cf99646c178763a7f7fd263465dd31952))

## [0.197.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.196.0...brepjs-cad-v0.197.0) (2026-12-01)


### Features

* **brepjs-cad:** split body contacts into touching, interfering and nested ([#2760](https://github.com/andymai/brepjs/issues/2760)) ([5db74db](https://github.com/andymai/brepjs/commit/5db74db32df3df5feaefabca977c9188cb70c069))

## [0.196.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.195.1...brepjs-cad-v0.196.0) (2026-11-30)


### Features

* **bim:** preserve IFC semantics and geometry through exchange ([#2754](https://github.com/andymai/brepjs/issues/2754)) ([c2f181b](https://github.com/andymai/brepjs/commit/c2f181bae1b7c77567539716ce45290ae724c7a1))

## [0.195.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.195.0...brepjs-cad-v0.195.1) (2026-11-28)


### Bug Fixes

* **cad:** require the brepjs-bim document API and fix authoring docs ([#2750](https://github.com/andymai/brepjs/issues/2750)) ([4480d5e](https://github.com/andymai/brepjs/commit/4480d5e3149770dcca197c1a5490b5517b3638f7))

## [0.195.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.194.1...brepjs-cad-v0.195.0) (2026-11-28)


### Features

* **bim:** resolve placement in BimDocument (migration step 3) ([#2746](https://github.com/andymai/brepjs/issues/2746)) ([6d3e5ca](https://github.com/andymai/brepjs/commit/6d3e5ca16b45b2fb162ce65e6666b53cd98e9325))

## [0.194.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.194.0...brepjs-cad-v0.194.1) (2026-11-17)


### Bug Fixes

* **brepjs-cad:** accept a part that uses using in brep verify --check ([#2720](https://github.com/andymai/brepjs/issues/2720)) ([01bb3cc](https://github.com/andymai/brepjs/commit/01bb3ccba5b1a9dd6bb4d6be0fc3c305585a134f))

## [0.194.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.193.0...brepjs-cad-v0.194.0) (2026-11-16)


### Features

* **brepjs-cad:** publish a part as a static page with brep publish ([#2714](https://github.com/andymai/brepjs/issues/2714)) ([499df91](https://github.com/andymai/brepjs/commit/499df91bae352e4346f5af2bbf263a32f8dda367))

## [0.193.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.5...brepjs-cad-v0.193.0) (2026-11-16)


### Features

* **brepjs-cad:** build a part at a different size with --param ([#2712](https://github.com/andymai/brepjs/issues/2712)) ([3c356bb](https://github.com/andymai/brepjs/commit/3c356bb689a1cd24a58b3c0f40b0b9591ce8cf42))

## [0.192.5](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.4...brepjs-cad-v0.192.5) (2026-11-14)


### Bug Fixes

* **operations:** return an error from extrude for a vector in the face plane ([#2681](https://github.com/andymai/brepjs/issues/2681)) ([a1ea328](https://github.com/andymai/brepjs/commit/a1ea328060d60507c82080285e16113f0e2c8457))

## [0.192.4](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.3...brepjs-cad-v0.192.4) (2026-11-09)


### Bug Fixes

* **brepjs-cad:** prefix the skill names and make the plugin work outside the repo ([#2612](https://github.com/andymai/brepjs/issues/2612)) ([0744d51](https://github.com/andymai/brepjs/commit/0744d519a624cf7604d8211647a00eea2aba0c31))

## [0.192.3](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.2...brepjs-cad-v0.192.3) (2026-10-30)


### Bug Fixes

* **io:** keep every part of a model through STEP, IGES, and STL ([#2560](https://github.com/andymai/brepjs/issues/2560)) ([b0beb86](https://github.com/andymai/brepjs/commit/b0beb86e1015198f79e1bf042b5d9df46cc07811))

## [0.192.2](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.1...brepjs-cad-v0.192.2) (2026-10-29)


### Bug Fixes

* **io:** import STL, OBJ, 3MF, and SVG as the shapes they describe ([5a4724a](https://github.com/andymai/brepjs/commit/5a4724a6618648d83cc41bf12d910894042bbf2e))

## [0.192.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.192.0...brepjs-cad-v0.192.1) (2026-10-29)


### Bug Fixes

* **brepjs-cad:** make verify fail loud on parts it can't check ([cbb98b7](https://github.com/andymai/brepjs/commit/cbb98b77f03e039cc15c94a2e3fc9667ab1f799c))

## [0.192.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.191.3...brepjs-cad-v0.192.0) (2026-10-29)


### Features

* **brepjs-cad:** add a Claude Code CLI eval and publish its first results ([#2494](https://github.com/andymai/brepjs/issues/2494)) ([f30e88e](https://github.com/andymai/brepjs/commit/f30e88ebcec3ecdffa6a37ba34bdf3a0a824b9fe))

## [0.191.3](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.191.2...brepjs-cad-v0.191.3) (2026-10-28)


### Bug Fixes

* **brepjs-cad:** don't report an empty preview as valid ([#2491](https://github.com/andymai/brepjs/issues/2491)) ([4d2885a](https://github.com/andymai/brepjs/commit/4d2885a5658dd733a3817587919c6b209af4d2fb))

## [0.191.2](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.191.1...brepjs-cad-v0.191.2) (2026-10-28)


### Bug Fixes

* **brepjs-cad:** share the project's brepjs with parts when run via npx ([#2486](https://github.com/andymai/brepjs/issues/2486)) ([29f137a](https://github.com/andymai/brepjs/commit/29f137a96ef879450c0f1f30989de94d0f5f5d25))

## [0.191.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.191.0...brepjs-cad-v0.191.1) (2026-10-28)


### Bug Fixes

* **viewer:** fit the perspective camera to the FOV, not a fixed 3x radius ([#2482](https://github.com/andymai/brepjs/issues/2482)) ([2672585](https://github.com/andymai/brepjs/commit/2672585e6a028529c5e43a46470991b71816deef))

## [0.191.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.190.0...brepjs-cad-v0.191.0) (2026-10-28)


### Features

* **text:** add setFallbackFont; brep engraves text without a font file ([#2480](https://github.com/andymai/brepjs/issues/2480)) ([cf05f21](https://github.com/andymai/brepjs/commit/cf05f2190741aac5bf7b737ee7f62a675b4b63af))


### Bug Fixes

* **api:** return INVALID_EDGE_SELECTION when fillet/chamfer args are swapped ([#2479](https://github.com/andymai/brepjs/issues/2479)) ([5547be6](https://github.com/andymai/brepjs/commit/5547be6c80e4e28a2029256d483996b45ea415fc))
* **brepjs-cad:** drop the OCCT STEP transfer banner from brep stderr ([#2481](https://github.com/andymai/brepjs/issues/2481)) ([08a33ef](https://github.com/andymai/brepjs/commit/08a33ef632245cb1d8a641787ffa8c58d0587747))

## [0.190.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.189.0...brepjs-cad-v0.190.0) (2026-10-27)


### Features

* **brepjs-cad:** show BIM sessions in a live viewer the agent can drive ([#2467](https://github.com/andymai/brepjs/issues/2467)) ([1ace91e](https://github.com/andymai/brepjs/commit/1ace91e7b40ef51d4afa342d4f225824e77e7792))

## [0.189.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.188.0...brepjs-cad-v0.189.0) (2026-10-27)


### Features

* **brepjs-cad:** draw plans and sections, measure spaces, export COBie ([#2466](https://github.com/andymai/brepjs/issues/2466)) ([65e6305](https://github.com/andymai/brepjs/commit/65e63055c34ce8f36ef4dbe6511d09edb4187e27))

## [0.188.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.187.0...brepjs-cad-v0.188.0) (2026-10-27)


### Features

* **brepjs-cad:** raise and read BCF issues on BIM sessions ([#2464](https://github.com/andymai/brepjs/issues/2464)) ([e838078](https://github.com/andymai/brepjs/commit/e83807854bfb44abe411879f691f07b5b2f7a07b))

## [0.187.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.186.0...brepjs-cad-v0.187.0) (2026-10-27)


### Features

* **brepjs-cad:** schedule BIM session elements ([#2459](https://github.com/andymai/brepjs/issues/2459)) ([7fc3e97](https://github.com/andymai/brepjs/commit/7fc3e97f0c9efa54b22684ab15331ac2d31bab6d))
* **brepjs-cad:** validate BIM sessions and compare revisions ([#2460](https://github.com/andymai/brepjs/issues/2460)) ([0907174](https://github.com/andymai/brepjs/commit/09071741a703a88884fe8a1239bfe0de80c6eba2))

## [0.186.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.185.0...brepjs-cad-v0.186.0) (2026-10-27)


### Features

* **brepjs-cad:** tell agents which line authors each element ([#2456](https://github.com/andymai/brepjs/issues/2456)) ([5a655b6](https://github.com/andymai/brepjs/commit/5a655b68912c887a694e4bea20d6a6dff246fb7e))

## [0.185.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.184.0...brepjs-cad-v0.185.0) (2026-10-27)


### Features

* **brepjs-cad:** run agent code in a session with eval_in_session ([#2454](https://github.com/andymai/brepjs/issues/2454)) ([882011a](https://github.com/andymai/brepjs/commit/882011acc9b2c4017217fd5e1fbb1a3cfec8a3e3))

## [0.184.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.183.0...brepjs-cad-v0.184.0) (2026-10-27)


### Features

* **brepjs-cad:** search the bundled reference and add BIM prompts ([#2452](https://github.com/andymai/brepjs/issues/2452)) ([c53d99c](https://github.com/andymai/brepjs/commit/c53d99c89743916d0b298795d5403d7e32a84721))

## [0.183.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.182.0...brepjs-cad-v0.183.0) (2026-10-27)


### Features

* **brepjs-cad:** export BIM sessions to IFC with export_ifc ([#2450](https://github.com/andymai/brepjs/issues/2450)) ([0e60b39](https://github.com/andymai/brepjs/commit/0e60b39eae104fc7d774899ef8bd5283c4241891))

## [0.182.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.181.0...brepjs-cad-v0.182.0) (2026-10-27)


### Features

* **brepjs-cad:** render BIM sessions with render_view ([#2448](https://github.com/andymai/brepjs/issues/2448)) ([68872a4](https://github.com/andymai/brepjs/commit/68872a45df05b0c2ecda8fc9658fa5edcc5dab21))

## [0.181.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.180.0...brepjs-cad-v0.181.0) (2026-10-27)


### Features

* **brepjs-cad:** add BIM session tools to brep-mcp ([#2443](https://github.com/andymai/brepjs/issues/2443)) ([f4865b0](https://github.com/andymai/brepjs/commit/f4865b059d61b7fc9147867477ff7a6c00cf1ac5))

## [0.180.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.179.0...brepjs-cad-v0.180.0) (2026-10-23)


### Features

* **deps:** bump zod from 4.6.5 to 4.6.7 ([#2418](https://github.com/andymai/brepjs/issues/2418)) ([c18893a](https://github.com/andymai/brepjs/commit/c18893a2b90035f7e5c9ba0c0ef83bd5dcf0ae1d))

## [0.179.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.178.2...brepjs-cad-v0.179.0) (2026-10-23)


### Features

* **deps:** bump the minor-and-patch group with 17 updates ([#2406](https://github.com/andymai/brepjs/issues/2406)) ([20a73d6](https://github.com/andymai/brepjs/commit/20a73d64c84fc90f1fd42490fd356d614e91c7bc))

## [0.178.2](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.178.1...brepjs-cad-v0.178.2) (2026-09-11)


### Bug Fixes

* **cad:** read the packed tarball name on npm 12 ([#2308](https://github.com/andymai/brepjs/issues/2308)) ([9764e11](https://github.com/andymai/brepjs/commit/9764e11eb058c75b8510d54b21f48d3e35d4bde8))

## [0.178.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.178.0...brepjs-cad-v0.178.1) (2026-09-11)


### Bug Fixes

* **deps:** accept occt-wasm v5 in the peer range ([#2304](https://github.com/andymai/brepjs/issues/2304)) ([6fd4c50](https://github.com/andymai/brepjs/commit/6fd4c509aaef7e5af2811a8cf388feebdbd60106))

## [0.178.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.177.0...brepjs-cad-v0.178.0) (2026-08-29)


### Bug Fixes

* **brepjs-cad:** ship the Z-up preview camera in the bundled viewer ([#2265](https://github.com/andymai/brepjs/issues/2265)) ([9993376](https://github.com/andymai/brepjs/commit/9993376b323ff47ee67583a57d88f82f0d343fc2)), closes [#2264](https://github.com/andymai/brepjs/issues/2264)

## [0.177.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.176.0...brepjs-cad-v0.177.0) (2026-08-26)


### Features

* **brepjs-cad:** brep export --3dm — element-aware Rhino export ([#2236](https://github.com/andymai/brepjs/issues/2236)) ([91b0235](https://github.com/andymai/brepjs/commit/91b02355d9ba005f69dd4c72002a946600179398))


### Bug Fixes

* **brepjs-cad:** quality pass over the preview/loader/3dm/scaffold delta ([#2243](https://github.com/andymai/brepjs/issues/2243)) ([b6ae66e](https://github.com/andymai/brepjs/commit/b6ae66e6a1c4175bfd13846b382972e1d7356adc))

## [0.176.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.175.0...brepjs-cad-v0.176.0) (2026-08-26)


### Features

* **brepjs-cad:** brep preview — element-aware model viewer with live watch ([#2231](https://github.com/andymai/brepjs/issues/2231)) ([002a20f](https://github.com/andymai/brepjs/commit/002a20f9ad8d38cb812f00a875583bdb850a004d))

## [0.175.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.174.0...brepjs-cad-v0.175.0) (2026-08-26)


### Features

* **brepjs-cad:** transpiling loader for multi-file TS/TSX projects + working watch ([#2228](https://github.com/andymai/brepjs/issues/2228)) ([980ead6](https://github.com/andymai/brepjs/commit/980ead6508867c31fcec1fd06a683f03bacb1e6f))

## [0.174.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.173.0...brepjs-cad-v0.174.0) (2026-08-22)


### Features

* **families:** route BIM export on a declared archetype, not the family name ([#2222](https://github.com/andymai/brepjs/issues/2222)) ([53c90ae](https://github.com/andymai/brepjs/commit/53c90aef092ad24d11483fc2fbbff99b0e8eb285))

## [0.173.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.172.0...brepjs-cad-v0.173.0) (2026-08-21)


### Features

* **cad:** teach the agent skill the declarative families/IFC path ([#2189](https://github.com/andymai/brepjs/issues/2189)) ([94eac20](https://github.com/andymai/brepjs/commit/94eac20e73e677abca3103e7baf7ba89ec66a8a1))

## [0.172.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.170.0...brepjs-cad-v0.172.0) (2026-08-18)

This release has no new entries.

## 0.171.0 (2026-08-18)

This release has no new entries.

## [0.170.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.168.0...brepjs-cad-v0.170.0) (2026-08-18)

This release has no new entries.

## 0.169.0 (2026-08-18)

This release has no new entries.

## [0.168.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.166.0...brepjs-cad-v0.168.0) (2026-08-18)

This release has no new entries.

## 0.167.0 (2026-08-18)

This release has no new entries.

## [0.166.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.164.0...brepjs-cad-v0.166.0) (2026-08-18)

This release has no new entries.

## 0.165.0 (2026-08-18)

This release has no new entries.

## [0.164.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.162.0...brepjs-cad-v0.164.0) (2026-08-17)

This release has no new entries.

## 0.163.0 (2026-08-17)

This release has no new entries.

## [0.162.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.161.0...brepjs-cad-v0.162.0) (2026-08-17)

This release has no new entries.

## [0.161.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.160.0...brepjs-cad-v0.161.0) (2026-08-17)

This release has no new entries.

## [0.160.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.158.0...brepjs-cad-v0.160.0) (2026-08-17)

This release has no new entries.

## 0.159.0 (2026-08-17)

This release has no new entries.

## [0.158.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.157.0...brepjs-cad-v0.158.0) (2026-08-17)

This release has no new entries.

## [0.157.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.155.0...brepjs-cad-v0.157.0) (2026-08-17)

This release has no new entries.

## 0.156.0 (2026-08-17)

This release has no new entries.

## [0.155.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.153.0...brepjs-cad-v0.155.0) (2026-08-17)

This release has no new entries.

## 0.154.0 (2026-08-17)

This release has no new entries.

## [0.153.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.151.0...brepjs-cad-v0.153.0) (2026-08-17)

This release has no new entries.

## 0.152.0 (2026-08-17)

This release has no new entries.

## [0.151.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.149.0...brepjs-cad-v0.151.0) (2026-08-17)

This release has no new entries.

## 0.150.0 (2026-08-17)

This release has no new entries.

## [0.149.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.147.0...brepjs-cad-v0.149.0) (2026-08-17)

This release has no new entries.

## 0.148.0 (2026-08-17)

This release has no new entries.

## [0.147.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.145.0...brepjs-cad-v0.147.0) (2026-08-17)

This release has no new entries.

## 0.146.0 (2026-08-17)

This release has no new entries.

## [0.145.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.143.0...brepjs-cad-v0.145.0) (2026-08-17)

This release has no new entries.

## 0.144.0 (2026-08-17)

This release has no new entries.

## [0.143.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.141.0...brepjs-cad-v0.143.0) (2026-08-17)

This release has no new entries.

## 0.142.0 (2026-08-17)

This release has no new entries.

## [0.141.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.139.0...brepjs-cad-v0.141.0) (2026-08-10)

This release has no new entries.

## 0.140.0 (2026-08-10)

This release has no new entries.

## [0.139.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.137.0...brepjs-cad-v0.139.0) (2026-08-10)

This release has no new entries.

## 0.138.0 (2026-08-10)

This release has no new entries.

## [0.137.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.135.0...brepjs-cad-v0.137.0) (2026-08-09)

This release has no new entries.

## 0.136.0 (2026-08-09)

This release has no new entries.

## [0.135.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.133.0...brepjs-cad-v0.135.0) (2026-08-09)

This release has no new entries.

## 0.134.0 (2026-08-09)

This release has no new entries.

## [0.133.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.131.0...brepjs-cad-v0.133.0) (2026-08-09)

This release has no new entries.

## 0.132.0 (2026-08-09)

This release has no new entries.

## [0.131.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.129.0...brepjs-cad-v0.131.0) (2026-08-09)

This release has no new entries.

## 0.130.0 (2026-08-09)

This release has no new entries.

## [0.129.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.127.0...brepjs-cad-v0.129.0) (2026-08-09)

This release has no new entries.

## 0.128.0 (2026-08-09)

This release has no new entries.

## [0.127.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.125.0...brepjs-cad-v0.127.0) (2026-08-09)

This release has no new entries.

## 0.126.0 (2026-08-09)

This release has no new entries.

## [0.125.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.123.0...brepjs-cad-v0.125.0) (2026-08-09)

This release has no new entries.

## 0.124.0 (2026-08-09)

This release has no new entries.

## [0.123.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.121.0...brepjs-cad-v0.123.0) (2026-08-09)

This release has no new entries.

## 0.122.0 (2026-08-09)

This release has no new entries.

## [0.121.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.119.0...brepjs-cad-v0.121.0) (2026-08-08)

This release has no new entries.

## 0.120.0 (2026-08-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * brepjs bumped from >=18.117.1 to >=18.122.0

## [0.119.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.117.0...brepjs-cad-v0.119.0) (2026-08-08)

This release has no new entries.

## 0.118.0 (2026-08-07)

This release has no new entries.

## [0.117.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.115.0...brepjs-cad-v0.117.0) (2026-08-07)

This release has no new entries.

## 0.116.0 (2026-08-07)

This release has no new entries.

## [0.115.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.113.0...brepjs-cad-v0.115.0) (2026-08-06)

This release has no new entries.

## 0.114.0 (2026-08-06)

This release has no new entries.

## [0.113.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.111.0...brepjs-cad-v0.113.0) (2026-08-04)

This release has no new entries.

## 0.112.0 (2026-08-04)

This release has no new entries.

## [0.111.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.109.1...brepjs-cad-v0.111.0) (2026-08-02)

This release has no new entries.

## 0.110.0 (2026-08-02)

This release has no new entries.

## [0.109.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.109.0...brepjs-cad-v0.109.1) (2026-08-01)


### Bug Fixes

* **deps:** clear all remaining OSV findings to get main green ([#1917](https://github.com/andymai/brepjs/issues/1917)) ([2456ef4](https://github.com/andymai/brepjs/commit/2456ef40860129a59027d055978c002004104925))

## [0.109.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.107.0...brepjs-cad-v0.109.0) (2026-08-01)

This release has no new entries.

## 0.108.0 (2026-08-01)

This release has no new entries.

## [0.107.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.105.0...brepjs-cad-v0.107.0) (2026-07-31)

This release has no new entries.

## 0.106.0 (2026-07-31)

This release has no new entries.

## [0.105.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.103.0...brepjs-cad-v0.105.0) (2026-07-30)

This release has no new entries.

## 0.104.0 (2026-07-30)

This release has no new entries.

## [0.103.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.101.0...brepjs-cad-v0.103.0) (2026-07-23)

This release has no new entries.

## 0.102.0 (2026-07-23)

This release has no new entries.

## [0.101.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.99.0...brepjs-cad-v0.101.0) (2026-07-23)

This release has no new entries.

## 0.100.0 (2026-07-23)

This release has no new entries.

## [0.99.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.97.0...brepjs-cad-v0.99.0) (2026-07-20)

This release has no new entries.

## 0.98.0 (2026-07-20)

This release has no new entries.

## [0.97.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.95.0...brepjs-cad-v0.97.0) (2026-07-19)

This release has no new entries.

## 0.96.0 (2026-07-19)

This release has no new entries.

## [0.95.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.93.0...brepjs-cad-v0.95.0) (2026-07-19)

This release has no new entries.

## 0.94.0 (2026-07-19)

This release has no new entries.

## [0.93.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.91.0...brepjs-cad-v0.93.0) (2026-07-19)

This release has no new entries.

## 0.92.0 (2026-07-19)

This release has no new entries.

## [0.91.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.89.0...brepjs-cad-v0.91.0) (2026-07-19)

This release has no new entries.

## 0.90.0 (2026-07-19)

This release has no new entries.

## [0.89.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.87.1...brepjs-cad-v0.89.0) (2026-07-18)

This release has no new entries.

## 0.88.0 (2026-07-18)

This release has no new entries.

## [0.87.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.87.0...brepjs-cad-v0.87.1) (2026-07-17)


### Reverts

* restore brepjs-cad brepjs dep floor — "*" did not fix the release churn ([#1854](https://github.com/andymai/brepjs/issues/1854)) ([194caba](https://github.com/andymai/brepjs/commit/194cabaa6c7196ee38a3b3ddaa68a881909ae263))

## [0.87.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.85.0...brepjs-cad-v0.87.0) (2026-07-17)

This release has no new entries.

## 0.86.0 (2026-07-17)

This release has no new entries.

## [0.85.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.83.0...brepjs-cad-v0.85.0) (2026-07-17)

This release has no new entries.

## 0.84.0 (2026-07-17)

This release has no new entries.

## [0.83.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.81.0...brepjs-cad-v0.83.0) (2026-07-17)

This release has no new entries.

## 0.82.0 (2026-07-17)

This release has no new entries.

## [0.81.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.79.0...brepjs-cad-v0.81.0) (2026-07-17)

This release has no new entries.

## 0.80.0 (2026-07-17)

This release has no new entries.

## [0.79.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.77.0...brepjs-cad-v0.79.0) (2026-07-17)

This release has no new entries.

## 0.78.0 (2026-07-17)

This release has no new entries.

## [0.77.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.75.1...brepjs-cad-v0.77.0) (2026-07-17)

This release has no new entries.

## 0.76.0 (2026-07-17)

This release has no new entries.

## [0.75.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.75.0...brepjs-cad-v0.75.1) (2026-07-16)


### Bug Fixes

* **core:** bump occt-wasm to 3.7.0 with borrowed adjacency handles ([#1821](https://github.com/andymai/brepjs/issues/1821)) ([4b76974](https://github.com/andymai/brepjs/commit/4b76974833f2d9900740fffcec2dd589de952ff9))

## [0.75.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.73.0...brepjs-cad-v0.75.0) (2026-07-16)

This release has no new entries.

## 0.74.0 (2026-07-16)

This release has no new entries.

## [0.73.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.71.0...brepjs-cad-v0.73.0) (2026-07-16)

This release has no new entries.

## 0.72.0 (2026-07-16)

This release has no new entries.

## [0.71.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.69.0...brepjs-cad-v0.71.0) (2026-07-16)

This release has no new entries.

## 0.70.0 (2026-07-16)

This release has no new entries.

## [0.69.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.67.0...brepjs-cad-v0.69.0) (2026-07-16)

This release has no new entries.

## 0.68.0 (2026-07-16)

This release has no new entries.

## [0.67.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.65.0...brepjs-cad-v0.67.0) (2026-07-16)

This release has no new entries.

## 0.66.0 (2026-07-16)

This release has no new entries.

## [0.65.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.63.0...brepjs-cad-v0.65.0) (2026-07-16)

This release has no new entries.

## 0.64.0 (2026-07-16)

This release has no new entries.

## [0.63.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.61.0...brepjs-cad-v0.63.0) (2026-07-13)

This release has no new entries.

## 0.62.0 (2026-07-13)

This release has no new entries.

## [0.61.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.59.0...brepjs-cad-v0.61.0) (2026-07-13)

This release has no new entries.

## 0.60.0 (2026-07-13)

This release has no new entries.

## [0.59.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.57.0...brepjs-cad-v0.59.0) (2026-07-13)

This release has no new entries.

## 0.58.0 (2026-07-13)

This release has no new entries.

## [0.57.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.55.0...brepjs-cad-v0.57.0) (2026-07-13)

This release has no new entries.

## 0.56.0 (2026-07-13)

This release has no new entries.

## [0.55.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.53.0...brepjs-cad-v0.55.0) (2026-07-13)

This release has no new entries.

## 0.54.0 (2026-07-13)

This release has no new entries.

## [0.53.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.51.0...brepjs-cad-v0.53.0) (2026-07-13)

This release has no new entries.

## 0.52.0 (2026-07-13)

This release has no new entries.

## [0.51.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.49.0...brepjs-cad-v0.51.0) (2026-07-13)

This release has no new entries.

## 0.50.0 (2026-07-13)

This release has no new entries.

## [0.49.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.47.0...brepjs-cad-v0.49.0) (2026-07-13)

This release has no new entries.

## 0.48.0 (2026-07-13)

This release has no new entries.

## [0.47.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.45.0...brepjs-cad-v0.47.0) (2026-07-13)

This release has no new entries.

## 0.46.0 (2026-07-13)

This release has no new entries.

## [0.45.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.44.0...brepjs-cad-v0.45.0) (2026-07-07)

This release has no new entries.

## [0.44.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.43.0...brepjs-cad-v0.44.0) (2026-06-26)

### Features

- **brepjs-cad:** grade judge quality against a reference exemplar ([#1731](https://github.com/andymai/brepjs/issues/1731)) ([9d4aaeb](https://github.com/andymai/brepjs/commit/9d4aaeb8e4830c6be78668854730367194b6a9e5))

## [0.43.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.42.0...brepjs-cad-v0.43.0) (2026-06-26)

This release has no new entries.

## [0.42.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.40.0...brepjs-cad-v0.42.0) (2026-06-26)

This release has no new entries.

## 0.41.0 (2026-06-26)

This release has no new entries.

## [0.40.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.38.0...brepjs-cad-v0.40.0) (2026-06-25)

This release has no new entries.

## 0.39.0 (2026-06-25)

This release has no new entries.

## [0.38.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.37.0...brepjs-cad-v0.38.0) (2026-06-25)

### Bug Fixes

- **release:** unbreak Vercel — repin brepjs-cad to brepjs &gt;=18.0.0 ([#1711](https://github.com/andymai/brepjs/issues/1711)) ([78c780a](https://github.com/andymai/brepjs/commit/78c780a3ab2fcc78f26b32029df72795582e145c))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - brepjs bumped from >=18.0.0 to >=18.117.1

## 0.37.39 (2026-06-25)

This release has no new entries.

## 0.37.38 (2026-06-25)

This release has no new entries.

## 0.37.37 (2026-06-25)

This release has no new entries.

## 0.37.36 (2026-06-25)

This release has no new entries.

## 0.37.35 (2026-06-25)

This release has no new entries.

## 0.37.34 (2026-06-25)

This release has no new entries.

## 0.37.33 (2026-06-25)

This release has no new entries.

## 0.37.32 (2026-06-25)

This release has no new entries.

## 0.37.31 (2026-06-25)

This release has no new entries.

## 0.37.30 (2026-06-25)

This release has no new entries.

## 0.37.29 (2026-06-25)

This release has no new entries.

## 0.37.28 (2026-06-25)

This release has no new entries.

## 0.37.27 (2026-06-25)

This release has no new entries.

## 0.37.26 (2026-06-25)

This release has no new entries.

## 0.37.25 (2026-06-25)

This release has no new entries.

## 0.37.24 (2026-06-25)

This release has no new entries.

## 0.37.23 (2026-06-25)

This release has no new entries.

## 0.37.22 (2026-06-25)

This release has no new entries.

## 0.37.21 (2026-06-25)

This release has no new entries.

## 0.37.20 (2026-06-25)

This release has no new entries.

## 0.37.19 (2026-06-25)

This release has no new entries.

## 0.37.18 (2026-06-25)

This release has no new entries.

## 0.37.17 (2026-06-25)

This release has no new entries.

## 0.37.16 (2026-06-25)

This release has no new entries.

## 0.37.15 (2026-06-25)

This release has no new entries.

## 0.37.14 (2026-06-25)

This release has no new entries.

## 0.37.13 (2026-06-25)

This release has no new entries.

## 0.37.12 (2026-06-25)

This release has no new entries.

## 0.37.11 (2026-06-25)

This release has no new entries.

## 0.37.10 (2026-06-25)

This release has no new entries.

## 0.37.9 (2026-06-25)

This release has no new entries.

## 0.37.8 (2026-06-25)

This release has no new entries.

## 0.37.7 (2026-06-25)

This release has no new entries.

## 0.37.6 (2026-06-25)

This release has no new entries.

## 0.37.5 (2026-06-25)

This release has no new entries.

## 0.37.4 (2026-06-25)

This release has no new entries.

## 0.37.3 (2026-06-25)

This release has no new entries.

## 0.37.2 (2026-06-25)

This release has no new entries.

## 0.37.1 (2026-06-25)

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - brepjs bumped from ^18.83.2 to ^18.117.1

## [0.37.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.36.0...brepjs-cad-v0.37.0) (2026-06-25)

This release has no new entries.

## [0.36.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.34.0...brepjs-cad-v0.36.0) (2026-06-25)

This release has no new entries.

## 0.35.0 (2026-06-25)

This release has no new entries.

## [0.34.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.33.0...brepjs-cad-v0.34.0) (2026-06-25)

This release has no new entries.

## [0.33.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.31.1...brepjs-cad-v0.33.0) (2026-06-24)

This release has no new entries.

## 0.32.0 (2026-06-24)

This release has no new entries.

## [0.31.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.31.0...brepjs-cad-v0.31.1) (2026-06-23)

### Bug Fixes

- **brepjs-cad:** bore detector misses full-cylinder through-holes ([#1551](https://github.com/andymai/brepjs/issues/1551)) ([#1586](https://github.com/andymai/brepjs/issues/1586)) ([b6d61eb](https://github.com/andymai/brepjs/commit/b6d61eb6d88e2e4a3aa1c55b78dc2e76315ebc02))

## [0.31.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.30.0...brepjs-cad-v0.31.0) (2026-06-22)

This release has no new entries.

## [0.30.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.29.0...brepjs-cad-v0.30.0) (2026-06-22)

### Features

- **brepjs-cad:** add airfoils.md feature recipe (swept fans/props/impellers) ([#1566](https://github.com/andymai/brepjs/issues/1566)) ([8c786db](https://github.com/andymai/brepjs/commit/8c786db69ead59edcdc9d0f8525e43324552e4db))
- **brepjs-cad:** aimed section cut for the design judge (Phase 3) ([#1543](https://github.com/andymai/brepjs/issues/1543)) ([40e5acd](https://github.com/andymai/brepjs/commit/40e5acd54318d768dc5a620403d17d43e358e698))
- **brepjs-cad:** decomposed, cross-checked design-judge rubric (Phase 1.5) ([#1539](https://github.com/andymai/brepjs/issues/1539)) ([8059b6d](https://github.com/andymai/brepjs/commit/8059b6d701ae5980e6bb11f51695aa102fe2bb43))
- **brepjs-cad:** deterministic body/interference metrics for the design judge (Phase 1) ([#1531](https://github.com/andymai/brepjs/issues/1531)) ([d296b54](https://github.com/andymai/brepjs/commit/d296b545f2d7084b861683d61b626ace4747a371))
- **brepjs-cad:** kernel-anchored Set-of-Marks for the design judge ([#1545](https://github.com/andymai/brepjs/issues/1545)) ([2b6f5b4](https://github.com/andymai/brepjs/commit/2b6f5b436f2a73c96747cc71f83afc8715765cd0))
- **brepjs-cad:** reliable internal-bore detection for the design judge (keystone) ([#1542](https://github.com/andymai/brepjs/issues/1542)) ([0d780c3](https://github.com/andymai/brepjs/commit/0d780c3b73c2551dab2f04a6ff31bf9ec8cae2ab))
- **brepjs-cad:** surface fragmentation in verify --check (the [#1](https://github.com/andymai/brepjs/issues/1) design defect) ([#1560](https://github.com/andymai/brepjs/issues/1560)) ([45a4f6e](https://github.com/andymai/brepjs/commit/45a4f6e268331b7816cd9957fbdab4c0893b2000))
- **brepjs-cad:** xray internal-reveal shot for the design judge (Phase 2a) ([#1540](https://github.com/andymai/brepjs/issues/1540)) ([eca5bc9](https://github.com/andymai/brepjs/commit/eca5bc9ad20fc7947132d647952245cfe466a7f4))

### Bug Fixes

- **brepjs-cad:** add a triangular-gusset recipe to the implement skill (bracket/enclosure eval) ([#1571](https://github.com/andymai/brepjs/issues/1571)) ([346d042](https://github.com/andymai/brepjs/commit/346d0423fefa3bd163f4075f69bf96d478543bf5))
- **brepjs-cad:** add the "realize the designed object" bar to the implement skill ([#1563](https://github.com/andymai/brepjs/issues/1563)) ([e150357](https://github.com/andymai/brepjs/commit/e1503570aaf271ebef1e39d48be9c70a5ffe8f03))
- **brepjs-cad:** close gear-teeth edge cases found by /eval-skill (ring, worm tip relief, GT2) ([#1548](https://github.com/andymai/brepjs/issues/1548)) ([4bd0494](https://github.com/andymai/brepjs/commit/4bd049401f3affcc3f38e3a31bb9520653a3e89c))
- **brepjs-cad:** code + hint the degenerate-edge (duplicate-vertex) verify failure ([#1550](https://github.com/andymai/brepjs/issues/1550)) ([502dffc](https://github.com/andymai/brepjs/commit/502dffc4a2ae495ae5c98b0c7966721abe0d5f48))
- **brepjs-cad:** correct spur-gear example flanks + add root fillet ([#1528](https://github.com/andymai/brepjs/issues/1528)) ([6971c6b](https://github.com/andymai/brepjs/commit/6971c6befa1fea36a8c2f3ee89c4aa20946020c7))
- **brepjs-cad:** exploded-joint legibility + disjoint-compound caveat (basics eval) ([#1565](https://github.com/andymai/brepjs/issues/1565)) ([9d06121](https://github.com/andymai/brepjs/commit/9d0612111a595e57fcfca6fd191ed9169fc2c062))
- **brepjs-cad:** handle brepjs/playground refs + summarize body relations in the digest ([#1547](https://github.com/andymai/brepjs/issues/1547)) ([b0acef0](https://github.com/andymai/brepjs/commit/b0acef0ad80cdd61f0d2683f1e6d0ece0cae028e))
- **brepjs-cad:** heal 6 implement-skill findings from the full-flywheel re-run ([#1568](https://github.com/andymai/brepjs/issues/1568)) ([f63bf3d](https://github.com/andymai/brepjs/commit/f63bf3d5a0aa638d06e11dd7e2c27e84dbf74746))
- **brepjs-cad:** heal implement + polish skills from clean-room eval ([#1526](https://github.com/andymai/brepjs/issues/1526)) ([0645e16](https://github.com/andymai/brepjs/commit/0645e163e1d8759c95406d0f9526d0aa3b5dd480))
- **brepjs-cad:** heal implement skill — deep-stack bounds extremes aren't datums ([#1529](https://github.com/andymai/brepjs/issues/1529)) ([5ed366f](https://github.com/andymai/brepjs/commit/5ed366f266b3e6e50ae4b54d5779aa05453e894a))
- **brepjs-cad:** heal implement skill from the eval flywheel (3 findings) ([#1552](https://github.com/andymai/brepjs/issues/1552)) ([51def82](https://github.com/andymai/brepjs/commit/51def82db4e0600e85f45e4dd828cc9caee58d15))
- **brepjs-cad:** heal implement skill from the full-corpus eval flywheel (4 findings) ([#1554](https://github.com/andymai/brepjs/issues/1554)) ([3cfc28e](https://github.com/andymai/brepjs/commit/3cfc28ed8b82c46330f1d75f1e98c13fd4d65a06))
- **brepjs-cad:** make blind-judge reference adaptation render multi-body parts at scale ([#1530](https://github.com/andymai/brepjs/issues/1530)) ([18d4523](https://github.com/andymai/brepjs/commit/18d4523c85e1b22496bb5c0b8fb382a1146429c6))
- **brepjs-cad:** polish skill — bosses on shells must fuse, or they float (eval finding) ([#1553](https://github.com/andymai/brepjs/issues/1553)) ([07cbf93](https://github.com/andymai/brepjs/commit/07cbf93e47fbf880df53bc2a1cee05bf0d17e2d5))
- **brepjs-cad:** teach worm-wheel and rack tooth recipes; fix gear-build contradiction ([#1544](https://github.com/andymai/brepjs/issues/1544)) ([b0da85f](https://github.com/andymai/brepjs/commit/b0da85f218d463e0f1ef0ca8760cec54b4814b02))

## [0.29.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.28.0...brepjs-cad-v0.29.0) (2026-06-20)

This release has no new entries.

## [0.28.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.27.0...brepjs-verify-v0.28.0) (2026-06-19)

### Features

- **brepjs-verify:** fan out the eval across sharded CI runners ([#1503](https://github.com/andymai/brepjs/issues/1503)) ([8eb1f69](https://github.com/andymai/brepjs/commit/8eb1f690588e418e4b884e1294ba91b679667d61))

### Bug Fixes

- **brepjs-verify:** chamfer-fragility + unwrap/TS2322 SKILL.md rules ([#1506](https://github.com/andymai/brepjs/issues/1506)) ([0f24004](https://github.com/andymai/brepjs/commit/0f24004983effbd85545372b167f472eed35ec96))

## [0.27.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.26.0...brepjs-verify-v0.27.0) (2026-06-19)

### Features

- **brepjs-verify:** enrich experiment traces with request + code ([#1502](https://github.com/andymai/brepjs/issues/1502)) ([5b9141f](https://github.com/andymai/brepjs/commit/5b9141f8107794683d3ef7945466e326132d4a6d))
- **brepjs-verify:** Langfuse observability foundation ([#1498](https://github.com/andymai/brepjs/issues/1498)) ([78c81f3](https://github.com/andymai/brepjs/commit/78c81f3b3e4890cbd3abc2474fcc5b7e4926bd3e))
- **brepjs-verify:** looped skill eval + Langfuse v5 telemetry ([#1494](https://github.com/andymai/brepjs/issues/1494)) ([06a7e7c](https://github.com/andymai/brepjs/commit/06a7e7c6e882fe795122141dce1e4c04933f3fdc))

### Bug Fixes

- **brepjs-verify:** SKILL.md import rule — eval-driven self-heal ([#1501](https://github.com/andymai/brepjs/issues/1501)) ([550d2ba](https://github.com/andymai/brepjs/commit/550d2ba08849a1692ff237d1a79a28afd88b9053))
- **brepjs-verify:** three deferred Langfuse-eval follow-ups ([#1500](https://github.com/andymai/brepjs/issues/1500)) ([90b63bd](https://github.com/andymai/brepjs/commit/90b63bd6a2f277db6ec634f2bbecadf1379f4e4d))

## [0.26.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.25.0...brepjs-verify-v0.26.0) (2026-06-18)

This release has no new entries.

## [0.25.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.24.2...brepjs-verify-v0.25.0) (2026-06-18)

This release has no new entries.

## [0.24.2](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.24.1...brepjs-verify-v0.24.2) (2026-06-16)

### Bug Fixes

- **brepkit:** build CCW circular arcs as exact Circle edges ([#1413](https://github.com/andymai/brepjs/issues/1413)) ([03f17f9](https://github.com/andymai/brepjs/commit/03f17f94abe9f68fbe56c39ff72f267b55575415))

## [0.24.1](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.24.0...brepjs-verify-v0.24.1) (2026-06-15)

### Bug Fixes

- **ci:** unbreak main — unpin viewer devDep and clear OSV vulns ([#1426](https://github.com/andymai/brepjs/issues/1426)) ([cccd507](https://github.com/andymai/brepjs/commit/cccd50736afb93c78d8a92f79e6d81a2979027f3))

## [0.24.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.23.0...brepjs-verify-v0.24.0) (2026-06-15)

This release has no new entries.

## 0.23.1 (2026-06-15)

This release has no new entries.

## [0.23.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.22.0...brepjs-verify-v0.23.0) (2026-06-15)

This release has no new entries.

## 0.22.1 (2026-06-15)

This release has no new entries.

## [0.22.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.21.1...brepjs-verify-v0.22.0) (2026-06-15)

This release has no new entries.

## 0.21.2 (2026-06-15)

This release has no new entries.

## [0.21.1](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.21.0...brepjs-verify-v0.21.1) (2026-06-15)

### Bug Fixes

- **verify:** unpin brepjs-viewer devDep to workspace wildcard ([#1408](https://github.com/andymai/brepjs/issues/1408)) ([ab1d331](https://github.com/andymai/brepjs/commit/ab1d331908b5fd6d20a1e1cb2ab81aeaf6ad004a))

### Dependencies

- The following workspace dependencies were updated
  - dependencies
    - brepjs bumped from ^18.0.0 to ^18.83.2
  - devDependencies
    - brepjs-viewer bumped from \* to 0.2.1

## [0.21.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.20.0...brepjs-verify-v0.21.0) (2026-06-15)

This release has no new entries.

## 0.20.1 (2026-06-15)

This release has no new entries.

## [0.20.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.19.0...brepjs-verify-v0.20.0) (2026-06-15)

This release has no new entries.

## 0.19.1 (2026-06-15)

This release has no new entries.

## [0.19.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.18.0...brepjs-verify-v0.19.0) (2026-06-15)

This release has no new entries.

## 0.18.1 (2026-06-15)

This release has no new entries.

## [0.18.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.17.0...brepjs-verify-v0.18.0) (2026-06-15)

This release has no new entries.

## 0.17.1 (2026-06-15)

This release has no new entries.

## [0.17.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.16.1...brepjs-verify-v0.17.0) (2026-06-15)

This release has no new entries.

## 0.16.2 (2026-06-15)

This release has no new entries.

## [0.16.1](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.16.0...brepjs-verify-v0.16.1) (2026-06-15)

This release has no new entries.

## [0.16.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.15.0...brepjs-verify-v0.16.0) (2026-06-15)

This release has no new entries.

## 0.15.1 (2026-06-15)

### Dependencies

- The following workspace dependencies were updated
  - devDependencies
    - brepjs-viewer bumped from \* to 0.2.1

## [0.15.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.13.0...brepjs-verify-v0.15.0) (2026-06-15)

This release has no new entries.

## 0.14.0 (2026-06-15)

This release has no new entries.

## [0.13.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.12.1...brepjs-verify-v0.13.0) (2026-06-15)

This release has no new entries.

## [0.12.1](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.12.0...brepjs-verify-v0.12.1) (2026-06-15)

### Bug Fixes

- **verify:** reap orphaned sandbox processes on timeout and host shutdown ([#1380](https://github.com/andymai/brepjs/issues/1380)) ([7489ba8](https://github.com/andymai/brepjs/commit/7489ba8f665a71549d5b80367757f3373e1af0fb))

## [0.12.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.11.0...brepjs-verify-v0.12.0) (2026-06-15)

This release has no new entries.

## [0.11.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.10.0...brepjs-verify-v0.11.0) (2026-06-14)

This release has no new entries.

## [0.10.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.9.0...brepjs-verify-v0.10.0) (2026-06-14)

This release has no new entries.

## [0.9.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.8.0...brepjs-verify-v0.9.0) (2026-06-13)

### Features

- native thread() operation + maker-breadth skill references ([#1330](https://github.com/andymai/brepjs/issues/1330)) ([1bfc73d](https://github.com/andymai/brepjs/commit/1bfc73d696b0b779230e6ed3542e7b8415426992))

### Bug Fixes

- **verify:** relax brepjs-viewer devDep to \* so workspace links ([#1320](https://github.com/andymai/brepjs/issues/1320)) ([b26a18d](https://github.com/andymai/brepjs/commit/b26a18d406a051806c72e36d67da0f644588f315))

## [0.8.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.7.1...brepjs-verify-v0.8.0) (2026-06-13)

### Features

- **brepjs-verify:** auto-open browser on --serve + document the MCP server ([#1308](https://github.com/andymai/brepjs/issues/1308)) ([de4272c](https://github.com/andymai/brepjs/commit/de4272c9196f70baec4ff762a33636fccef4c012))
- **brepjs-verify:** burn bbox dimensions into agent snapshots ([#1280](https://github.com/andymai/brepjs/issues/1280)) ([25b6b8d](https://github.com/andymai/brepjs/commit/25b6b8df68909a41eaef5307519a29a8a05ccc00))
- **verify:** add center of mass to the verify report ([#1288](https://github.com/andymai/brepjs/issues/1288)) ([5738600](https://github.com/andymai/brepjs/commit/5738600e31f56c00d928d62e32ab9d5e8220b377))
- **verify:** add export_part MCP tool and sandbox export ([#1316](https://github.com/andymai/brepjs/issues/1316)) ([8a52f90](https://github.com/andymai/brepjs/commit/8a52f90c5b3d76c8bf6ef50a36c6977833af59bb))
- **verify:** add JSONL run-record provenance for sandbox runs ([#1309](https://github.com/andymai/brepjs/issues/1309)) ([6bda9b6](https://github.com/andymai/brepjs/commit/6bda9b630b8e4edf6eb860002c58b3e36cf1bfd4))
- **verify:** add manifold flag to the topology channel ([#1291](https://github.com/andymai/brepjs/issues/1291)) ([5ea5bb4](https://github.com/andymai/brepjs/commit/5ea5bb4db5bc8539f2773752e1c42770c91b5e0d))
- **verify:** add MCP server with run_program tool (stdio) ([#1300](https://github.com/andymai/brepjs/issues/1300)) ([e3c2c9e](https://github.com/andymai/brepjs/commit/e3c2c9e678dd719608cea8b6ee38101de9775e5d))
- **verify:** add topology counts to the verify report ([#1285](https://github.com/andymai/brepjs/issues/1285)) ([17a0eed](https://github.com/andymai/brepjs/commit/17a0eede727ac29007591cb0249274a35896facb))
- **verify:** sandbox executor — run agent code in an isolated child process ([#1295](https://github.com/andymai/brepjs/issues/1295)) ([8b72aa2](https://github.com/andymai/brepjs/commit/8b72aa2e272a58aa6d3886b8304eeaefb1a09b2e))
- **verify:** validate each body of multi-solid assemblies ([#1293](https://github.com/andymai/brepjs/issues/1293)) ([deb682f](https://github.com/andymai/brepjs/commit/deb682f1104179f261f232be7d94ceb154985328))
- **viewer:** click-to-inspect face picking in verify --serve ([#1278](https://github.com/andymai/brepjs/issues/1278)) ([735dc04](https://github.com/andymai/brepjs/commit/735dc0401143ff47046a79e6fb7bac53cf00a91e))
- **viewer:** measurements info panel in verify --serve ([#1277](https://github.com/andymai/brepjs/issues/1277)) ([c1ccf1d](https://github.com/andymai/brepjs/commit/c1ccf1d7c50ab43dc0444468f92fcf9365fda9da))
- **viewer:** orthographic/perspective projection toggle ([#1281](https://github.com/andymai/brepjs/issues/1281)) ([96673e4](https://github.com/andymai/brepjs/commit/96673e45e1ee316f9d26e52c995b4daba691e8b0))
- **viewer:** section/clipping plane in verify --serve ([#1279](https://github.com/andymai/brepjs/issues/1279)) ([cc0d00b](https://github.com/andymai/brepjs/commit/cc0d00b7a6296cc698fce1ae42b7503e6d47c032))
- **viewer:** shared ViewerControls toolbar; interactive verify --serve ([#1275](https://github.com/andymai/brepjs/issues/1275)) ([139ae15](https://github.com/andymai/brepjs/commit/139ae15a29d8a7ad5e520ba21d6dc9788242c089))

## [0.7.1](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.7.0...brepjs-verify-v0.7.1) (2026-06-13)

### Bug Fixes

- **brepjs-verify:** repair preview viewer + GLB Y-up/materials fidelity ([#1271](https://github.com/andymai/brepjs/issues/1271)) ([2823d21](https://github.com/andymai/brepjs/commit/2823d212e2fc5f79e785911ec2b9f3320bdfdbbf))

## [0.7.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.5.0...brepjs-verify-v0.7.0) (2026-06-10)

### Bug Fixes

- **brepjs-verify:** point skills entry at ./skill directory, not SKILL.md ([#1270](https://github.com/andymai/brepjs/issues/1270)) ([9413a57](https://github.com/andymai/brepjs/commit/9413a57d8c2cac943371e75bcbaf11b3fdd9a657))

## 0.6.0 (2026-06-09)

This release has no new entries.

## [0.5.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.4.0...brepjs-verify-v0.5.0) (2026-06-08)

This release has no new entries.

## [0.4.0](https://github.com/andymai/brepjs/compare/brepjs-verify-v0.3.0...brepjs-verify-v0.4.0) (2026-06-04)

### Features

- **brepjs-verify:** eval-driven skill, hint, and reference improvements ([#1219](https://github.com/andymai/brepjs/issues/1219)) ([1a9b80f](https://github.com/andymai/brepjs/commit/1a9b80f3d3dbb44d7a8ae2f601ff305b70534efe))

## [0.3.0](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.2.1...brepjs-verify-v0.3.0) (2026-06-04)

### Features

- **brepjs-verify:** live text-to-cad eval flywheel ([#1215](https://github.com/andymai/brepjs/issues/1215)) ([4e81fc4](https://github.com/andymai/brepjs/commit/4e81fc4053491ce3e08182d57d76bd649252ea3c))
- **brepjs-verify:** standalone bundled CLI + rename from brepjs-cad ([#1211](https://github.com/andymai/brepjs/issues/1211)) ([05b3799](https://github.com/andymai/brepjs/commit/05b3799a0e9ee4968d4cac92f3a2ea236e39cd35))

### Bug Fixes

- **brepjs-verify:** correct fillet/chamfer arg order in no-edges hints ([#1218](https://github.com/andymai/brepjs/issues/1218)) ([835f13a](https://github.com/andymai/brepjs/commit/835f13ac966b4264ba56a5cfc371bbbbbd1a0f01))

## [0.2.1](https://github.com/andymai/brepjs/compare/brepjs-cad-v0.2.0...brepjs-cad-v0.2.1) (2026-06-04)

### Bug Fixes

- **brepjs-cad:** load .ts parts via native type-stripping ([#1207](https://github.com/andymai/brepjs/issues/1207)) ([198078b](https://github.com/andymai/brepjs/commit/198078becf570614c0cbf61537714fc94c2de43a))

## 0.2.0 (2026-06-04)

### Features

- **brepjs-cad:** CLI subcommands + verify hints + gridfinity examples + eval harness ([#1204](https://github.com/andymai/brepjs/issues/1204)) ([4d57198](https://github.com/andymai/brepjs/commit/4d5719874b5f5e685a4f909fd2d2363c0331770b))
- **brepjs-cad:** rename from brepjs-agent + make npm-publishable (publish held) ([#1201](https://github.com/andymai/brepjs/issues/1201)) ([630bbba](https://github.com/andymai/brepjs/commit/630bbbab4885604bd4d5fb2148584a6572c8d99c))

### Bug Fixes

- **brepjs-cad:** run CLI via bin symlink + quality pass ([#1206](https://github.com/andymai/brepjs/issues/1206)) ([ac5b1fe](https://github.com/andymai/brepjs/commit/ac5b1feee3c5b424c37716ca06c397f7898838f1))
- **opencascade:** prevent LTO stripping of custom bindings ([#666](https://github.com/andymai/brepjs/issues/666)) ([977dd75](https://github.com/andymai/brepjs/commit/977dd757e162d6fa47152b14aa31bac4edd9ae82))
