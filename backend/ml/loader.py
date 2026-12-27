from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any, Optional

from PIL import Image

from backend.config import (
    CLASSIFIER_CLASSES,
    CLASSIFIER_MODEL_PATH,
    VERIFICATION_MODEL_PATH,
)

logger = logging.getLogger(__name__)


def get_model_status() -> dict[str, Any]:
    """Return honest availability status of trained PyTorch checkpoints."""
    verification_available = VERIFICATION_MODEL_PATH.is_file()
    classifier_available = CLASSIFIER_MODEL_PATH.is_file()

    if classifier_available:
        active_mode = "model_backed"
        mode_label = "Trained ResNet18 Classifier + Heuristic Segmentation Overlay"
    else:
        active_mode = "prototype_heuristic"
        mode_label = "Prototype Mode (Image-Processing Heuristic — Trained Weights Missing)"

    return {
        "active_mode": active_mode,
        "mode_label": mode_label,
        "classifier_available": classifier_available,
        "classifier_path": CLASSIFIER_MODEL_PATH.name,
        "verification_available": verification_available,
        "verification_path": VERIFICATION_MODEL_PATH.name,
        "gradcam_available": classifier_available,
        "segmentation_engine": "Adaptive Brain-Mask Intensity & Morphological Segmentation (OpenCV/SciPy)",
        "classes": CLASSIFIER_CLASSES,
        "note": (
            "All trained ResNet18 checkpoints are active."
            if (classifier_available and verification_available)
            else "Trained .pth weights are not present in the project root. The app runs in clearly labeled Prototype Mode using classical image-processing candidate segmentation without fabricating ML classification labels or confidence scores."
        ),
    }


@lru_cache(maxsize=1)
def _load_verification_bundle():
    if not VERIFICATION_MODEL_PATH.is_file():
        return None
    try:
        import torch
        import torch.nn as nn
        from torchvision import models

        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        checkpoint = torch.load(VERIFICATION_MODEL_PATH, map_location=device, weights_only=False)
        model = models.resnet18(weights=None)
        model.fc = nn.Sequential(nn.Dropout(0.4), nn.Linear(model.fc.in_features, 2))
        model.load_state_dict(checkpoint["model_state_dict"])
        model.to(device)
        model.eval()
        idx_to_class = {idx: name for name, idx in checkpoint["class_to_idx"].items()}
        return model, idx_to_class, device
    except Exception as exc:
        logger.exception("Failed to load MRI verification model: %s", exc)
        return None


@lru_cache(maxsize=1)
def _load_classifier_bundle():
    if not CLASSIFIER_MODEL_PATH.is_file():
        return None
    try:
        import torch
        from model import BrainTumorCNN

        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        checkpoint = torch.load(CLASSIFIER_MODEL_PATH, map_location=device, weights_only=False)
        model = BrainTumorCNN(num_classes=len(CLASSIFIER_CLASSES)).to(device)
        model.load_state_dict(checkpoint["model_state_dict"])
        model.eval()
        classes = checkpoint.get("classes", CLASSIFIER_CLASSES)
        return model, classes, device
    except Exception as exc:
        logger.exception("Failed to load tumour classifier model: %s", exc)
        return None


def verify_mri_pil(image: Image.Image) -> tuple[str, Optional[float]]:
    """Run pretrained MRI vs non-MRI verification model if available."""
    bundle = _load_verification_bundle()
    if bundle is None:
        return "unavailable", None

    import torch
    from torchvision import transforms

    model, idx_to_class, device = bundle
    tfm = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    tensor = tfm(image.convert("RGB")).unsqueeze(0).to(device)
    with torch.no_grad():
        probs = torch.softmax(model(tensor), dim=1)[0]
    idx = int(probs.argmax().item())
    label = str(idx_to_class.get(idx, "unknown"))
    conf = round(float(probs[idx].item() * 100.0), 2)
    status = "verified_mri" if label == "mri" else "rejected_non_mri"
    return status, conf


def classify_and_gradcam(
    image: Image.Image,
) -> Optional[tuple[str, float, dict[str, float], Image.Image]]:
    """Run the repo's ResNet18 classifier and Grad-CAM if trained checkpoint exists."""
    bundle = _load_classifier_bundle()
    if bundle is None:
        return None

    import torch
    import torch.nn.functional as F
    from torchvision import transforms
    from gradcam import GradCAM, create_gradcam_overlay

    model, classes, device = bundle
    rgb = image.convert("RGB")
    tfm = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )
    tensor = tfm(rgb).unsqueeze(0).to(device)

    with torch.no_grad():
        outputs = model(tensor)
        probs = F.softmax(outputs, dim=1)[0]
        conf, idx_t = torch.max(probs, dim=0)

    pred_idx = int(idx_t.item())
    pred_class = str(classes[pred_idx])
    pred_conf = round(float(conf.item() * 100.0), 2)
    prob_map = {str(classes[i]): round(float(probs[i].item() * 100.0), 2) for i in range(len(classes))}

    gradcam = GradCAM(model, model.backbone.layer4[-1])
    try:
        heatmap = gradcam.generate(tensor, pred_idx)
        overlay = create_gradcam_overlay(rgb.resize((512, 512)), heatmap)
    finally:
        gradcam.remove_hooks()

    return pred_class, pred_conf, prob_map, overlay
