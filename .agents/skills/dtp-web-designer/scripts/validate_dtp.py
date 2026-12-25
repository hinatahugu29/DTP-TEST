"""
DTP Web Designer (.dtp) ファイル検証スクリプト
使い方: py validate_dtp.py <path/to/file.dtp>
"""

import json
import math
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

PRESETS = {
    "A4": (794, 1123),
    "Letter": (816, 1056),
    "Postcard": (378, 559),
    "Square": (756, 756),
    "BusinessCard": (344, 208),
}

VALID_ELEMENT_TYPES = {
    "text",
    "markdown",
    "latex",
    "typst",
    "html",
    "image",
    "shape",
    "mermaid",
}

VALID_SHAPE_TYPES = {"rectangle", "circle", "triangle", "line", "arrow", "star"}


def is_finite_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def rects_overlap(a: dict, b: dict) -> bool:
    return (
        a["x"] < b["x"] + b["width"]
        and a["x"] + a["width"] > b["x"]
        and a["y"] < b["y"] + b["height"]
        and a["y"] + a["height"] > b["y"]
    )


def validate_dtp(path: Path) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    try:
        raw = path.read_text(encoding="utf-8")
    except Exception as exc:
        return [f"ファイルを読み込めません: {exc}"], []

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        return [f"JSON 構文エラー: {exc}"], []

    if not isinstance(data, dict):
        return ["ルート要素は JSON オブジェクトである必要があります。"], []

    # 1. Preset & dimensions
    preset = data.get("preset")
    if preset not in PRESETS:
        errors.append(f"不正な preset です: {preset!r}（有効値: {', '.join(PRESETS)}）")
        page_w, page_h = PRESETS["A4"]
    else:
        page_w, page_h = PRESETS[preset]

    is_landscape = data.get("isLandscape") is True
    if is_landscape:
        page_w, page_h = page_h, page_w

    # 2. Pages
    pages = data.get("pages")
    if not isinstance(pages, list) or len(pages) == 0:
        errors.append("pages は1件以上の配列である必要があります。")
        pages = []

    page_ids: set[str] = set()
    normal_pages = 0
    for idx, p in enumerate(pages):
        if not isinstance(p, dict) or not isinstance(p.get("id"), str) or not p["id"]:
            errors.append(f"pages[{idx}] に有効な文字列 id がありません。")
            continue
        pid = p["id"]
        if pid in page_ids:
            errors.append(f"ページ id が重複しています: {pid!r}")
        page_ids.add(pid)
        if not p.get("isMaster"):
            normal_pages += 1

    if normal_pages == 0:
        errors.append("通常ページ（isMaster が true でないページ）が最低1つ必要です。")

    # 3. Text styles
    style_ids: set[str] = set()
    text_styles = data.get("textStyles")
    if text_styles is not None:
        if not isinstance(text_styles, list):
            errors.append("textStyles は配列である必要があります。")
        else:
            for idx, st in enumerate(text_styles):
                if not isinstance(st, dict) or not isinstance(st.get("id"), str):
                    errors.append(f"textStyles[{idx}] の形式が不正です。")
                    continue
                if st["id"] in style_ids:
                    errors.append(f"textStyles の id が重複しています: {st['id']!r}")
                style_ids.add(st["id"])

    # 4. Print settings
    print_settings = data.get("printSettings")
    bleed_px = 0.0
    if isinstance(print_settings, dict):
        bleed_mm = print_settings.get("bleedMm", 0)
        if is_finite_number(bleed_mm):
            if bleed_mm < 0 or bleed_mm > 10:
                warnings.append(f"printSettings.bleedMm={bleed_mm} は推奨範囲（0〜10mm）外です。")
            bleed_px = max(0.0, float(bleed_mm)) * 3.78

    # 5. Elements
    elements = data.get("elements")
    if not isinstance(elements, list):
        errors.append("elements は配列である必要があります。")
        elements = []

    elem_by_id: dict[str, dict] = {}
    page_text_boxes: dict[str, list[dict]] = {}

    for idx, el in enumerate(elements):
        prefix = f"elements[{idx}]"
        if not isinstance(el, dict):
            errors.append(f"{prefix} はオブジェクトである必要があります。")
            continue

        eid = el.get("id")
        if not isinstance(eid, str) or not eid:
            errors.append(f"{prefix} に有効な文字列 id がありません。")
            continue
        if eid in elem_by_id:
            errors.append(f"要素 id が重複しています: {eid!r}")
        elem_by_id[eid] = el
        prefix = f"要素 {eid!r}"

        etype = el.get("type")
        if etype not in VALID_ELEMENT_TYPES:
            errors.append(f"{prefix}: 不正な type {etype!r}")

        pid = el.get("pageId")
        if pid not in page_ids:
            errors.append(f"{prefix}: 存在しない pageId {pid!r} を参照しています。")

        coords_ok = True
        for key in ("x", "y", "width", "height"):
            if not is_finite_number(el.get(key)):
                errors.append(f"{prefix}: {key} が有限数値ではありません。")
                coords_ok = False

        if coords_ok:
            x, y, w, h = el["x"], el["y"], el["width"], el["height"]
            if w <= 0 or h <= 0:
                errors.append(f"{prefix}: width/height は正の値が必要です（w={w}, h={h}）。")

            # Boundary check (allow bleed margin)
            tol = bleed_px + 2.0
            if x < -tol or y < -tol or x + w > page_w + tol or y + h > page_h + tol:
                warnings.append(
                    f"{prefix} ({etype}): 用紙範囲 ({page_w}x{page_h}) からはみ出しています "
                    f"(x={x}, y={y}, right={x+w}, bottom={y+h})。"
                )

            if etype in ("text", "markdown"):
                page_text_boxes.setdefault(str(pid), []).append(el)

        # Type-specific checks
        if etype == "shape":
            st = el.get("shapeType")
            if st not in VALID_SHAPE_TYPES:
                errors.append(f"{prefix}: shapeType が不正です ({st!r})。")
            if not el.get("fillColor") and not el.get("borderWidth"):
                warnings.append(f"{prefix}: shape に fillColor も borderWidth も未指定です（透明になります）。")
            if el.get("backgroundColor") not in (None, "", "transparent") and not el.get("fillColor"):
                warnings.append(f"{prefix}: shape は backgroundColor ではなく fillColor を使用してください。")

        if etype == "text":
            text_val = el.get("text", "")
            if isinstance(text_val, str) and "｜" in text_val and "《" in text_val:
                lh = el.get("lineHeight", 1.5)
                if is_finite_number(lh) and lh < 1.7:
                    warnings.append(f"{prefix}: ルビ記法が含まれていますが lineHeight={lh} です（1.7以上を推奨）。")
            if el.get("writingMode") == "vertical":
                if el.get("textWrapEnabled"):
                    warnings.append(f"{prefix}: 縦書きと回り込み（textWrapEnabled）は併用できません。")
                if (el.get("columnCount") or 1) > 1:
                    warnings.append(f"{prefix}: 縦書きと段組み（columnCount）は併用できません。")

        if etype != "text" and el.get("nextFrameId"):
            errors.append(f"{prefix}: nextFrameId は type='text' のみ使用できます。")

        style_id = el.get("styleId")
        if style_id and style_ids and style_id not in style_ids:
            warnings.append(f"{prefix}: styleId {style_id!r} が textStyles に見つかりません。")

    # 6. Thread integrity checks
    targets_used: set[str] = set()
    for eid, el in elem_by_id.items():
        nxt = el.get("nextFrameId")
        if not nxt:
            continue
        if nxt not in elem_by_id:
            errors.append(f"要素 {eid!r}: nextFrameId {nxt!r} が存在しません。")
            continue
        if elem_by_id[nxt].get("type") != "text":
            errors.append(f"要素 {eid!r}: nextFrameId {nxt!r} の参照先が text ではありません。")
        if nxt in targets_used:
            errors.append(f"要素 {eid!r}: nextFrameId {nxt!r} に複数のフレームが合流しています。")
        targets_used.add(nxt)

        # Cycle check
        seen = {eid}
        cur = nxt
        while cur:
            if cur in seen:
                errors.append(f"要素 {eid!r}: nextFrameId に循環参照があります。")
                break
            seen.add(cur)
            cur = elem_by_id.get(cur, {}).get("nextFrameId")

        # Non-head frame text check
        nxt_text = elem_by_id[nxt].get("text", "")
        if isinstance(nxt_text, str) and nxt_text.strip():
            warnings.append(
                f"要素 {nxt!r}: スレッド連結の2枠目以降に text が入っています（通常は先頭枠に全文を入れ、後続枠は空文字 \"\" にします）。"
            )

    # 7. Overlap check among text/markdown elements on same page
    for pid, boxes in page_text_boxes.items():
        for i in range(len(boxes)):
            for j in range(i + 1, len(boxes)):
                a, b = boxes[i], boxes[j]
                if rects_overlap(a, b):
                    warnings.append(
                        f"ページ {pid!r}: テキスト系要素 {a['id']!r} と {b['id']!r} の枠が重なっています。"
                    )

    return errors, warnings


def main() -> int:
    if len(sys.argv) < 2:
        print("使い方: py validate_dtp.py <file.dtp>", file=sys.stderr)
        return 2

    target = Path(sys.argv[1])
    errors, warnings = validate_dtp(target)

    print(f"=== 検証対象: {target} ===")
    if errors:
        print(f"\n[エラー] {len(errors)} 件:")
        for e in errors:
            print(f"  - {e}")
    if warnings:
        print(f"\n[警告] {len(warnings)} 件:")
        for w in warnings:
            print(f"  - {w}")

    if not errors and not warnings:
        print("OK: エラー・警告ともに 0 件です。")
        return 0
    if not errors:
        print("\nPASS（警告あり）: アプリで開けますが、警告項目を確認してください。")
        return 0
    print("\nFAIL: エラーを修正してください。")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
