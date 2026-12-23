"""Assemble a deployable Pages project with operator-owned, non-secret settings."""
import argparse
import base64
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "integrations"))
from installation_settings import installation_setting

PUBLIC = ("index.html", "estimate.html", "involvement.mjs", "involvement-view.mjs", "faq.html", "about.html", "tutorial.html", "article-example.html", "library-reading.mjs", "quality-profile.html",
          "style.css", "learn.css", "tutorial.mjs", "practice-comparison.mjs", "footbridge-reading.mjs", "_headers", "LICENSE", "app.js", "account-review.mjs", "providers.js",
          "editorial-rubric.json", "editorial-report.mjs", "writer-view.mjs", "writer-review.mjs", "article-view.mjs", "game-listings.mjs",
          "article-review.mjs", "article-edits.mjs", "model-api.mjs", "developers.html", "compare.html", "compare.css", "compare.mjs",
          "comparison-core.mjs", "compare-transfer.mjs", "review-contract.mjs", "evaluation/library-pair.mjs",
          "evaluation/recorded-pair.mjs", "evaluation/recordings/library-before.json", "evaluation/recordings/library-after.json",
          "draft-intake.mjs", "draft-links.mjs", "reporting-intake.mjs", "reporting-sources.mjs", "quotation-wording.mjs", "quotation-wording-view.mjs", "page-capture.mjs", "article-coverage.mjs", "material-view.mjs",
          "provenance.html", "provenance.mjs", "provenance-view.mjs")


def browser_modules(public):
    """Compile only the browser code a page can use without another fetch."""
    # Only compile the curated public tree. The saved-review module is exclusive
    # to installations with history enabled and is never served by Pages.
    entries = ("app.js", "tutorial.mjs", "compare.mjs", "involvement-view.mjs")
    bun = shutil.which("bun")
    if not bun:
        raise ValueError("Install Bun 1.4 or newer to build the public browser modules.")
    with tempfile.TemporaryDirectory() as directory:
        subprocess.run([bun, "--no-install", "build", *("./" + name for name in entries),
                        "--target=browser", "--format=esm", "--minify", "--external=./saved-reviews.mjs",
                        "--outdir=" + directory], cwd=public, stdout=subprocess.DEVNULL, check=True)
        modules = {name: (Path(directory) / Path(name).with_suffix(".js")).read_text(encoding="utf-8")
                   for name in entries}
    # Pin the exact UTF-8 module bytes without granting arbitrary inline scripts.
    headers = public / "_headers"
    policy = headers.read_text(encoding="utf-8")
    directive = "script-src 'self'"
    if policy.count(directive) != 1:
        raise ValueError("Missing or ambiguous browser script policy.")
    hashes = [base64.b64encode(hashlib.sha256(body.encode()).digest()).decode() for body in modules.values()]
    pinned = directive + "".join(f" 'sha256-{digest}'" for digest in hashes)
    headers.write_text(policy.replace(directive, pinned), encoding="utf-8")
    return modules


def package_documents(public):
    """Keep each startup path in one response, including render-blocking styles."""
    styles = {css.name: css.read_text(encoding="utf-8") for css in public.glob("*.css")}
    modules = browser_modules(public)
    for name, body in {**styles, **modules}.items():
        if not body.strip() or re.search(r"</(?:script|style)\b|<!--|\x00", body, re.I):
            raise ValueError(f"Cannot embed {name} safely in a page.")

    rewrites = []
    for page in sorted(public.glob("*.html")):
        html = page.read_text(encoding="utf-8")
        if page.name == "provenance.html":
            # The evidence checker has its own stricter script and style policy.
            for name, css in styles.items():
                version = hashlib.sha256(css.encode()).hexdigest()[:16]
                html = html.replace(f'href="{name}"', f'href="{name}?v={version}"')
        else:
            for name, css in styles.items():
                html = html.replace(f'<link rel="stylesheet" href="{name}">', f'<style>{css}</style>')
            for name, js in modules.items():
                html = html.replace(f'<script type="module" src="{name}"></script>', f'<script type="module">{js}</script>')
        page.write_text(html, encoding="utf-8")
        # Serve HTML filenames in place so sites mounted under a prefix retain it.
        target = "/" if page.name == "index.html" else "/" + page.stem
        rewrites.append(f"/{page.name} {target} 200")
    (public / "_redirects").write_text("\n".join(rewrites) + "\n")


