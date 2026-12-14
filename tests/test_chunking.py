"""Chunking rules on small made-up sections (the Sphinx reading step needs the real docs and is run on Ibex)."""
from ksl_assistant.chunking.build_chunks import make_chunks, system_of


def count(text):
    return len(text.split())


def sec(page, order, path, blocks, title="Page"):
    return {"page": page, "page_title": title, "section_path": path, "anchor": f"a{order}", "order": order,
            "blocks": blocks, "url": f"https://docs.hpc.kaust.edu.sa/{page}.html#a{order}"}


def test_labels_and_ids():
    secs = [sec("systems/ibex/x", 1, ["Intro"], ["word " * 50]),
            sec("policy/general", 1, ["Shaheen III limits"], ["word " * 50], title="Policy")]
    chunks = make_chunks(secs, max_tokens=200, min_tokens=10, count=count)
    by = {c["page"]: c for c in chunks}
    assert by["systems/ibex/x"]["system"] == "Ibex" and by["policy/general"]["system"] == "Shaheen III"
    assert all(c["text"].split("\n")[1].startswith("System: ") for c in chunks)
    again = make_chunks(secs, max_tokens=200, min_tokens=10, count=count)
    assert [c["id"] for c in chunks] == [c["id"] for c in again]          # stable ids -> vectors can be reused


def test_small_sections_joined_and_long_split():
    secs = [sec("p", 1, ["A"], ["one two"]), sec("p", 2, ["B"], ["three four"]),
            sec("p", 3, ["C"], ["x " * 150, "y " * 150])]
    chunks = make_chunks(secs, max_tokens=200, min_tokens=10, count=count)
    assert "## B" in chunks[0]["text"]                                      # A and B joined
    assert all(c["tokens"] <= 200 for c in chunks) and any("#part" in c["key"] for c in chunks)


def test_system_of():
    assert system_of("ibex and shaheen") == "Shaheen III and Ibex" and system_of("nothing") == "general"
