"""The assistant's prompts, kept as plain text files next to this file (one file per prompt).

  system_prompt.txt   the answer model's instructions (KSL Assistant Style Guide): answer only from the chunks,
                      answer for both systems when the question names none, the exact refusal sentence, sources.
                      This is the version chosen on 13 Dec 2026 (the untrained Qwen3.8-27B with these instructions:
                      correctness 0.650, faithfulness 0.937, 1 wrong refusal in 199 questions).

  system_prompt_scope.txt   the same, plus one rule: questions about other organisations' computers or services
                      or personal devices get the exact refusal sentence. Being tested (14 Dec 2026) after the vLLM
                      test answered a KACST question; use it only if the 200-question benchmark shows no loss.

load("system_prompt") returns a prompt's text. Libraries: pathlib (built in).
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(name: str) -> str:
    return (HERE / f"{name}.txt").read_text(encoding="utf-8").strip()
