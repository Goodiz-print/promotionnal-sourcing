"""Tests de `export_spec.py` sur un classeur minimal fabriqué ici.

    python3 -m unittest discover -s scripts/catalogue -p 'test_*.py'

Lancés à la main, comme le script : ils ne font pas partie de la CI.
"""

import json
import tempfile
import unittest
import zipfile
from pathlib import Path

import export_spec

WORKBOOK_XML = """<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>{sheets}</sheets>
</workbook>"""

RELS_XML = """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">{rels}</Relationships>"""

SHEET_XML = """<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>{rows}</sheetData>
</worksheet>"""


def column_letter(index: int) -> str:
    return chr(ord("A") + index)


def cell_xml(reference: str, value, strings: list[str]) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return f'<c r="{reference}" t="b"><v>{int(value)}</v></c>'
    if isinstance(value, (int, float)):
        return f'<c r="{reference}"><v>{value}</v></c>'
    if value.startswith("inline:"):
        return f'<c r="{reference}" t="inlineStr"><is><t>{value[7:]}</t></is></c>'
    if value.startswith("error:"):
        return f'<c r="{reference}" t="e"><f>x</f><v>{value[6:]}</v></c>'
    if value not in strings:
        strings.append(value)
    return f'<c r="{reference}" t="s"><v>{strings.index(value)}</v></c>'


def sheet_xml(rows: dict[int, list], strings: list[str]) -> str:
    body = "".join(
        f'<row r="{number}">'
        + "".join(
            cell_xml(f"{column_letter(index)}{number}", value, strings)
            for index, value in enumerate(cells)
        )
        + "</row>"
        for number, cells in rows.items()
    )
    return SHEET_XML.format(rows=body)


def shared_strings_xml(strings: list[str]) -> str:
    # La deuxième chaîne est écrite en texte riche (deux morceaux), comme Excel le fait.
    items = [
        f"<si><r><t>{text[:2]}</t></r><r><t>{text[2:]}</t></r></si>" if index == 1 else f"<si><t>{text}</t></si>"
        for index, text in enumerate(strings)
    ]
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        + "".join(items)
        + "</sst>"
    )


def write_workbook(path: Path, sheets: dict[str, dict[int, list]]) -> None:
    """Écrit un `.xlsx` minimal : une feuille par entrée, chaînes partagées."""
    strings: list[str] = []
    with zipfile.ZipFile(path, "w") as archive:
        names, rels = [], []
        for index, (name, rows) in enumerate(sheets.items(), start=1):
            archive.writestr(f"xl/worksheets/sheet{index}.xml", sheet_xml(rows, strings))
            names.append(f'<sheet name="{name}" sheetId="{index}" r:id="rId{index}"/>')
            rels.append(
                f'<Relationship Id="rId{index}" Type="worksheet" Target="worksheets/sheet{index}.xml"/>'
            )
        archive.writestr("xl/workbook.xml", WORKBOOK_XML.format(sheets="".join(names)))
        archive.writestr("xl/_rels/workbook.xml.rels", RELS_XML.format(rels="".join(rels)))
        archive.writestr("xl/sharedStrings.xml", shared_strings_xml(strings))


def closed_lists(material: str = "Bois") -> dict[str, dict[int, list]]:
    return {
        "Couleurs N1": {4: ["Famille (niveau 1)", "Hex indicatif"], 5: ["Bleu", "#1F5FBF"]},
        "Couleurs N2": {4: ["Nuance (niveau 2)", "Famille (niveau 1)"], 5: ["Marine", "Bleu"]},
        "Matières": {4: ["Matière canonique (liste fermée)"], 5: [material]},
        "Techniques de marquage": {3: ["Technique canonique (liste fermée)"], 4: ["Gravure"]},
        "Certifications": {3: ["Certification / label (liste fermée)"], 4: ["GOTS"]},
    }


