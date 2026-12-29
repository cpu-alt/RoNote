#!/usr/bin/env python3
"""
Fabrique docs/privacy.html et docs/privacy.fr.html à partir de PRIVACY.md et PRIVACY.fr.md.

    python tools/privacy.py

Les pages en ligne ne se modifient jamais à la main : elles avaient pris trois versions de retard.
tools/check.py échoue si elles ne correspondent plus au texte.
Ne comprend que le Markdown employé dans ces deux fichiers : titres, paragraphes, listes, tableaux, gras,
italique, code, liens.
"""
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = {
    "PRIVACY.md": ("privacy.html", "en", "Contents", "Source on GitHub", '<a href="https://github.com/cpu-alt/RoNote/blob/main/LICENSE">source-available licence</a>', "Terms of Service"),
    "PRIVACY.fr.md": ("privacy.fr.html", "fr", "Sommaire", "Code source sur GitHub", '<a href="https://github.com/cpu-alt/RoNote/blob/main/LICENSE">code public, tous droits réservés</a>', "Conditions d'utilisation (en anglais)"),
}
LINKS = {"PRIVACY.md": "privacy.html", "PRIVACY.fr.md": "privacy.fr.html"}

CSS = """
  :root { color-scheme: light dark; --bg: #fff; --fg: #1a1d21; --muted: #5c6470; --line: #e3e6ea; --accent: #1f62c4; --soft: #f4f6f8; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #14171a; --fg: #e6e9ed; --muted: #9aa3ae; --line: #2a2f36; --accent: #7fb3e8; --soft: #1d2126; }
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body { margin: 0; background: var(--bg); color: var(--fg); -webkit-text-size-adjust: 100%;
    font: 16px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  main { max-width: 48rem; margin: 0 auto; padding: 3rem 1.25rem 5rem; }
  h1 { font-size: 1.9rem; line-height: 1.25; margin: 0 0 .4rem; letter-spacing: -.02em; }
  h2 { font-size: 1.3rem; line-height: 1.3; margin: 3rem 0 .7rem; letter-spacing: -.01em; }
  h3 { font-size: 1.05rem; margin: 1.9rem 0 .4rem; }
  h2, h3 { scroll-margin-top: 1rem; text-wrap: balance; }
  p { margin: .7rem 0; }
  .meta { color: var(--muted); font-size: .9rem; margin: 0; }
  .meta strong { font-weight: 400; }
  .meta em { font-style: normal; }
  .short { background: var(--soft); border-radius: 12px; padding: 1.2rem 1.4rem; margin: 2rem 0; }
  .short h2 { margin: 0 0 .5rem; }
  .short ul { margin: 0; }
  nav { margin: 2rem 0; font-size: .93rem; }
  nav b { display: block; margin-bottom: .3rem; }
  nav ul { columns: 2; column-gap: 2rem; margin: 0; padding: 0; list-style: none; }
  nav li { break-inside: avoid; margin: 0; }
  nav a { display: inline-block; padding: .25rem 0; text-decoration: none; }
  nav a:hover { text-decoration: underline; }
  a { color: var(--accent); }
  a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 3px; }
  code { background: var(--soft); padding: .12em .4em; border-radius: 4px; font-size: .88em; overflow-wrap: anywhere;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .short code { background: var(--bg); }
  table { border-collapse: collapse; width: 100%; margin: 1.1rem 0; font-size: .93rem; }
  th, td { text-align: left; padding: .6rem .8rem .6rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { color: var(--muted); font-weight: 600; }
  td:first-child { font-weight: 600; }
  ul { padding-left: 1.2rem; }
  li { margin: .35rem 0; }
  footer { margin-top: 3.5rem; padding-top: 1.25rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .88rem; }
  @media (max-width: 36rem) {
    main { padding-top: 2rem; }
    nav ul { columns: 1; }
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    table, tbody, tr, td { display: block; }
    tr { padding: .7rem 0; border-bottom: 1px solid var(--line); }
    td { padding: .1rem 0; border: 0; }
    td:not(:first-child)::before { content: attr(data-th) " : "; color: var(--muted); }
  }
  @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
  @media print { nav { display: none; } }
"""


def slug(text):
    """La même ancre que GitHub, pour que les liens internes marchent aussi dans le .md."""
    return re.sub(r"[^\w\- ]", "", re.sub(r"[*`]", "", text).lower()).strip().replace(" ", "-")


