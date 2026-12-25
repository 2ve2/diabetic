# Tuning the photo quality check

The app rejects a photo before upload when it is too dark, too bright or blurry (`src/lib/quality.ts`). The limits live in `src/lib/quality-config.ts`. These two scripts check them against real photos.

1. `prepare.py` copies each photo through the app's pipeline (center square, 768 px JPEG 90, then 224 px PNG). With `--degrade` it also writes blurred, dark and washed-out copies, which should fail.
2. `stats.ts` measures the PNGs with the app's own TypeScript code and prints, for each set, the brightness and sharpness percentiles and the share each limit rejects.

```sh
# from the repo root, inside the dev shell
python mobile/scripts/quality/prepare.py /tmp/q --degrade --limit 300 \
  scin_feet=server/data/raw/scin/scin_feet_conditions \
  phone_feet=server/data/raw/mendeley/extracted/Nomal
cd mobile && bun scripts/quality/stats.ts /tmp/q --csv /tmp/q.csv
```

Aim for almost no rejections on real photos (look at the ones that are rejected) and most rejections on the `@blur10`, `@dark12` and `@blur6` copies. Data sources are in `docs/research/evaluation-datasets.md`.

Real photos taken with the app on a phone are the best tuning data. Photos taken in bad conditions on purpose (dim room, shaking hand, too close to focus) show where the limits should sit.
