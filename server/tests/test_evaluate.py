import csv

from PIL import Image

from scripts.evaluate import main


def save(folder, name, color, size=(320, 240)):
    folder.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", size, color).save(folder / name)


def test_reports_zones_per_folder(model_dir, tmp_path, capsys):
    dark, bright = tmp_path / "dark", tmp_path / "bright"
    save(dark, "a.jpg", (0, 0, 0))
    save(dark, "b.png", (10, 10, 10))
    save(bright, "c.jpg", (255, 255, 255))
    (bright / "notes.txt").write_text("ignored")
    (bright / "broken.jpg").write_bytes(b"not an image")

    out_csv = tmp_path / "out.csv"
    assert main([str(dark), str(bright), "--model-dir", str(model_dir), "--csv", str(out_csv)]) == 0

    table = capsys.readouterr().out
    assert "dark | 2 | 2 (100%) | 0 (0%) | 0 (0%)" in table
    assert "bright | 1 | 0 (0%) | 0 (0%) | 1 (100%)" in table
    assert "skipped 1 unreadable" in table

    rows = list(csv.DictReader(out_csv.open(encoding="utf-8")))
    assert {r["zone"] for r in rows} == {"no_signs", "attention"}
    assert len(rows) == 3


def test_stability_flags_borderline_images(model_dir, tmp_path, capsys):
    # Fake model p = mean/255. Gray 48 -> p≈0.19, right on t_low, so
    # brightness changes push it across the boundary; black never moves.
    edge, solid = tmp_path / "edge", tmp_path / "solid"
    save(edge, "x.jpg", (48, 48, 48))
    save(solid, "y.jpg", (0, 0, 0))

    main([str(edge), str(solid), "--model-dir", str(model_dir), "--stability", "12"])
    table = capsys.readouterr().out
    lines = {line.split(" | ")[0]: line.split(" | ") for line in table.splitlines() if " | " in line}
    assert float(lines["edge"][-2].rstrip("%")) > 0
    assert lines["solid"][-2] == "0.0%"


def test_tta_and_limit(model_dir, tmp_path, capsys):
    many = tmp_path / "many"
    for i in range(5):
        save(many, f"{i}.jpg", (255, 255, 255))
    main([str(many), "--model-dir", str(model_dir), "--tta", "--limit", "3"])
    out = capsys.readouterr().out
    assert "tta=on" in out
    assert "many | 3 | 0 (0%) | 0 (0%) | 3 (100%)" in out
