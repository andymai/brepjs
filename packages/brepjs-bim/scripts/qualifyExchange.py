"""Independently qualify fresh generator output. A missing input or required check fails the run."""

import argparse
import base64
import hashlib
import json
import re
import subprocess
import sys
from collections import Counter
from importlib.metadata import version
from pathlib import Path

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.simple_spf
import ifcopenshell.util.unit
import ifcopenshell.validate
import ifctester
import numpy as np
from ifcopenshell.util import element, placement, shape


def require(condition, message):
    if not condition:
        raise ValueError(message)


def file_hash(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def schema_errors(model):
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, logger, express_rules=True)
    return [s["message"] for s in logger.statements]


def references(product):
    result = []
    for rel in product.HasAssociations:
        if not rel.is_a("IfcRelAssociatesClassification"):
            continue
        ref = rel.RelatingClassification
        chain = []
        while ref.is_a("IfcClassificationReference"):
            chain.append((ref.Identification, ref.Name, ref.Location))
            ref = ref.ReferencedSource
        result.append(
            (
                ref.Name,
                ref.Edition,
                ref.Source,
                ref.EditionDate,
                getattr(ref, "Specification", getattr(ref, "Location", None)),
                chain,
            )
        )
    return sorted(result)


def check_finish(product, expected):
    prop = element.get_psets(product, should_inherit=False, verbose=True)[
        "ExchangeProperties"
    ]["Finish"]
    require(
        (prop["class"], prop["value_type"], prop["value"])
        == ("IfcPropertySingleValue", "IfcLabel", expected),
        f"wrong Finish type or value on {product}",
    )


def check_classifications(product, editions):
    expected = [
        (
            "Fixture classification",
            year,
            "Example publisher",
            year + "-01-01",
            "https://example.org/class/" + year,
            [
                ("B.1", "Panel", "https://example.org/class/" + year + "/B.1"),
                ("B", "Equipment", None),
            ],
        )
        for year in editions
    ]
    require(
        references(product) == expected,
        f"classification scope or chain differs for {product}",
    )


def check_semantics(model, manifest):
    rows = manifest["rows"]
    release = "IFC4X3_ADD2" if manifest["schema"] == "IFC4X3" else "IFC4"
    require(
        model.schema_identifier == release,
        f"expected {release}, got {model.schema_identifier}",
    )
    openings = {p.GlobalId for p in model.by_type("IfcOpeningElement")}
    require(
        openings == {r["opening"] for r in rows if "opening" in r},
        "unexpected openings",
    )
    expected_count = 100 if manifest["name"] == "members" else 6
    require(len(rows) == expected_count, "wrong number of authored subjects")
    physical = {
        p.GlobalId
        for p in model.by_type("IfcElement")
        if not p.is_a("IfcOpeningElement")
    }
    require(physical == {r["guid"] for r in rows}, "emitted physical identities differ")
    require(
        len(model.by_type("IfcTypeObject")) == (2 if expected_count == 100 else 3),
        "unexpected type count",
    )
    require(len(model.by_type("Ifc" + manifest["kind"])) == 1, "wrong facility")
    for row in rows:
        p = model.by_guid(row["guid"])
        require(p.is_a().upper() == "IFC" + row["category"], f"wrong class for {p}")
        t = element.get_type(p)
        require(
            (t.GlobalId if t else None) == row.get("type"),
            f"wrong type membership for {p}",
        )
        if t:
            check_finish(t, "Factory finish")
            check_classifications(t, ["2024", "2025"])
        if row.get("finish"):
            check_finish(p, row["finish"])
        check_classifications(p, row.get("editions", []))
        if row.get("role"):
            require(
                element.get_predefined_type(p) == row["role"], "wrong effective role"
            )
            require(
                p.PredefinedType is None and t.PredefinedType == row["role"],
                "role assigned at wrong scope",
            )
        if row.get("tag"):
            require(
                (p.Name, p.Tag) == (row["tag"], row["tag"]), "wrong occurrence metadata"
            )
        if row.get("editions"):
            require(p.Description == "Delivery sample", "missing description")
        if row.get("material"):
            require(element.get_material(p).Name == row["material"], "wrong material")
        require(
            p.ObjectPlacement.PlacementRelTo
            == model.by_guid(row["placementParent"]).ObjectPlacement,
            "wrong placement parent",
        )
        require(
            [r.RelatingStructure.GlobalId for r in p.ContainedInStructure]
            == [row["container"]],
            "wrong container",
        )
        if row.get("opening"):
            opening = model.by_guid(row["opening"])
            require(
                [r.RelatedOpeningElement for r in p.HasOpenings] == [opening],
                "wrong roof void",
            )
            require(
                opening.ObjectPlacement.PlacementRelTo == p.ObjectPlacement,
                "wrong void frame",
            )
            require(
                all(
                    r.RepresentationIdentifier == "Reference"
                    for r in opening.Representation.Representations
                ),
                "void would recut host",
            )
        reps = [
            r
            for r in p.Representation.Representations
            if r.RepresentationIdentifier == "Body"
        ]
        require(
            len(reps) == 1 and len(reps[0].Items) == row["count"], "Body items differ"
        )
        for item in reps[0].Items:
            styles = [s for link in item.StyledByItem for s in link.Styles]
            if row.get("styled"):
                require(
                    len(styles) == 1 and styles[0].Name == "Safety orange",
                    "wrong item appearance",
                )
                rendering = styles[0].Styles[0]
                np.testing.assert_allclose(
                    [
                        rendering.SurfaceColour.Red,
                        rendering.SurfaceColour.Green,
                        rendering.SurfaceColour.Blue,
                        rendering.Transparency,
                    ],
                    [1, 0.4, 0, 0.1],
                )
            else:
                require(not styles, "unexpected item appearance")
    return {"subjects": len(rows), "types": len(model.by_type("IfcTypeObject"))}


