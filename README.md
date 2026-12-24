# DiabStep AI

A mobile app that checks photos of the foot for visual signs of diabetic foot ulcers.

> **Not a diagnostic tool.** Results are for awareness only and do not replace a doctor.

## Stack

- **App:** React Native (Expo) + TypeScript
- **Server:** Python + FastAPI + ONNX Runtime
- **Model:** EfficientNetB0 (TensorFlow/Keras), trained on Google Colab and exported to ONNX

## Model

Binary classifier (ulcer vs. healthy skin). Input: RGB image, 224×224. Output: probability of ulcer, mapped to three results:

| Result | Probability |
|---|---|
| No visible signs | below 0.19 |
| Inconclusive | 0.19 to 0.74 |
| Needs attention | 0.74 and above |

5-fold cross-validation on 3,342 images:

| Metric | Score |
|---|---|
| Sensitivity | 97.3% ± 1.1 |
| Specificity | 98.2% ± 0.9 |
| Precision | 98.3% ± 0.9 |
| F1 | 97.8% ± 0.5 |
| AUC | 99.8% ± 0.1 |

These are results on research datasets, not clinical results.

Model files (`.onnx`, `.keras`) are not stored in git. They are published in **Releases**.

## Data sources

**Kaggle DFU** ([laithjj/diabetic-foot-ulcer-dfu](https://www.kaggle.com/datasets/laithjj/diabetic-foot-ulcer-dfu)):

1. Alzubaidi, L., Fadhel, M. A., Oleiwi, S. R., Al-Shamma, O., & Zhang, J. (2020). DFU_QUTNet: diabetic foot ulcer classification using novel deep convolutional neural network. *Multimedia Tools and Applications*, 79(21), 15655–15677.
2. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., & Duan, Y. (2021). Robust application of new deep learning tools: an experimental study in medical imaging. *Multimedia Tools and Applications*, 1–29.
3. Alzubaidi, L., Fadhel, M. A., Al-Shamma, O., Zhang, J., Santamaría, J., Duan, Y., & Oleiwi, S. R. (2020). Towards a better understanding of transfer learning for medical imaging: a case study. *Applied Sciences*, 10(13), 4523.

**FUSeg: Foot Ulcer Segmentation Challenge** ([uwm-bigdata/wound-segmentation](https://github.com/uwm-bigdata/wound-segmentation)):

4. Wang, C., Anisuzzaman, D. M., Williamson, V., et al. (2020). Fully automatic wound segmentation with deep convolutional neural networks. *Scientific Reports*, 10, 21897. https://doi.org/10.1038/s41598-020-78799-w
5. FUSeg: The Foot Ulcer Segmentation Challenge. *Information* (2024), 15(3), 140. https://doi.org/10.3390/info15030140
