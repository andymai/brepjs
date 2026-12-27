# Changelog

## [0.5.1](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.5.0...brepjs-sheetmetal-v0.5.1) (2026-12-27)


### Bug Fixes

* **sheetmetal:** keep panels with a large opening in a foreign unfold ([#2859](https://github.com/andymai/brepjs/issues/2859)) ([b841699](https://github.com/andymai/brepjs/commit/b8416996654410fa73c2c18df1e549469d8df193))

## [0.5.0](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.4.4...brepjs-sheetmetal-v0.5.0) (2026-11-14)


### Features

* **sheetmetal:** punch many cutouts in one cut, with true round holes ([#2684](https://github.com/andymai/brepjs/issues/2684)) ([9b685b5](https://github.com/andymai/brepjs/commit/9b685b59fc3580bc87e4753b3dc0b3398042bb8e))

## [0.4.4](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.4.3...brepjs-sheetmetal-v0.4.4) (2026-11-14)


### Bug Fixes

* **sheetmetal:** join the flat of a down flange to its bend ([#2679](https://github.com/andymai/brepjs/issues/2679)) ([f7df444](https://github.com/andymai/brepjs/commit/f7df4444c43432c3a9e725de920285b0183a9273))

## [0.4.3](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.4.2...brepjs-sheetmetal-v0.4.3) (2026-11-13)


### Bug Fixes

* **sheetmetal:** miterCorner trims the flange ends, not half of the part ([#2661](https://github.com/andymai/brepjs/issues/2661)) ([75f4a4a](https://github.com/andymai/brepjs/commit/75f4a4a1c5997564c7af3dee61590ac4199bf796))

## [0.4.2](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.4.1...brepjs-sheetmetal-v0.4.2) (2026-10-27)


### Bug Fixes

* **sheetmetal:** unfold bent parts from real CAD exports ([#2444](https://github.com/andymai/brepjs/issues/2444)) ([6e36139](https://github.com/andymai/brepjs/commit/6e36139bc273d892bc4fcb912fe414b80779c21b))

## [0.4.1](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.4.0...brepjs-sheetmetal-v0.4.1) (2026-10-27)


### Bug Fixes

* **sheetmetal:** pair foreign-unfold flats only across opposing faces ([#2441](https://github.com/andymai/brepjs/issues/2441)) ([e6c3ee5](https://github.com/andymai/brepjs/commit/e6c3ee58ceb22df7a32147285cd054c8fceb156c))

## [0.4.0](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.3.1...brepjs-sheetmetal-v0.4.0) (2026-10-23)


### Features

* **deps:** bump the minor-and-patch group with 17 updates ([#2406](https://github.com/andymai/brepjs/issues/2406)) ([20a73d6](https://github.com/andymai/brepjs/commit/20a73d64c84fc90f1fd42490fd356d614e91c7bc))

## [0.3.1](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.3.0...brepjs-sheetmetal-v0.3.1) (2026-08-18)


### Bug Fixes

* **sheetmetal:** drop the unused brepjs-opencascade devdep ([#2108](https://github.com/andymai/brepjs/issues/2108)) ([6240ab3](https://github.com/andymai/brepjs/commit/6240ab34e158c6058f19034e542155c5d76cedff))

## [0.3.0](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.2.0...brepjs-sheetmetal-v0.3.0) (2026-06-18)


### Features

* **playground:** example quality pass — fasteners, geometry, overlays, deep-links, UX ([#1475](https://github.com/andymai/brepjs/issues/1475)) ([9edeac6](https://github.com/andymai/brepjs/commit/9edeac65b585475ccc1143682be6e95e02b94f8f))

## [0.2.0](https://github.com/andymai/brepjs/compare/brepjs-sheetmetal-v0.1.0...brepjs-sheetmetal-v0.2.0) (2026-06-17)

### Features

- **sheetmetal:** add experimental sheet-metal domain package ([#1172](https://github.com/andymai/brepjs/issues/1172)) ([e86b73c](https://github.com/andymai/brepjs/commit/e86b73c8bb6da20b0f34f18897e5afa366994aa3))
- **sheetmetal:** bend tables with allowance/deduction lookup + interpolation ([#1193](https://github.com/andymai/brepjs/issues/1193)) ([f050a5b](https://github.com/andymai/brepjs/commit/f050a5b64019c8419e79f3ab04dac6e62392e3f4))
- **sheetmetal:** contour flanges and lofted/ruled transition flanges ([#1188](https://github.com/andymai/brepjs/issues/1188)) ([0bb6268](https://github.com/andymai/brepjs/commit/0bb62682edd0ddd37ee636c767e222ca3d206bd0))
- **sheetmetal:** corner & bend reliefs for manufacturable multi-bend parts ([#1182](https://github.com/andymai/brepjs/issues/1182)) ([7d1d407](https://github.com/andymai/brepjs/commit/7d1d407d52dc0fd1e73be086f5567c51384306a7))
- **sheetmetal:** cutouts & holes that survive fold/unfold ([#1184](https://github.com/andymai/brepjs/issues/1184)) ([18007b2](https://github.com/andymai/brepjs/commit/18007b2b95fdaaee52633da9ae3291fa5fe61858))
- **sheetmetal:** flat-pattern 2D overlay in the playground ([#1461](https://github.com/andymai/brepjs/issues/1461)) ([0324322](https://github.com/andymai/brepjs/commit/0324322df42dabb3d68e87342368fc2b416d5a9d))
- **sheetmetal:** flat-pattern→fold inverse with non-circular round-trip oracle ([#1180](https://github.com/andymai/brepjs/issues/1180)) ([ea667f4](https://github.com/andymai/brepjs/commit/ea667f4f44f6dac5523bfa9e51cd385590cacc5a))
- **sheetmetal:** foreign-solid import & unfold via numerical cylinder fitting ([#1190](https://github.com/andymai/brepjs/issues/1190)) ([65a4c2f](https://github.com/andymai/brepjs/commit/65a4c2f77a76d5fd5046a37afcb5a6dcca960349))
- **sheetmetal:** hems (closed/open/teardrop/rolled) + jogs ([#1195](https://github.com/andymai/brepjs/issues/1195)) ([ff8eba6](https://github.com/andymai/brepjs/commit/ff8eba6c27284ac3cb4cb94ae9283b85900877c6))
- **sheetmetal:** multi-bend authoring, down-bends, closed-box seams ([#1177](https://github.com/andymai/brepjs/issues/1177)) ([298d612](https://github.com/andymai/brepjs/commit/298d6123b431c7abdefc39b199c4de93a16d8e40))
- **sheetmetal:** tabs, tab-and-slot joints, louvers, dimples/embosses ([#1186](https://github.com/andymai/brepjs/issues/1186)) ([44feb8e](https://github.com/andymai/brepjs/commit/44feb8e8c5b91c5b96dae5d83d3bd454fabc4b6f))
- **sheetmetal:** true-shape (no-fit-polygon) nesting for interlocking parts ([#1198](https://github.com/andymai/brepjs/issues/1198)) ([aca93cf](https://github.com/andymai/brepjs/commit/aca93cfc84b50cc5c3aad6fc3543f7ed85827385))