def world_matrix(product, unit_to_mm, expected):
    matrix = placement.get_local_placement(product.ObjectPlacement)
    matrix[:3, 3] *= unit_to_mm
    np.testing.assert_allclose(
        matrix, np.reshape(expected, (4, 4), order="F"), atol=1e-5, rtol=0
    )
    return matrix


def check_geometry(model, rows):
    unit_to_mm = ifcopenshell.util.unit.calculate_unit_scale(model) * 1000
    settings = ifcopenshell.geom.settings()
    for row in rows:
        p = model.by_guid(row["guid"])
        instance = ifcopenshell.geom.create_shape(settings, p)
        mesh = instance.geometry
        local = (
            shape.get_vertices(mesh) * 1000
        )  # IfcOpenShell geometry uses SI by default.
        matrix = world_matrix(p, unit_to_mm, row["matrix"])
        if "opening" in row:
            world_matrix(model.by_guid(row["opening"]), unit_to_mm, row["openingMatrix"])
        world = local @ matrix[:3, :3].T + matrix[:3, 3]
        np.testing.assert_allclose(
            np.r_[world.min(axis=0), world.max(axis=0)],
            row["bounds"],
            atol=0.02,
            rtol=0,
        )
        np.testing.assert_allclose(
            shape.get_volume(mesh) * 1e9, row["volume"], atol=0.05, rtol=1e-6
        )
        # Every undirected triangle edge in the welded fixture occurs twice.
        edges = Counter(
            tuple(sorted((a, b)))
            for (i, j, k) in shape.get_faces(mesh)
            for a, b in [(i, j), (j, k), (k, i)]
        )
        require(
            edges and set(edges.values()) == {2}, f"open or non-manifold mesh on {p}"
        )
        if "itemBoxes" in row:
            faces = shape.get_faces(mesh)
            owners = shape.get_faces_representation_item_ids(mesh)
            rep = next(
                r
                for r in p.Representation.Representations
                if r.RepresentationIdentifier == "Body"
            )
            for item, box in zip(rep.Items, row["itemBoxes"], strict=True):
                points = local[faces[owners == item.id()].flatten()]
                np.testing.assert_allclose(
                    np.r_[points.min(axis=0), points.max(axis=0)],
                    box,
                    atol=0.02,
                    rtol=0,
                )
        for point in row.get("localSamples", []):
            require(
                np.linalg.norm(local - np.array(point), axis=1).min() <= 0.02,
                f"missing sampled surface vertex {point} on {p}",
            )
    return {
        "closedProducts": len(rows),
        "boundsAndSurfaceToleranceMm": 0.02,
        "volumeAbsoluteMm3": 0.05,
        "volumeRelative": 1e-6,
    }


