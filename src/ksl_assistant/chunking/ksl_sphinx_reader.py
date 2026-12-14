"""
A small Sphinx extension that reads the KSL docs the way the website does and writes clean sections.

Sphinx parses every page (all directives, roles, cross-references, tables), then calls this builder once
per page with the fully resolved page. The builder walks the page and writes one record per section:
the page title, the section path, and the section's content as clean text:

  paragraphs, lists      plain text (lists as "- item")
  code blocks            kept exactly, between ``` lines
  tables                 one line per row, each cell with its column name: "Partition: dtn · Tenancy: exclusive"
  notes, warnings, tips  kept, starting with "Note:", "Warning:", ...
  links to other pages   their visible text (:ref:, :doc:, links inside the docs)
  links to websites      "text (address)", so web addresses are kept (e.g. the account application page)
  emails                 the address itself (the docs' email extension hides it outside HTML)
  images, figures        the caption or alt text only
  page menus (toctree)   "Pages in this section: A; B; C" (the titles of the pages it lists), also for menus
                         marked :hidden: (shown on the website only in the side menu)
  raw HTML               its visible text, if it has at least 20 words (scripts and styles removed)
  dropped                page metadata, comments, link targets, horizontal lines

Any kind of content this file does not know is still kept as plain text AND counted in the output,
so new kinds of content added to the docs later are reported instead of silently lost.

Used by build_chunks.py (not by the KSL website). Writes <outdir>/sections.jsonl.
"""
import html
import json
import os
import re
from collections import Counter

from docutils import nodes
from sphinx import addnodes
from sphinx.builders import Builder

SITE = "https://docs.hpc.kaust.edu.sa/"
ADMONITIONS = {"note": "Note", "tip": "Tip", "warning": "Warning", "important": "Important",
               "caution": "Caution", "attention": "Attention", "danger": "Danger", "hint": "Hint",
               "error": "Error", "seealso": "See also"}
SKIP = (nodes.comment, nodes.target, nodes.transition, nodes.substitution_definition, nodes.system_message,
        addnodes.toctree, addnodes.index, addnodes.meta if hasattr(addnodes, "meta") else nodes.meta)
TEXT_BLOCKS = (nodes.paragraph, nodes.rubric, nodes.line, nodes.attribution, nodes.caption, nodes.term,
               nodes.field_name)
CONTAINERS = (nodes.block_quote, nodes.container, nodes.compound, nodes.line_block, nodes.definition,
              nodes.field_body, nodes.field, nodes.field_list, nodes.definition_list,
              nodes.definition_list_item, nodes.topic, nodes.sidebar, nodes.legend, addnodes.hlist,
              addnodes.hlistcol, nodes.citation, nodes.footnote, addnodes.only)


def email_role(name, rawtext, text, lineno, inliner, options=None, content=None):
    """:email:`Name <address>` or :email:`address` -> the address as plain text (kept for search)."""
    text = text.strip()
    if "<" in text and text.endswith(">"):
        label, addr = text[:-1].split("<", 1)
        shown = f"{label.strip()} ({addr.strip()})" if label.strip() else addr.strip()
    else:
        shown = text
    return [nodes.Text(shown)], []


def add_web_addresses(doctree):
    """Write each external link as 'text (address)', unless the text already is the address.
    Links inside the docs (other pages, sections) and email links keep only their text."""
    for ref in list(doctree.findall(nodes.reference)):
        uri = ref.get("refuri", "")
        if ref.get("internal") or not uri.startswith(("http://", "https://")):
            continue
        text = ref.astext().strip()
        if uri.rstrip("/") in text or not text:
            continue
        ref += nodes.Text(f" ({uri})")


def clean(text):
    return " ".join(text.split())


def table_lines(table):
    """One line per body row: 'Column: value · Column: value'. Header-less tables: 'value · value'."""
    title = next((clean(c.astext()) for c in table.children if isinstance(c, nodes.title)), "")
    lines = [f"Table: {title}"] if title else []
    for tgroup in table.findall(nodes.tgroup):
        head = [clean(e.astext()) for row in tgroup.findall(nodes.thead) for e in row.findall(nodes.entry)]
        for tbody in tgroup.findall(nodes.tbody):
            for row in tbody.findall(nodes.row):
                cells = [clean(e.astext()) for e in row.findall(nodes.entry)]
                if head and len(head) == len(cells):
                    lines.append(" · ".join(f"{h}: {c}" for h, c in zip(head, cells) if c))
                else:
                    lines.append(" · ".join(c for c in cells if c))
        break
    return lines


