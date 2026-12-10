import torch
import torch.nn as nn
from torchvision import models as tvm

NUM_CLASSES = 20

INPUTS = {
    "baseline_cnn": (128, 1, False),
    "mobilenet_v3_small": (224, 3, True),
    "resnet18": (224, 3, True),
}


def expected_input(name):
    if name not in INPUTS:
        raise ValueError("unknown model %r, choose from %s" % (name, list(INPUTS)))
    return INPUTS[name]


def conv_block(c_in, c_out):
    return nn.Sequential(
        nn.Conv2d(c_in, c_out, kernel_size=3, padding=1, bias=False),
        nn.BatchNorm2d(c_out),
        nn.ReLU(inplace=True),
        nn.MaxPool2d(2),
    )


class BaselineCNN(nn.Module):
    def __init__(self, num_classes=NUM_CLASSES, in_channels=1,
                 channels=(32, 64, 128), pool_size=4, hidden=256, dropout=0.3):
        super().__init__()
        blocks, c_in = [], in_channels
        for c_out in channels:
            blocks.append(conv_block(c_in, c_out))
            c_in = c_out
        self.features = nn.Sequential(*blocks)
        self.pool = nn.AdaptiveAvgPool2d(pool_size)
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(dropout),
            nn.Linear(c_in * pool_size * pool_size, hidden),
            nn.ReLU(inplace=True),
            nn.Dropout(dropout),
            nn.Linear(hidden, num_classes),
        )
        self._init_weights()

    def _init_weights(self):
        for m in self.modules():
            if isinstance(m, nn.Conv2d):
                nn.init.kaiming_normal_(m.weight, mode="fan_out", nonlinearity="relu")
            elif isinstance(m, nn.BatchNorm2d):
                nn.init.ones_(m.weight)
                nn.init.zeros_(m.bias)
            elif isinstance(m, nn.Linear):
                nn.init.normal_(m.weight, 0, 0.01)
                nn.init.zeros_(m.bias)

    def forward(self, x):
        return self.classifier(self.pool(self.features(x)))


def _mobilenet_v3_small(pretrained, num_classes):
    weights = tvm.MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
    m = tvm.mobilenet_v3_small(weights=weights)
    m.classifier[3] = nn.Linear(m.classifier[3].in_features, num_classes)
    head = m.classifier
    return m, head


def _resnet18(pretrained, num_classes):
    weights = tvm.ResNet18_Weights.IMAGENET1K_V1 if pretrained else None
    m = tvm.resnet18(weights=weights)
    m.fc = nn.Linear(m.fc.in_features, num_classes)
    return m, m.fc


_PRETRAINED_BUILDERS = {
    "mobilenet_v3_small": _mobilenet_v3_small,
    "resnet18": _resnet18,
}


def build_model(name, num_classes=NUM_CLASSES, pretrained=True,
                freeze_backbone=False, dropout=0.3):
    expected_input(name)
    if name == "baseline_cnn":
        return BaselineCNN(num_classes=num_classes, dropout=dropout)

    model, head = _PRETRAINED_BUILDERS[name](pretrained, num_classes)
    if freeze_backbone:
        for p in model.parameters():
            p.requires_grad = False
        for p in head.parameters():
            p.requires_grad = True
    return model


def freeze_bn_stats(model):
    for m in model.modules():
        if isinstance(m, nn.modules.batchnorm._BatchNorm):
            if not any(p.requires_grad for p in m.parameters()):
                m.eval()
    return model


def unfreeze(model):
    for p in model.parameters():
        p.requires_grad = True
    return model


def count_params(model):
    total = sum(p.numel() for p in model.parameters())
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    return total, trainable


def model_size_mb(model):
    n_bytes = sum(t.numel() * t.element_size()
                  for t in list(model.parameters()) + list(model.buffers()))
    return n_bytes / 1024 ** 2


if __name__ == "__main__":
    print("%-28s %-12s %12s %12s %9s  %s" % ("model", "input", "params", "trainable",
                                          "size MB", "output"))
    for name in INPUTS:
        size, ch, _ = expected_input(name)
        for freeze in ((False,) if name == "baseline_cnn" else (False, True)):
            model = build_model(name, pretrained=False, freeze_backbone=freeze).eval()
            with torch.no_grad():
                out = model(torch.zeros(2, ch, size, size))
            total, trainable = count_params(model)
            label = name + (" (frozen)" if freeze else "")
            print("%-28s %-12s %12s %12s %9.2f  %s" % (
                label, "(%d,%d,%d)" % (ch, size, size), format(total, ","),
                format(trainable, ","), model_size_mb(model), tuple(out.shape)))
