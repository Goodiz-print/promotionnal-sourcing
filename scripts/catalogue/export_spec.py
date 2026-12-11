#!/usr/bin/env python3
"""Exporte les classeurs de spécification du catalogue en instantanés JSON.

Un fichier `.xlsx` est une archive zip de XML : la bibliothèque standard suffit,
aucune dépendance n'est installée. Le script se lance à la main, hors CI et hors
build, quand un classeur change :

    python3 scripts/catalogue/export_spec.py

Il relit `database/data/catalogue/spec/source/*.xlsx` et réécrit
`database/data/catalogue/spec/*.json`. L'application et ses tests ne lisent que
ces JSON. Chaque ligne d'une feuille donne une entrée, fidèle au classeur : les
libellés ne sont ni découpés ni corrigés ici (c'est le rôle de
`shared/helpers/catalogue_spec.ts`).
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
NS = {"m": MAIN_NS}

SPEC_DIR = Path(__file__).resolve().parents[2] / "database" / "data" / "catalogue" / "spec"

# Feuilles exportées : (classeur, feuille, ligne d'en-têtes, fichier de sortie).
# Les listes fermées (couleurs, matières…) sont identiques dans les deux
# classeurs : elles sont lues dans celui des filtres, l'égalité est vérifiée.
FILTERS_BOOK = "Filtres_par_categorie.xlsx"
FIELDS_BOOK = "Caracteristiques_produit_attendues.xlsx"
EXPORTS = [
    (FILTERS_BOOK, "Filtres communs", 4, "common_filters.json"),
    (FILTERS_BOOK, "Filtres par catégorie", 4, "category_filters.json"),
    (FILTERS_BOOK, "Couleurs N1", 4, "color_families.json"),
    (FILTERS_BOOK, "Couleurs N2", 4, "color_shades.json"),
    (FILTERS_BOOK, "Matières", 4, "materials.json"),
    (FILTERS_BOOK, "Techniques de marquage", 3, "marking_techniques.json"),
    (FILTERS_BOOK, "Certifications", 3, "certifications.json"),
    (FIELDS_BOOK, "Champs communs", 4, "common_fields.json"),
    (FIELDS_BOOK, "Champs par catégorie", 4, "category_fields.json"),
]
SHARED_SHEETS = [
    ("Couleurs N1", 4),
    ("Couleurs N2", 4),
    ("Matières", 4),
    ("Techniques de marquage", 3),
    ("Certifications", 3),
]


def column_index(reference: str) -> int:
    """Rang (base 0) de la colonne d'une référence de cellule (`C12` -> 2)."""
    letters = re.match(r"[A-Z]+", reference).group(0)
    index = 0
    for letter in letters:
        index = index * 26 + (ord(letter) - ord("A") + 1)
    return index - 1


def text_of(node: ElementTree.Element) -> str:
    """Texte d'un nœud de chaîne : `<t>` simple ou morceaux de texte riche `<r><t>`."""
    parts = []
    for child in node.iter():
        if child.tag == f"{{{MAIN_NS}}}t":
            parts.append(child.text or "")
        elif child.tag == f"{{{MAIN_NS}}}rPh":
            # Lecture phonétique : hors du texte affiché.
            for hidden in child.iter(f"{{{MAIN_NS}}}t"):
                hidden.text = ""
    return "".join(parts)


def shared_strings(archive: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in archive.namelist():
        return []
    root = ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))
    return [text_of(item) for item in root.findall("m:si", NS)]


def sheet_paths(archive: zipfile.ZipFile) -> dict[str, str]:
    """Nom de feuille -> chemin de son XML dans l'archive."""
    workbook = ElementTree.fromstring(archive.read("xl/workbook.xml"))
    rels = ElementTree.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
    targets = {
        rel.get("Id"): rel.get("Target")
        for rel in rels.findall(f"{{{PKG_REL_NS}}}Relationship")
    }
    paths = {}
    for sheet in workbook.findall("m:sheets/m:sheet", NS):
        target = targets[sheet.get(f"{{{REL_NS}}}id")]
        paths[sheet.get("name")] = target.lstrip("/") if target.startswith("/") else f"xl/{target}"
    return paths


