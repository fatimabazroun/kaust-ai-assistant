"""The assistant's prompts, kept as plain text files next to this file (one file per prompt).

  system_prompt.txt   the answer model's instructions (KSL Assistant Style Guide): answer only from the chunks,
                      answer for both systems when the question names none, the exact refusal sentence, sources.
                      This is the version chosen on 13 Dec 2026 (the untrained Qwen3.8-27B with these instructions:
                      correctness 0.650, faithfulness 0.937, 1 wrong refusal in 199 questions).

load("system_prompt") returns a prompt's text. Libraries: pathlib (built in).
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(name: str) -> str:
    return (HERE / f"{name}.txt").read_text(encoding="utf-8").strip()