class Walker:
    def __init__(self, unknown, menus=None):
        self.unknown = unknown          # Counter of node types this file does not know
        self.menus = menus or {}        # id(menu wrapper) -> page titles, for menus the website hides

    def blocks(self, node, depth=0):
        """Clean text blocks (strings) of one node, not entering subsections."""
        out = []
        for child in node.children:
            if isinstance(child, nodes.section) or isinstance(child, nodes.title):
                continue
            out.extend(self.block(child, depth))
        return out

    def block(self, n, depth):
        if isinstance(n, SKIP):
            return []
        if isinstance(n, nodes.Element) and "toctree-wrapper" in n.get("classes", []):
            titles = [clean(item.next_node(addnodes.compact_paragraph).astext())
                      for blist in n.findall(nodes.bullet_list) if blist.parent is n or blist.parent.parent is n
                      for item in blist.children if item.next_node(addnodes.compact_paragraph)]
            titles = [t for t in titles if t] or self.menus.get(id(n), [])
            return ["Pages in this section: " + "; ".join(titles)] if titles else []
        if isinstance(n, nodes.raw):
            if "html" not in n.get("format", ""):
                return []
            text = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", n.astext())
            text = clean(html.unescape(re.sub(r"<[^>]+>", " ", text)))
            return [text] if len(text.split()) >= 20 else []
        if isinstance(n, nodes.literal_block):
            return ["```\n" + n.astext().rstrip() + "\n```"]
        if isinstance(n, nodes.table):
            return ["\n".join(table_lines(n))]
        if isinstance(n, (nodes.bullet_list, nodes.enumerated_list)):
            items = []
            for i, item in enumerate(n.children, 1):
                parts = self.blocks(item, depth + 1)
                mark = f"{i}." if isinstance(n, nodes.enumerated_list) else "-"
                if parts:
                    first, rest = parts[0], parts[1:]
                    items.append("  " * depth + f"{mark} {first}")
                    items.extend("  " * (depth + 1) + r for r in rest)
            return ["\n".join(items)] if items else []
        if isinstance(n, nodes.Admonition) or n.tagname in ADMONITIONS:
            label = ADMONITIONS.get(n.tagname)
            if label is None:            # generic ".. admonition:: Title"
                titles = [c for c in n.children if isinstance(c, nodes.title)]
                label = clean(titles[0].astext()) if titles else "Note"
            inner = self.blocks(n, depth)
            return [f"{label}: " + "\n".join(inner)] if inner else []
        if isinstance(n, (nodes.image, nodes.figure)):
            caps = [clean(c.astext()) for c in n.findall(nodes.caption)]
            alt = n.get("alt", "") if isinstance(n, nodes.image) else ""
            text = " ".join(caps) or alt
            return [f"Figure: {text}"] if text else []
        if isinstance(n, nodes.definition_list_item):
            term = " ".join(clean(t.astext()) for t in n.findall(nodes.term))
            body = self.blocks(n.next_node(nodes.definition) or n, depth)
            return [f"{term}: " + " ".join(body)]
        if isinstance(n, nodes.field):
            name = clean(n.next_node(nodes.field_name).astext())
            body = self.blocks(n.next_node(nodes.field_body), depth)
            return [f"{name}: " + " ".join(body)]
        if isinstance(n, TEXT_BLOCKS):
            t = clean(n.astext())
            return [t] if t else []
        if isinstance(n, CONTAINERS) or isinstance(n, nodes.list_item):
            return self.blocks(n, depth)
        if isinstance(n, nodes.Text):
            t = clean(n.astext())
            return [t] if t else []
        # Unknown kind of content: keep its text, and count it for the quality report
        self.unknown[n.tagname] += 1
        t = n.astext().strip()
        return [t] if t else []


class SectionsBuilder(Builder):
    name = "kslsections"
    format = "text"
    epilog = "Clean sections written to %(outdir)s/sections.jsonl"

    def init(self):
        self.records, self.unknown = [], Counter()

    def get_outdated_docs(self):
        return self.env.found_docs

    def get_target_uri(self, docname, typ=None):
        return docname + ".html"

    def prepare_writing(self, docnames):
        pass

    def hidden_menus(self, docname, doctree):
        """Page titles of menus marked :hidden:, which the resolved page no longer lists.
        Menus are matched in page order: the n-th menu wrapper of the resolved page is the n-th menu of the source."""
        source = [t for t in self.env.get_doctree(docname).findall(addnodes.toctree)]
        wrappers = [w for w in doctree.findall(nodes.compound) if "toctree-wrapper" in w.get("classes", [])]
        if len(source) != len(wrappers):
            self.unknown["menu count mismatch"] += 1
            return {}
        menus = {}
        for toc, wrapper in zip(source, wrappers):
            if not toc.get("hidden"):
                continue
            titles = []
            for title, ref in toc.get("entries", []):
                if not title and ref in self.env.titles:
                    title = self.env.titles[ref].astext()
                if title:
                    titles.append(clean(title))
            menus[id(wrapper)] = titles
        return menus

    def write_doc(self, docname, doctree):
        add_web_addresses(doctree)
        menus = self.hidden_menus(docname, doctree)
        walker = Walker(self.unknown, menus)
        page_title = clean(self.env.titles[docname].astext()) if docname in self.env.titles else docname
        order = 0

        def visit(section, path):
            nonlocal order
            title = clean(section.next_node(nodes.title).astext()) if section.next_node(nodes.title) else ""
            path = path + [title] if title else path
            blocks = walker.blocks(section)
            anchor = (section.get("ids") or [""])[0]
            if blocks:
                self.records.append({
                    "page": docname, "page_title": page_title, "section_path": path[1:] if path[:1] == [page_title] else path,
                    "anchor": anchor, "order": order, "url": SITE + docname + ".html" + (f"#{anchor}" if anchor else ""),
                    "blocks": blocks,
                })
                order += 1
            for child in section.children:
                if isinstance(child, nodes.section):
                    visit(child, path)

        top = [c for c in doctree.children if isinstance(c, nodes.section)]
        loose = Walker(self.unknown, menus).blocks(doctree)  # content outside any section (rare)
        if loose:
            self.records.append({"page": docname, "page_title": page_title, "section_path": [], "anchor": "",
                                 "order": -1, "url": SITE + docname + ".html", "blocks": loose})
        for sec in top:
            visit(sec, [])

    def finish(self):
        os.makedirs(self.outdir, exist_ok=True)
        with open(os.path.join(self.outdir, "sections.jsonl"), "w", encoding="utf-8") as f:
            for r in self.records:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        with open(os.path.join(self.outdir, "unknown_content.json"), "w", encoding="utf-8") as f:
            json.dump(dict(self.unknown.most_common()), f, indent=2)


def setup(app):
    app.add_role("email", email_role, override=True)
    app.add_builder(SectionsBuilder)
    return {"version": "1.0", "parallel_read_safe": True, "parallel_write_safe": False}