def number(raw: str) -> int | float:
    value = float(raw)
    return int(value) if value.is_integer() else value


def cell_value(cell: ElementTree.Element, strings: list[str]):
    """Valeur d'une cellule : texte, nombre, booléen ; `None` si elle est vide."""
    kind = cell.get("t")
    if kind == "inlineStr":
        inline = cell.find("m:is", NS)
        return text_of(inline) if inline is not None else None
    raw = cell.find("m:v", NS)
    if raw is None or raw.text is None:
        return None
    if kind == "s":
        return strings[int(raw.text)]
    if kind == "b":
        return raw.text == "1"
    if kind in ("str", "e"):
        return raw.text
    return number(raw.text)


def clean(value):
    """Texte débarrassé de ses blancs de bord ; une chaîne vide devient `None`."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def read_sheet(archive: zipfile.ZipFile, path: str, strings: list[str]) -> dict[int, list]:
    """Lignes d'une feuille : numéro de ligne (base 1) -> cellules par rang de colonne."""
    root = ElementTree.fromstring(archive.read(path))
    rows = {}
    for row in root.findall("m:sheetData/m:row", NS):
        cells = {}
        for cell in row.findall("m:c", NS):
            value = clean(cell_value(cell, strings))
            if value is not None:
                cells[column_index(cell.get("r"))] = value
        if cells:
            rows[int(row.get("r"))] = [cells.get(i) for i in range(max(cells) + 1)]
    return rows


def read_workbook(path: Path) -> dict[str, dict[int, list]]:
    """Toutes les feuilles d'un classeur, par nom."""
    with zipfile.ZipFile(path) as archive:
        strings = shared_strings(archive)
        return {
            name: read_sheet(archive, sheet_path, strings)
            for name, sheet_path in sheet_paths(archive).items()
        }


def table(rows: dict[int, list], header_row: int) -> list[dict]:
    """Entrées d'une feuille : une par ligne non vide sous la ligne d'en-têtes.

    Chaque entrée porte son numéro de ligne (`row`) puis une clé par en-tête,
    dans l'ordre des colonnes ; une cellule vide vaut `None`.
    """
    headers = [str(cell) if cell is not None else None for cell in rows[header_row]]
    entries = []
    for number_, cells in sorted(rows.items()):
        if number_ <= header_row:
            continue
        entry = {"row": number_}
        for index, header in enumerate(headers):
            if header is not None:
                entry[header] = cells[index] if index < len(cells) else None
        entries.append(entry)
    return entries


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def snapshot(book: Path, sheet: str, header_row: int, sheets: dict[str, dict[int, list]]) -> dict:
    return {
        "source": {"workbook": book.name, "sha256": sha256(book), "sheet": sheet},
        "rows": table(sheets[sheet], header_row),
    }


def export(source_dir: Path, output_dir: Path) -> list[str]:
    """Écrit les instantanés ; renvoie les avertissements (listes divergentes)."""
    books = {name: read_workbook(source_dir / name) for name in (FILTERS_BOOK, FIELDS_BOOK)}
    for book, sheet, header_row, filename in EXPORTS:
        content = snapshot(source_dir / book, sheet, header_row, books[book])
        text = json.dumps(content, ensure_ascii=False, indent=2) + "\n"
        (output_dir / filename).write_text(text, encoding="utf-8")
    return [
        f"La feuille « {sheet} » diffère entre les deux classeurs."
        for sheet, header_row in SHARED_SHEETS
        if table(books[FILTERS_BOOK][sheet], header_row) != table(books[FIELDS_BOOK][sheet], header_row)
    ]


def main() -> int:
    warnings = export(SPEC_DIR / "source", SPEC_DIR)
    for warning in warnings:
        print(f"ATTENTION : {warning}", file=sys.stderr)
    print(f"{len(EXPORTS)} instantanés écrits dans {SPEC_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