def inline(text):
    codes = []
    text = re.sub(r"`([^`]+)`", lambda m: codes.append(m[1]) or f"\0{len(codes) - 1}\0", text)
    text = html.escape(text, quote=False)
    text = re.sub(r" ([;:?!»])|(?<=«) ", lambda m: "\u00a0" + (m[1] or ""), text)   # jamais un « ; » seul en début de ligne
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", lambda m: f'<a href="{html.escape(LINKS.get(m[2], m[2]))}">{m[1]}</a>', text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text, flags=re.S)
    text = re.sub(r"\*(.+?)\*", r"<em>\1</em>", text, flags=re.S)
    return re.sub("\0(\\d+)\0", lambda m: f"<code>{html.escape(codes[int(m[1])], quote=False)}</code>", text)


def block(chunk):
    lines = chunk.split("\n")
    title = re.match(r"(#{2,3}) (.+)", chunk)
    if title:
        n = len(title[1])
        return f'<h{n} id="{slug(title[2])}">{inline(title[2])}</h{n}>'
    if lines[0].startswith("|"):
        rows = [[inline(c.strip()) for c in line.strip("|").split("|")] for line in lines]
        head, body = rows[0], rows[2:]
        labels = [html.escape(re.sub(r"<[^>]+>", "", h)) for h in head]
        return ("<table>\n<thead><tr>" + "".join(f'<th scope="col">{h}</th>' for h in head) + "</tr></thead>\n<tbody>\n"
                + "\n".join("<tr>" + "".join(f'<td data-th="{l}">{c}</td>' for l, c in zip(labels, r)) + "</tr>" for r in body)
                + "\n</tbody>\n</table>")
    if lines[0].startswith("- "):
        return "<ul>\n" + "\n".join(f"<li>{inline(i)}</li>" for i in re.split(r"\n- ", chunk[2:])) + "\n</ul>"
    return f"<p>{inline(chunk)}</p>"


def render(name):
    _, lang, contents, source, licence, terms = PAGES[name]
    chunks = [c.strip() for c in re.split(r"\n\s*\n", (ROOT / name).read_text(encoding="utf-8").strip())]
    title, date, other, *intro_and_body = chunks
    first = next(i for i, c in enumerate(intro_and_body) if c.startswith("## "))
    after = next(i for i, c in enumerate(intro_and_body) if i > first and c.startswith("## "))
    intro, short, body = intro_and_body[:first], intro_and_body[first:after], intro_and_body[after:]
    toc = "\n".join(f'<li><a href="#{slug(c[3:])}">{inline(c[3:])}</a></li>' for c in body if c.startswith("## "))
    summary = html.escape(re.sub(r"[*`]|\s+", lambda m: " " if m[0].isspace() else "", intro[0]))
    join = lambda part: "\n".join(map(block, part))
    return f"""<!doctype html>
<html lang="{lang}">
<!-- Fabriqué par tools/privacy.py à partir de {name} : ne pas modifier ici. -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{inline(title[2:])}</title>
<meta name="description" content="{summary}">
<link rel="alternate" hreflang="en" href="privacy.html">
<link rel="alternate" hreflang="fr" href="privacy.fr.html">
<style>{CSS}</style>
</head>
<body>
<main>
<h1>{inline(title[2:])}</h1>
<p class="meta">{inline(date)}</p>
<p class="meta">{inline(other)}</p>
{join(intro)}
<section class="short">
{join(short)}
</section>
<nav aria-label="{contents}"><b>{contents}</b>
<ul>
{toc}
</ul>
</nav>
{join(body)}
<footer><a href="https://github.com/cpu-alt/RoNote">{source}</a> · {licence} · <a href="terms.html">{terms}</a></footer>
</main>
</body>
</html>
"""


def stale():
    """Les pages qui ne correspondent plus à leur texte, et les liens internes sans cible."""
    bad = []
    for name, (page, *_) in PAGES.items():
        want, path = render(name), ROOT / "docs" / page
        if not path.exists() or path.read_text(encoding="utf-8") != want:
            bad.append(f"docs/{page} en retard sur {name} : lancer python tools/privacy.py")
        ids = set(re.findall(r'id="([^"]+)"', want))
        bad += [f"{name} : lien interne sans cible, #{a}" for a in re.findall(r'href="#([^"]+)"', want) if a not in ids]
    return bad


if __name__ == "__main__":
    for name, (page, *_) in PAGES.items():
        (ROOT / "docs" / page).write_text(render(name), encoding="utf-8", newline="\n")
        print(f"docs/{page}")
