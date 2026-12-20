"""Build the skills-only directory ZIP from the shared editorial guide and calculator."""
import argparse
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
PLATFORMS = ROOT / "platforms"
PLUGIN = PLATFORMS / "chat-plugin"
SKILL = "skills/review-writing/"


def instructions():
    guide = (PLATFORMS / "claude-project.md").read_text(encoding="utf-8")
    heading = "## Instructions to copy\n"
    if guide.count(heading) != 1:
        raise ValueError("Expected one section of chat instructions")
    section = guide.split(heading)[1].split("\n## ", 1)[0]
    if section.count("```text\n") != 1 or section.count("```") != 2:
        raise ValueError("Expected one complete text block in the chat instructions")
    body = section.split("```text\n")[1].split("\n```")[0]
    if not body.strip() or "```" in body:
        raise ValueError("Missing or incomplete chat instructions")
    intro = (PLUGIN / "intro.md").read_text(encoding="utf-8").rstrip()
    return (intro + "\n\n" + body + "\n").encode("utf-8")


def build():
    files = {
        "plugin.json": (PLUGIN / "plugin.json").read_bytes(),
        SKILL + "SKILL.md": instructions(),
        SKILL + "scripts/chat_score.py": (PLATFORMS / "chat_score.py").read_bytes(),
        "assets/story-review.png": (ROOT / "extensions/chrome/icons/icon-128.png").read_bytes(),
        "LICENSE": (ROOT / "LICENSE").read_bytes(),
    }
    stream = BytesIO()
    with ZipFile(stream, "w") as archive:
        for name, data in files.items():
            # Fixed metadata and uncompressed entries give the same bytes across hosts.
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    return stream.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="New ZIP file to create")
    args = parser.parse_args()
    data = build()
    try:
        with args.archive.open("xb") as target:
            target.write(data)
    except OSError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
