"""Generates lib/l10n/app_en.arb and app_ar.arb from tool/l10n_strings.py.

Run from the app directory:  python3 tool/gen_arb.py && flutter gen-l10n
Keeping both languages side by side makes missing translations impossible.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from l10n_strings import S  # noqa: E402

en, ar = {"@@locale": "en"}, {"@@locale": "ar"}
for key, value in S.items():
    en[key], ar[key] = value[0], value[1]
    if len(value) > 2:
        en["@" + key] = {"placeholders": {n: {"type": t} for n, t in value[2].items()}}
for name, data in (("app_en.arb", en), ("app_ar.arb", ar)):
    with open(os.path.join("lib", "l10n", name), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
print(f"{len(S)} keys written")