def check_ids(model, path, count):
    ids = ifctester.open(str(path), validate=True)
    ids.validate(model)
    require(len(ids.specifications) == 1, "expected one project IDS specification")
    spec = ids.specifications[0]
    require(
        len(spec.applicable_entities) == count and spec.status is True,
        "project IDS scope or requirements failed",
    )
    return {"sha256": file_hash(path), "members": count}


def check_negatives(model, manifest, path):
    # Mutate meaning with the same counts, independently of the JS read model.
    first = model.by_guid(manifest["rows"][0]["guid"])
    prop = next(
        p
        for rel in first.IsDefinedBy
        if rel.is_a("IfcRelDefinesByProperties")
        and rel.RelatingPropertyDefinition.Name == "ExchangeProperties"
        for p in rel.RelatingPropertyDefinition.HasProperties
    )
    rel = first.IsTypedBy[0]
    classification_rel = next(
        r
        for r in rel.RelatingType.HasAssociations
        if r.is_a("IfcRelAssociatesClassification")
    )
    ref = classification_rel.RelatingClassification
    system = ref
    while system.is_a("IfcClassificationReference"):
        system = system.ReferencedSource
    other = next(t for t in model.by_type("IfcTypeObject") if t != rel.RelatingType)
    for obj, attr, changed in [
        (prop, "NominalValue", model.create_entity("IfcLabel", "wrong")),
        (
            prop,
            "NominalValue",
            model.create_entity("IfcText", prop.NominalValue.wrappedValue),
        ),
        (system, "Name", "Another classification system"),
        (ref, "Name", "Wrong reference name"),
        (ref, "Identification", "wrong"),
        (
            classification_rel,
            "RelatedObjects",
            (*classification_rel.RelatedObjects, first),
        ),
        (rel, "RelatingType", other),
        (rel.RelatingType, "PredefinedType", "POST"),
    ]:
        old = getattr(obj, attr)
        setattr(obj, attr, changed)
        try:
            check_semantics(model, manifest)
        except (ValueError, AssertionError, KeyError):
            pass
        else:
            raise ValueError(f"semantic comparison accepted modified {attr}")
        finally:
            setattr(obj, attr, old)
    raw = path.read_text()
    bad_enum = raw.replace(".BRACE.", ".NOT_A_MEMBER_ROLE.", 1)
    require(bad_enum != raw, "missing enum mutation subject")
    malformed = ifcopenshell.file.from_string(bad_enum)
    require(schema_errors(malformed), "EXPRESS accepted unknown type role")
    # A membership must point to a type. A raw syntactically valid endpoint checks the SELECT.
    rel_text = str(rel)
    bad_rel = re.sub(r"#\d+\)$", f"#{first.id()})", rel_text)
    require(bad_rel != rel_text, "missing relationship mutation subject")
    prefix = re.compile(r"^#" + str(rel.id()) + r"\s*=.*?;", re.MULTILINE)
    changed, n = prefix.subn(lambda _: bad_rel + ";", raw, count=1)
    require(
        n == 1 and schema_errors(ifcopenshell.file.from_string(changed)),
        "EXPRESS accepted illegal type endpoint",
    )
    bad_syntax = raw.replace("ISO-10303-21;", "ISO-10303-21?", 1)
    try:
        from ifcopenshell.simple_spf.parser.parse import parse

        parse(filecontent=bad_syntax)
    except Exception as exc:
        if isinstance(exc, TypeError):
            raise
    else:
        raise ValueError("STEP parser accepted malformed opening delimiter")
    return [
        "property value",
        "property measure type with identical value",
        "classification system name",
        "classification reference name",
        "unexpected occurrence classification",
        "classification code",
        "type membership",
        "valid but incorrect predefined type",
        "unknown enum",
        "illegal endpoint",
        "invalid STEP delimiter",
    ]


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("directory", type=Path)
    args.add_argument("fixture", choices=("bridge", "building", "members"))
    args.add_argument(
        "--rules",
        type=Path,
        required=True,
        help="Directory prepared by setupGherkinRunner.sh",
    )
    opts = args.parse_args()
    out = opts.directory
    path = out / (opts.fixture + ".ifc")
    manifest = json.loads(path.with_suffix(".json").read_text())
    model = ifcopenshell.open(str(path))
    package = json.loads((out / "packed-bim.json").read_text())
    receipt = {
        "commit": subprocess.check_output(["git", "-C", str(Path(__file__).parent), "rev-parse", "HEAD"], text=True).strip(),
        "fixture": opts.fixture,
        "generator": "generateExchangeFixtures.mjs",
        "sha256": file_hash(path),
        "schema": model.schema_identifier,
        "versions": {k: version(k) for k in ["ifcopenshell", "ifctester", "lark"]},
        "artifact": package["tarball"],
        "integrity": package["integrity"],
        "format": "cjs" if opts.fixture == "building" else "esm",
        "generatorSha256": file_hash(
            Path(__file__).with_name("generateExchangeFixtures.mjs")
        ),
        "validatorCommand": sys.argv,
        "checks": {},
    }
    checks = receipt["checks"]

    def run(label, fn):
        try:
            checks[label] = {"status": "pass", "result": fn()}
        except Exception as error:  # noqa: BLE001 - record validator failures and run the other checks
            checks[label] = {"status": "fail", "error": str(error)}
        print(label, checks[label]["status"], flush=True)

    def public_read():
        source = json.loads(path.with_suffix(".read.json").read_text())
        digest = hashlib.sha512((out / package["tarball"]).read_bytes()).digest()
        integrity = "sha512-" + base64.b64encode(digest).decode()
        require(source["integrity"] == receipt["integrity"] == integrity, "different BIM tarball")
        require(package["commit"] == source["commit"], "installed package has different commit")
        require(source["format"] == receipt["format"], "different module format")
        require(
            source["commit"] == receipt["commit"],
            "public read is from a different commit",
        )
        require(
            source["ifcSha256"] == receipt["sha256"], "public read used different bytes"
        )
        require(
            source["expectationsSha256"] == file_hash(path.with_suffix(".json")),
            "public read used different expectations",
        )
        require(
            source["comparedSubjects"] == len(manifest["rows"]),
            "public read subject count",
        )
        return source

    run("authored document and public IFC import", public_read)

    def express():
        issues = schema_errors(model)
        require(not issues, issues)
        return {"expressRules": True}

    def normative():
        rev = subprocess.check_output(
            ["git", "-C", str(opts.rules / "ifc-gherkin-rules"), "rev-parse", "HEAD"],
            text=True,
        ).strip()
        require(
            rev == "893f8275049b8960c3ce0c7379b4b57aefeaa8f9",
            "unexpected rule revision",
        )
        log = out / (opts.fixture + ".gherkin.log")
        with log.open("w") as stream:
            run = subprocess.run(
                [
                    str(opts.rules.resolve() / "venv/bin/python"),
                    "-m",
                    "behave",
                    "--no-color",
                    "--no-capture",
                    "--tags=-disabled",
                    "--define",
                    "input=" + str(path.resolve()),
                    "--define",
                    "max_outcomes_per_rule=0",
                ],
                check=False,
                cwd=opts.rules / "ifc-gherkin-rules",
                stdout=stream,
                stderr=subprocess.STDOUT,
            )
        # Keep the full per-rule output alongside the compact receipt.
        result = "\n".join(log.read_text().splitlines()[-12:])
        require(
            run.returncode == 0
            and re.search(r"[1-9][0-9]* scenarios passed, 0 failed", result),
            result,
        )
        require("0 undefined" in result, result)
        return {"revision": rev, "report": log.name, "summary": result.strip()}

    run("STEP syntax", lambda: (ifcopenshell.simple_spf.open(str(path)), True)[1])
    run("EXPRESS", express)
    run("semantics", lambda: check_semantics(model, manifest))
    run("geometry", lambda: check_geometry(model, manifest["rows"]))
    ids_path = Path(__file__).with_name("exchangeMembers.ids")
    run(
        "project IDS",
        lambda: check_ids(model, ids_path, 100 if opts.fixture == "members" else 2),
    )
    if opts.fixture == "members":
        run("negative controls", lambda: check_negatives(model, manifest, path))
    run("buildingSMART rule catalog", normative)
    dest = path.with_suffix(".receipt.json")
    dest.write_text(json.dumps(receipt, indent=2) + "\n")
    for label, check in checks.items():
        if check["status"] != "pass":
            print(label, check["error"], file=sys.stderr)
    return int(any(c["status"] != "pass" for c in checks.values()))


if __name__ == "__main__":
    sys.exit(main())
