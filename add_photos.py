#!/usr/bin/env python3
"""Add openly licensed photos to plants.json using Wikipedia and Wikimedia Commons.

For each plant it takes the lead photo of the species' Wikipedia article, reads that
photo's license and author from Wikimedia Commons, and keeps it only if the license
allows reuse with credit (CC0, public domain, CC BY, CC BY-SA). It then writes
"photo" and "photo_credit" into the plant's entry.

Usage (from the project folder, with internet access):
    python3 tools/add_photos.py --dry-run     # preview only, changes nothing
    python3 tools/add_photos.py               # update plants.json (keeps plants.json.bak)
    python3 tools/add_photos.py --force       # also replace photos that are already set

It also writes photo-review.txt listing every match so you can check each one.
Wikipedia's lead photo is usually the right species but not always (it can be a
close-up, a garden cultivar, or a different species), so please glance through the
review file and fix or remove any that look wrong.
"""

import argparse
import html
import json
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request

API = "https://en.wikipedia.org/w/api.php"
# Wikimedia asks for a descriptive User-Agent. Put your own contact info here.
USER_AGENT = "AtlantaNativePlantPicker/1.0 (hobby project; add your email or site here)"
DELAY_SECONDS = 0.5
THUMB_WIDTH = 640


def api(params):
    query = urllib.parse.urlencode({**params, "format": "json", "formatversion": "2"})
    request = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def license_ok(name):
    """True for licenses that allow reuse with credit. Rejects NonCommercial/NoDerivs."""
    n = (name or "").lower().strip()
    if not n:
        return False
    if re.search(r"(^|[\s-])(nc|nd)([\s-]|$)", n):
        return False
    return n.startswith(("cc by", "cc-by", "cc0", "public domain", "pd"))


def clean_text(value):
    text = re.sub(r"<[^>]+>", "", value or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def lead_image_name(scientific):
    data = api({
        "action": "query",
        "titles": scientific,
        "redirects": "1",
        "prop": "pageimages",
        "piprop": "name",
    })
    pages = data.get("query", {}).get("pages", [])
    if not pages or pages[0].get("missing"):
        return None
    return pages[0].get("pageimage")


def image_info(file_name):
    data = api({
        "action": "query",
        "titles": f"File:{file_name}",
        "prop": "imageinfo",
        "iiprop": "url|extmetadata|mime",
        "iiurlwidth": str(THUMB_WIDTH),
    })
    pages = data.get("query", {}).get("pages", [])
    if not pages or not pages[0].get("imageinfo"):
        return None
    return pages[0]["imageinfo"][0]


def find_photo(scientific):
    """Return (photo_url, credit, page_url, license) or (None, reason, None, None)."""
    file_name = lead_image_name(scientific)
    if not file_name:
        return None, "no lead image on Wikipedia", None, None
    info = image_info(file_name)
    if not info:
        return None, f"no image info for {file_name}", None, None
    if info.get("mime") not in ("image/jpeg", "image/png"):
        return None, f"unsupported image type for {file_name}", None, None
    meta = info.get("extmetadata", {})
    license_name = clean_text(meta.get("LicenseShortName", {}).get("value"))
    if not license_ok(license_name):
        return None, f"license not usable ({license_name or 'unknown'}) for {file_name}", None, None
    author = clean_text(meta.get("Artist", {}).get("value")) or "Unknown author"
    if len(author) > 80:
        author = author[:77].rstrip() + "..."
    photo_url = info.get("thumburl") or info.get("url")
    if not photo_url:
        return None, f"no image URL for {file_name}", None, None
    credit = f"Photo: {author}, {license_name} (Wikimedia Commons)"
    return photo_url, credit, info.get("descriptionurl", ""), license_name


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--file", default="plants.json", help="plant data file (default: plants.json)")
    parser.add_argument("--dry-run", action="store_true", help="show what would change but do not write plants.json")
    parser.add_argument("--force", action="store_true", help="replace photos that are already set")
    args = parser.parse_args()

    with open(args.file, encoding="utf-8") as f:
        plants = json.load(f)

    review, added, skipped = [], 0, 0
    for plant in plants:
        name = f"{plant['common']} ({plant['scientific']})"
        if plant.get("photo") and not args.force:
            review.append(f"KEPT     {name}: already has a photo")
            continue
        try:
            photo, credit, page, license_name = find_photo(plant["scientific"])
        except Exception as error:  # network hiccup, bad response, etc.
            photo, credit, page, license_name = None, f"error: {error}", None, None
        if photo:
            plant["photo"] = photo
            plant["photo_credit"] = credit
            added += 1
            review.append(f"ADDED    {name}\n           {license_name}\n           check it: {page}")
            print(f"ok      {name}")
        else:
            skipped += 1
            review.append(f"SKIPPED  {name}: {credit}")
            print(f"skipped {name}: {credit}")
        time.sleep(DELAY_SECONDS)

    with open("photo-review.txt", "w", encoding="utf-8") as f:
        f.write("Photo review. Open each 'check it' link to confirm the photo shows the right plant.\n\n")
        f.write("\n".join(review) + "\n")

    if args.dry_run:
        print(f"\nDry run: {added} photos found, {skipped} skipped. plants.json not changed.")
    else:
        shutil.copyfile(args.file, args.file + ".bak")
        with open(args.file, "w", encoding="utf-8") as f:
            json.dump(plants, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"\n{added} photos added, {skipped} skipped. Backup saved as {args.file}.bak")
    print("Wrote photo-review.txt")


if __name__ == "__main__":
    sys.exit(main())
