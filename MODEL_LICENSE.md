# Model license

The source code in this repository is under the [Apache License 2.0](LICENSE). The **trained model files are not**.

The trained model files are `diabstep_model.onnx`, `diabstep_model.keras` and `thresholds.json`, published under [Releases](https://github.com/2ve2/diabetic/releases). © 2026 Abdulrahman Matouk. They are licensed under **[Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/)**.

- **Allowed:** research, education and personal use; sharing and adapting the model with attribution.
- **Not allowed:** commercial use.

The licence follows from the training data. Some sources are non-commercial only, and a model cannot carry broader rights than its data.

You must also respect each dataset's own terms (below). For example, SCIN forbids any attempt to re-identify the people in its images.

**Not a medical device.** The model reports visual signs only. It has not been clinically validated and must not be used to diagnose or treat anyone.

## Training data (model v4)

| Source | Used for | Terms |
|---|---|---|
| [Kaggle DFU](https://www.kaggle.com/datasets/laithjj/diabetic-foot-ulcer-dfu) (Alzubaidi et al.) | ulcer, healthy skin | Licence "Unknown"; cite the authors' papers |
| [FUSeg](https://github.com/uwm-bigdata/wound-segmentation) (Wang et al.) | ulcer | CC BY-NC |
| [AZH wound classification](https://github.com/uwm-bigdata/wound-classification-using-images-and-locations) | ulcer, healthy skin, background | No licence file; cite the authors |
| [DFUTissue](https://github.com/uwm-bigdata/DFUTissueSegNet) | ulcer | No licence file; cite the authors |
| [Medetec](https://www.medetec.co.uk/files/medetec-images.html) | ulcer | Free for education and training, keeping the copyright notice |
| [WSEG wound images](https://huggingface.co/datasets/subbareddyoota/wseg_dataset) | ulcer | CC BY-NC 4.0 |
| [Lower Limb and Feet Wound Image Dataset, healthy feet](https://data.mendeley.com/datasets/hsj38fwnvr/3) | healthy skin | CC BY 4.0 |
| [SCIN](https://github.com/google-research-datasets/scin) (Google) | foot skin conditions, hands | SCIN Data Use License; no re-identification |
| [11k Hands](https://sites.google.com/view/11khands) (Afifi) | not a foot | Free for reasonable academic use |
| [COCO](https://cocodataset.org/#termsofuse) | not a foot | Images under Flickr terms; annotations CC BY 4.0 |

Per-dataset counts, licence quotes and overlap notes are in [`docs/research/evaluation-datasets.md`](docs/research/evaluation-datasets.md).

## Citations

**Kaggle DFU** ([laithjj/diabetic-foot-ulcer-dfu](https://www.kaggle.com/datasets/laithjj/diabetic-foot-ulcer-dfu)):

1. Alzubaidi, L., Fadhel, M. A., Oleiwi, S. R., Al-Shamma, O., & Zhang, J. (2020). DFU_QUTNet: diabetic foot ulcer classification using novel deep convolutional neural network. *Multimedia Tools and Applications*, 79(21), 15655–15677.
2. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., & Duan, Y. (2021). Robust application of new deep learning tools: an experimental study in medical imaging. *Multimedia Tools and Applications*, 1–29.
3. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., Duan, Y., & Oleiwi, S. R. (2020). Towards a better understanding of transfer learning for medical imaging: a case study. *Applied Sciences*, 10(13), 4523.

**FUSeg: Foot Ulcer Segmentation Challenge** ([uwm-bigdata/wound-segmentation](https://github.com/uwm-bigdata/wound-segmentation)):

4. Wang, C., Anisuzzaman, D. M., Williamson, V., et al. (2020). Fully automatic wound segmentation with deep convolutional neural networks. *Scientific Reports*, 10, 21897. https://doi.org/10.1038/s41598-020-78799-w
5. FUSeg: The Foot Ulcer Segmentation Challenge. *Information* (2024), 15(3), 140. https://doi.org/10.3390/info15030140
