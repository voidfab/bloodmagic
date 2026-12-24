#!/usr/bin/env python3
"""Audit the static GitHub Pages tree without a server or third-party packages."""

from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
BOOK = DOCS / "storybook"
API = DOCS / "api"
SOURCE = "https://github.com/voidfab/bloodmagic/blob/main/"


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.links = []
        self.sources = []
        self.tabs = 0
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if attrs.get("role") == "tab":
            self.tabs += 1
        if tag == "a" and "source" in attrs.get("class", "").split():
            self.sources.append(attrs.get("href", ""))
        for key in ("src", "href", "poster"):
            if attrs.get(key):
                self.links.append(attrs[key])


def internal_links(path, urls, pages):
    for url in urls:
        link = urlsplit(url)
        if link.scheme or link.netloc:
            continue
        if link.path.startswith("/"):
            yield f"{path.relative_to(ROOT)} uses a site-root path outside the project base: {url}"
            continue
        target = (path.parent / unquote(link.path)).resolve() if link.path else path
        if target.is_dir():
            target /= "index.html"
        if DOCS not in target.parents or not target.is_file():
            yield f"{path.relative_to(ROOT)} has a missing Pages asset: {url}"
        elif link.fragment and target in pages and unquote(link.fragment) not in pages[target].ids:
            yield f"{path.relative_to(ROOT)} has a missing anchor: {url}"


def check_pages(pages):
    for path, page in pages.items():
        yield from internal_links(path, page.links, pages)
    for path in DOCS.rglob("*.css"):
        urls = re.findall(r"""url\(\s*['"]?([^'")\s]+)""", path.read_text(encoding="utf-8"))
        yield from internal_links(path, urls, pages)
    for path in (DOCS / "guides").glob("*.md"):
        urls = re.findall(r"\]\(([^)\s]+)\)", path.read_text(encoding="utf-8"))
        yield from internal_links(path, urls, pages)


def check_reference(modules, pages):
    # Keep source links paired with their declaration, including multi-file packages.
    sources = {}
    packages = {mod["name"] for mod in modules}
    for path in API.glob("bm_*.html"):
        if path.stem not in packages:
            yield f"{path.name} is no longer in the package index"
    for module in modules:
        name = module["name"]
        page = pages.get(API / f"{name}.html")
        if not page:
            yield f"Missing API page for {name}"
            continue
        if len(page.sources) != len(module["items"]):
            yield f"{name} has a different number of declarations and source links"
        seen = set()
        for item, href in zip(module["items"], page.sources):
            # This matches the search result fragments in api.js.
            slug = re.sub("[^a-z0-9]+", "-", item["name"].lower()).lstrip("-") or "item"
            anchor = item["kind"].replace(" ", "-") + "-" + slug
            if anchor not in page.ids or anchor in seen:
                yield f"{name} has a missing or ambiguous search result: #{anchor}"
            seen.add(anchor)
            file, _, line = href[len(SOURCE):].partition("#L")
            src = ROOT / file
            if not href.startswith(SOURCE) or not src.is_file() or not line.isdigit():
                yield f"{name} has an invalid source link: {href}"
                continue
            if src not in sources:
                sources[src] = src.read_text(encoding="utf-8").splitlines()
            rows = sources[src]
            index = int(line) - 1
            if not 0 <= index < len(rows) or item["name"] not in rows[index]:
                yield f"{name}.{item['name']} does not match {file} line {line}"


def check_studios(pages, stories):
    actual = {p.parent.name for p in DOCS.glob("web_*/index.html")}
    studio_js = (BOOK / "app.js").read_text(encoding="utf-8")
    playground_js = (DOCS / "app.js").read_text(encoding="utf-8")
    for section, entries in (
        ("Playground", re.findall(r'href: "\./(web_\w+)/"', playground_js)),
        ("All studios", re.findall(r'slug: "(web_\w+)"', studio_js)),
    ):
        for slug in sorted(actual | set(entries)):
            if entries.count(slug) != 1 or slug not in actual:
                yield f"{section} needs exactly one entry and a page for {slug}"
    for name, story in stories.items():
        if API / f"{name}.html" not in pages:
            yield f"Storybook links to a missing reference for {name}"
        if story["studio"] and story["studio"] not in actual:
            yield f"{name} points to missing studio {story['studio']}"

    availability = (BOOK / "availability.js").read_text(encoding="utf-8")
    for name, slug, mode in re.findall(r'(\w+): \["(web_\w+)", (\d+),', availability):
        page = pages.get(DOCS / slug / "index.html")
        if name not in stories or not page:
            yield f"Invalid shared studio link from {name} to {slug}"
        elif stories[name]["studio"]:
            yield f"{name} already has a dedicated studio"
        elif page.tabs and int(mode) >= page.tabs:
            yield f"{name} selects a missing tab in {slug}"


def main():
    pages = {path: Page(path) for path in DOCS.rglob("*.html")}
    modules = json.loads((API / "search_index.json").read_text(encoding="utf-8"))["modules"]
    catalog = (BOOK / "catalog.js").read_text(encoding="utf-8")
    # Each generated story is one JSON object. The second array holds the reference panels.
    records = [json.loads(row.strip().rstrip(",")) for row in catalog.splitlines()
               if row.lstrip().startswith('{"id":')]
    stories = {record["name"]: record for record in records}
    errors = list(check_pages(pages))
    errors.extend(check_reference(modules, pages))
    errors.extend(check_studios(pages, stories))
    if not stories or len(stories) != len(records):
        errors.append("Missing or duplicate stories in the generated catalog")
    for error in errors[:30]:
        print(error, file=sys.stderr)
    count = sum(len(module["items"]) for module in modules)
    print(f"Checked {len(pages)} pages, {len(stories)} stories and {count} API links. "
          f"Found {len(errors)} issues.")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
