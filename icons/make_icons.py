#!/usr/bin/env python3
"""허브 홈 화면 아이콘 생성 — 알파벳 'H' (폰트 없이 도형 경로로 직접 그림).

- 진한 남색 둥근 사각형 바탕 + 흰색 대문자 H
- 4배 슈퍼샘플링(2048px)으로 그린 뒤 LANCZOS 축소 → 작은 크기에서도 가장자리가 또렷
- any 용: 모서리 둥근 사각형(투명 모서리), H 상자 = 아이콘 한 변의 약 62~64%
- maskable 용: 모서리까지 꽉 찬 사각형(투명 없음), H 상자 = 한 변의 약 54% (안전영역 80% 원 안)
"""
from PIL import Image, ImageDraw
import os

BG = (16, 48, 107, 255)      # #10306B 진한 남색
FG = (255, 255, 255, 255)    # 흰색

OUT = os.path.dirname(os.path.abspath(__file__))
SS = 4  # supersample factor


def draw_icon(size, h_w, h_h, stem_r, bar_r, radius_r, maskable):
    """size: 최종 px, h_w/h_h/stem_r/bar_r/radius_r 는 한 변에 대한 비율."""
    S = size * SS
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    r = int(round(S * radius_r))
    if maskable:
        d.rectangle([0, 0, S - 1, S - 1], fill=BG)
    else:
        # 둥근 사각형(모서리만 투명)
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=r, fill=BG)

    cx, cy = S / 2.0, S / 2.0
    w = S * h_w
    h = S * h_h
    stem = S * stem_r
    bar = S * bar_r
    left = cx - w / 2.0
    right = cx + w / 2.0
    cross_w = right - left - 2 * stem  # 가로대 길이(기둥 사이)

    # 왼쪽 기둥
    d.rectangle([left, cy - h / 2.0, left + stem, cy + h / 2.0], fill=FG)
    # 오른쪽 기둥
    d.rectangle([right - stem, cy - h / 2.0, right, cy + h / 2.0], fill=FG)
    # 가로대
    d.rectangle(
        [left + stem, cy - bar / 2.0, right - stem, cy + bar / 2.0],
        fill=FG,
    )

    # 가로대가 기둥과 겹치는 부분은 위에서 이미 흰색 → 그대로 이어짐
    assert cross_w > 0
    return im.resize((size, size), Image.LANCZOS)


# 비율: (가로, 세로, 기둥 두께, 가로대 두께, 모서리 반경)
ANY = dict(h_w=0.62, h_h=0.64, stem_r=0.158, bar_r=0.155, radius_r=0.19, maskable=False)
MASKABLE = dict(h_w=0.500, h_h=0.520, stem_r=0.128, bar_r=0.127, radius_r=0.0, maskable=True)

targets = [
    ("icon-512.png", 512, ANY),
    ("icon-192.png", 192, ANY),
    ("apple-touch-icon-180.png", 180, ANY),   # iOS는 자체 라운딩 → 둥근 모서리 그대로 둬도 무방
    ("favicon-48.png", 48, ANY),
    ("icon-maskable-512.png", 512, MASKABLE),
    ("icon-maskable-192.png", 192, MASKABLE),
]

# 축소는 항상 512 원본에서 한 번에 내려 가장자리를 보존
master_any = draw_icon(512, **ANY)
master_mask = draw_icon(512, **MASKABLE)

for name, size, cfg in targets:
    if size == 512:
        im = master_any if not cfg["maskable"] else master_mask
    else:
        # 512 원본에서 직접 LANCZOS 축소
        im = (master_any if not cfg["maskable"] else master_mask).resize((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name), optimize=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)), "bytes")
