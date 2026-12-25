"""Convert a percent-format script (# %% cells) into a Jupyter notebook.

    python training/build_notebook.py training/diabstep_v4.py training/DiabStep_Training_v4.ipynb

The .py file is the source of truth (reviewable diffs, runnable locally);
the .ipynb is generated for upload to Kaggle or Colab.
"""

import re
import sys
from pathlib import Path

import nbformat

CELL = re.compile(r"^# %%( \[markdown\])?\s*$", re.M)


def convert(src: str) -> nbformat.NotebookNode:
    nb = nbformat.v4.new_notebook()
    nb.metadata.update({
        "kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
        "language_info": {"name": "python"},
        "accelerator": "GPU",
    })
    parts = CELL.split(src)
    # parts = [preamble, md_flag, body, md_flag, body, ...]
    for md_flag, body in zip(parts[1::2], parts[2::2]):
        body = body.strip("\n")
        if not body:
            continue
        if md_flag:
            text = "\n".join(line[2:] if line.startswith("# ") else line.lstrip("#") for line in body.splitlines())
            nb.cells.append(nbformat.v4.new_markdown_cell(text))
        else:
            nb.cells.append(nbformat.v4.new_code_cell(body))
    # Stable cell ids, so rebuilding an unchanged script gives a byte-identical notebook (CI checks this).
    for i, cell in enumerate(nb.cells):
        cell.id = f"cell-{i:02d}"
    return nb


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:3])
    nb = convert(src.read_text(encoding="utf-8"))
    nbformat.validate(nb)
    dst.write_text(nbformat.writes(nb), encoding="utf-8")
    print(f"{dst}: {len(nb.cells)} cells")
