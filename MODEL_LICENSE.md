# Model license

The source code in this repository is under the [Apache License 2.0](LICENSE). The **trained model files are not**.

The trained model files are `diabstep_model.onnx`, `diabstep_model.keras` and `thresholds.json`, published under [Releases](https://github.com/2ve2/diabetic/releases). © 2026 Abdulrahman Matouk. They are licensed under **[Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/)**.

- **Allowed:** research, education and personal use; sharing and adapting the model with attribution.
- **Not allowed:** commercial use.

**Attribution:** when you share or adapt the model, credit it like this:

> DiabStep AI model v4 by Abdulrahman Matouk, licensed under CC BY-NC 4.0, https://github.com/2ve2/diabetic

**Why non-commercial:** the licence was chosen to respect the most restrictive known terms of the training data. Several sources are non-commercial or academic-use only, and some publish no licence at all.

**Check the data terms yourself:** this file is a summary, not legal advice, and comes with no warranty. Before you use the model, check each dataset's own terms (below). For example, SCIN forbids any attempt to re-identify the people in its images.

**Not a medical device.** The model reports visual signs only. It has not been clinically validated and must not be used to diagnose or treat anyone.

The name "DiabStep AI" is not licensed with the model or the code. See [`NOTICE`](NOTICE).

## Training data (model v4)

| Source | Trained as | Terms |
|---|---|---|
| [Kaggle DFU](https://www.kaggle.com/datasets/laithjj/diabetic-foot-ulcer-dfu) (Alzubaidi et al.) | ulcer, healthy skin | Licence "Unknown"; cite the authors' papers |
| [FUSeg](https://github.com/uwm-bigdata/wound-segmentation) (Wang et al.), train, validation and test images | ulcer, healthy skin crops | CC BY-NC |
| [AZH wound classification](https://github.com/uwm-bigdata/wound-classification-using-images-and-locations) (Anisuzzaman et al.) | ulcer, healthy skin, background | No licence file; cite the authors |
| [DFUTissue](https://github.com/uwm-bigdata/DFUTissueSegNet) | ulcer | No licence file; cite the authors |
| [Lower Limb and Feet Wound Image Dataset](https://data.mendeley.com/datasets/hsj38fwnvr/3), `Nomal` (healthy feet) | healthy skin | CC BY 4.0 |
| Same dataset, `wound_main` (wound images from [WSEG](https://huggingface.co/datasets/subbareddyoota/wseg_dataset)) | ulcer (any open wound) | CC BY 4.0 on Mendeley; the upstream WSEG card says CC BY-NC 4.0 |
| [SCIN](https://github.com/google-research-datasets/scin) (Google), foot skin conditions without wounds | healthy (non-ulcer) skin | SCIN Data Use License; no re-identification |
| SCIN, hands | not a foot | Same |
| [11k Hands](https://sites.google.com/view/11khands) (Afifi) | not a foot | Free for reasonable academic use |
| [COCO](https://cocodataset.org/#termsofuse) val2017 | not a foot | Images under Flickr terms; annotations CC BY 4.0 |

**Evaluation only:** [Medetec](https://www.medetec.co.uk/files/medetec-images.html) foot ulcers were held out and never trained on. They are free for education and training, keeping the copyright notice. About 30% of SCIN cases were also held out.

Per-dataset counts, licence quotes and overlap notes are in [`docs/research/evaluation-datasets.md`](docs/research/evaluation-datasets.md).

## Citations

**Kaggle DFU** ([laithjj/diabetic-foot-ulcer-dfu](https://www.kaggle.com/datasets/laithjj/diabetic-foot-ulcer-dfu)):

1. Alzubaidi, L., Fadhel, M. A., Oleiwi, S. R., Al-Shamma, O., & Zhang, J. (2020). DFU_QUTNet: diabetic foot ulcer classification using novel deep convolutional neural network. *Multimedia Tools and Applications*, 79(21), 15655–15677.
2. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., & Duan, Y. (2021). Robust application of new deep learning tools: an experimental study in medical imaging. *Multimedia Tools and Applications*, 1–29.
3. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., Duan, Y., & Oleiwi, S. R. (2020). Towards a better understanding of transfer learning for medical imaging: a case study. *Applied Sciences*, 10(13), 4523.

**FUSeg and AZH** (UWM BigData Lab, [uwm-bigdata](https://github.com/uwm-bigdata)):

4. Wang, C., Anisuzzaman, D. M., Williamson, V., et al. (2020). Fully automatic wound segmentation with deep convolutional neural networks. *Scientific Reports*, 10, 21897. https://doi.org/10.1038/s41598-020-78799-w
5. FUSeg: The Foot Ulcer Segmentation Challenge. *Information* (2024), 15(3), 140. https://doi.org/10.3390/info15030140
6. Anisuzzaman, D. M., et al. (2022). Multi-modal wound classification using wound image and location by deep neural network. *Scientific Reports*. https://pmc.ncbi.nlm.nih.gov/articles/PMC9681740/

**Other sources:**

7. DFUTissue: [uwm-bigdata/DFUTissueSegNet](https://github.com/uwm-bigdata/DFUTissueSegNet).
8. Lower Limb and Feet Wound Image Dataset, Mendeley Data `hsj38fwnvr` v3 (BUBT). PMC: https://pmc.ncbi.nlm.nih.gov/articles/PMC13090948/
9. SCIN: Skin Condition Image Network, Google Research. https://github.com/google-research-datasets/scin
10. Afifi, M. (2019). 11K Hands: gender recognition and biometric identification using a large dataset of hand images. *Multimedia Tools and Applications*.
11. Lin, T.-Y., et al. (2014). Microsoft COCO: Common Objects in Context. *ECCV*.