def prepare(out, database_id, daily_limit, site_key, provider="", model="", scope="public", installation_config=None, involvement_profile=None):
    if not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", database_id):
        raise ValueError("Set the public installation's STORY_REVIEW_REVIEW_DATABASE_ID.")
    if not daily_limit.isascii() or not daily_limit.isdecimal() or not 0 < int(daily_limit) <= 2**53 - 1:
        raise ValueError("Set STORY_REVIEW_DAILY_LIMIT to the approved positive daily request count.")
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", site_key):
        raise ValueError("Set STORY_REVIEW_SITE_KEY to the public Turnstile site key.")
    if not re.fullmatch(r"[a-z][a-z0-9_-]{0,63}", scope):
        raise ValueError("Choose a lowercase STORY_REVIEW_USAGE_SCOPE.")
    for value in (provider, model):
        if value and not re.fullmatch(r"[a-zA-Z0-9._-]+", value):
            raise ValueError("Invalid model or provider setting.")
    if out.exists() and any(out.iterdir()):
        raise ValueError("Choose an empty output directory.")
    reference = b"null\n"
    if involvement_profile:
        with tempfile.TemporaryDirectory() as temp:
            exported = Path(temp) / "reference.json"
            result = subprocess.run(["node", str(ROOT / "evaluation/build-involvement-reference.mjs"), "--export",
                                     str(involvement_profile), str(exported)], capture_output=True)
            if result.returncode:
                raise ValueError("Supply a readable, validated aggregate drafting reference for this installation.")
            reference = exported.read_bytes()
    public = out / "public"
    public.mkdir(parents=True)
    for name in PUBLIC:
        (public / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, public / name)
    (public / "involvement-profile.json").write_bytes(reference)
    (public / "provenance-policy.json").write_text('{"schema":"slopcheck.provenance-policy/1","available":{}}\n')
    stamp = subprocess.check_output(
        ["node", str(ROOT / "scripts/brand-pages.mjs"), str(installation_config or ""), str(public)],
        encoding="utf-8")
    if not re.fullmatch(r"Public site · v\d{4}\.\d+\.\d+ · build [0-9a-f]{10} · No publisher plugins", stamp):
        raise ValueError("Cannot identify the public editor build.")
    package_documents(public)
    for name in ("editorial-rubric.json", "writer-review.mjs", "article-review.mjs", "article-edits.mjs", "reporting-sources.mjs", "model-api.mjs", "game-listings.mjs", "article-coverage.mjs"):
        shutil.copyfile(ROOT / name, out / name)
    shutil.copytree(ROOT / "functions", out / "functions")
    # Only the public-page reader and its pinned dependencies belong in Pages.
    # The machine API, provider credentials and bulk runner belong to the installing organization.
    reader = out / "article-input"
    reader.mkdir()
    for name in ("package.json", "package-lock.json", "extract.mjs", "components.mjs", "promotions.mjs", "errors.mjs", "import.mjs"):
        shutil.copyfile(ROOT / "article-input" / name, reader / name)
    (out / "hosting").mkdir()
    for name in ("sponsored-review.mjs", "usage.mjs", "installation-settings.mjs"):
        shutil.copyfile(ROOT / "hosting" / name, out / "hosting" / name)
    config = (ROOT / "wrangler.toml").read_text().replace('pages_build_output_dir = "."','pages_build_output_dir = "public"')
    settings = {"STORY_REVIEW_DAILY_LIMIT":daily_limit, "STORY_REVIEW_SITE_KEY":site_key, "STORY_REVIEW_USAGE_SCOPE":scope}
    settings["STORY_REVIEW_EDITOR_VERSION"] = stamp
    if provider:
        settings["STORY_REVIEW_REVIEW_PROVIDER"] = provider
    if model:
        settings["STORY_REVIEW_REVIEW_MODEL"] = model
    entries = "\n".join(f'{k} = "{v}"' for k,v in settings.items())
    config = config.replace("[vars]", "[vars]\n"+entries)
    config += ('\n[[d1_databases]]\nbinding = "STORY_REVIEW_REVIEW_DB"\n'
               f'database_name = "slopcheck-reviews"\ndatabase_id = "{database_id}"\n')
    (out / "wrangler.toml").write_text(config)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        prepare(args.output, *(installation_setting(os.environ,k,"") for k in ("REVIEW_DATABASE_ID", "DAILY_LIMIT",
                "SITE_KEY", "REVIEW_PROVIDER", "REVIEW_MODEL")),
                scope=installation_setting(os.environ,"USAGE_SCOPE","public"),
                installation_config=installation_setting(os.environ,"INSTALLATION_CONFIG"),
                involvement_profile=installation_setting(os.environ,"INVOLVEMENT_PROFILE"))
        subprocess.run(["npm", "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
                       cwd=args.output / "article-input", check=True)
    except ValueError as error:
        parser.error(str(error))