def filters_book(material: str = "Bois") -> dict[str, dict[int, list]]:
    return {
        "Lisez-moi": {1: ["Mode d'emploi"]},
        "Filtres communs": {4: ["Filtre", "Type"], 5: ["Catégorie", "arbre"]},
        "Filtres par catégorie": {
            1: ["Titre de la feuille"],
            4: ["Catégorie (niveau 1)", "Sous-catégorie (niveau 2)", "Ordre", "Filtre", "Statut"],
            5: ["Écriture", "Stylos", 1, "  Type d'encre  ", None],
            6: ["Écriture", "Stylos", 2.5, "inline:Stylet tactile", "error:#NAME?"],
            8: ["Boissons", "Gourdes", 1, "Contenance", True],
        },
        **closed_lists(material),
    }


def fields_book() -> dict[str, dict[int, list]]:
    return {
        "Champs communs": {4: ["Bloc", "Champ"], 5: ["Identité", "Nom"]},
        "Champs par catégorie": {
            4: ["Catégorie (niveau 1)", "Sous-catégorie (niveau 2)", "Champ"],
            5: ["Écriture", "Stylos", "Type d'encre"],
        },
        **closed_lists(),
    }


class ExportSpecTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.source = Path(self.directory.name) / "source"
        self.output = Path(self.directory.name) / "out"
        self.source.mkdir()
        self.output.mkdir()
        write_workbook(self.source / export_spec.FILTERS_BOOK, filters_book())
        write_workbook(self.source / export_spec.FIELDS_BOOK, fields_book())

    def tearDown(self):
        self.directory.cleanup()

    def snapshot(self, filename: str) -> dict:
        return json.loads((self.output / filename).read_text(encoding="utf-8"))

    def test_column_index(self):
        self.assertEqual(export_spec.column_index("A1"), 0)
        self.assertEqual(export_spec.column_index("K299"), 10)
        self.assertEqual(export_spec.column_index("AA7"), 26)

    def test_one_entry_per_row_under_the_header_row(self):
        warnings = export_spec.export(self.source, self.output)
        filters = self.snapshot("category_filters.json")

        self.assertEqual(warnings, [])
        self.assertEqual(
            list(filters["rows"][0]),
            ["row", "Catégorie (niveau 1)", "Sous-catégorie (niveau 2)", "Ordre", "Filtre", "Statut"],
        )
        # Les lignes au-dessus des en-têtes et les lignes vides sont ignorées.
        self.assertEqual([entry["row"] for entry in filters["rows"]], [5, 6, 8])

    def test_cells_are_read_faithfully(self):
        export_spec.export(self.source, self.output)
        first, second, third = self.snapshot("category_filters.json")["rows"]

        # Chaîne partagée, blancs de bord retirés, cellule vide = null.
        self.assertEqual(first["Filtre"], "Type d'encre")
        self.assertIsNone(first["Statut"])
        # Entier, décimal, chaîne en ligne, erreur de formule, booléen.
        self.assertEqual(first["Ordre"], 1)
        self.assertEqual(second["Ordre"], 2.5)
        self.assertEqual(second["Filtre"], "Stylet tactile")
        self.assertEqual(second["Statut"], "#NAME?")
        self.assertIs(third["Statut"], True)
        # Texte riche (deux morceaux) recollé.
        self.assertEqual(first["Sous-catégorie (niveau 2)"], "Stylos")

    def test_snapshot_names_its_source(self):
        export_spec.export(self.source, self.output)
        source = self.snapshot("category_fields.json")["source"]

        self.assertEqual(source["workbook"], export_spec.FIELDS_BOOK)
        self.assertEqual(source["sheet"], "Champs par catégorie")
        self.assertEqual(source["sha256"], export_spec.sha256(self.source / export_spec.FIELDS_BOOK))

    def test_every_snapshot_is_written(self):
        export_spec.export(self.source, self.output)

        written = sorted(path.name for path in self.output.glob("*.json"))
        self.assertEqual(written, sorted(filename for _, _, _, filename in export_spec.EXPORTS))

    def test_warns_when_a_closed_list_differs_between_workbooks(self):
        write_workbook(self.source / export_spec.FILTERS_BOOK, filters_book(material="Bambou"))

        warnings = export_spec.export(self.source, self.output)

        self.assertEqual(warnings, ["La feuille « Matières » diffère entre les deux classeurs."])


if __name__ == "__main__":
    unittest.main()
