"""Messages that are not questions for the docs, answered by the app without searching or the model:

  greeting     "hi", "hello", "salam"                       -> a short hello
  thanks       "thanks", "ok", "got it"                     -> "You're welcome. Anything else ...?"
  correction   "no, that's not what I meant"                -> asks what they meant
  vague        "i am stuck", "help", "it's not working"     -> asks what they are stuck on (system, command, error)

Only short messages with nothing else in them count: "I'm stuck submitting a GPU job on Ibex" is a real question
and goes to the docs as usual. Replies are in the assistant's neutral voice (no "I"/"we").

Libraries: re (built in).
"""
import re

GREETING = "Hi! Ask anything about Ibex or Shaheen III."
THANKS = "You're welcome. Anything else you need help with?"
CORRECTION = ("Sorry about that. What did you mean? Adding the system (Ibex or Shaheen III), the command you ran or "
              "the exact error message helps find the right answer.")
VAGUE = ("What are you stuck on? Share the system (Ibex or Shaheen III), what you were trying to do, and any error "
         "message, and the answer can be much more precise.")

_GREET = re.compile(r"^(hi+|hello+|hey+|salam|salaam|assalamu? ?alaikum|as-?salamu alaikum|good (morning|afternoon|"
                    r"evening)|marhaba)( there)?$")
_THANKS = re.compile(r"^(thanks?( a lot| so much)?|thank you( (so|very) much)?|thx|ty|ok(ay)?|got it|great|perfect|"
                     r"cool|nice|awesome|shukran|that helps|that helped)( thanks?| thank you)?$")
_CORRECT = re.compile(r"(not what i (meant|mean|asked|wanted|was asking)|that'?s not (it|right|what i)|"
                      r"you misunderstood|wrong answer|^no+,? (that'?s|it'?s|thats|its) (not|wrong))")
_VAGUE_WORDS = {"stuck", "help", "helpme", "problem", "issue", "issues", "error", "errors", "broken", "working",
                "work", "works", "fails", "failed", "failing", "fail", "crash", "crashed", "wrong", "trouble",
                "please", "pls", "plz", "urgent", "something", "anything", "thing", "again", "still", "really",
                "totally", "completely", "keep", "keeps", "getting", "get", "got", "having", "need", "needs"}
_STOP = {"i", "im", "i'm", "am", "is", "are", "it", "its", "it's", "my", "me", "a", "an", "the", "this", "that", "so",
         "and", "or", "but", "not", "doesnt", "doesn't", "dont", "don't", "isnt", "isn't", "can", "cant", "can't",
         "with", "on", "in", "of", "to", "be", "been", "just", "now", "here", "there", "some", "all", "any", "do",
         "does", "did", "you", "your", "there's", "theres", "what", "hey", "hi", "ok", "okay", "no", "yes", "very",
         "too", "at", "for", "all", "hmm", "um", "uh"}


def _clean(message: str) -> str:
    text = message.lower().strip()
    text = re.sub(r"[’`]", "'", text)
    return re.sub(r"[^a-z0-9' ,-]+", " ", text).strip(" ,.-")


def classify(message: str):
    """(intent, reply) for a message the app answers itself, or None for a real question."""
    text = _clean(message)
    if not text:
        return "vague", VAGUE
    flat = re.sub(r"[ ,.!-]+", " ", text).strip()
    if _GREET.match(flat):
        return "greeting", GREETING
    if _THANKS.match(flat):
        return "thanks", THANKS
    if _CORRECT.search(flat) and len(flat.split()) <= 12:
        return "correction", CORRECTION
    words = [w.strip("'") for w in flat.split()]
    if len(words) <= 6 and any(w in _VAGUE_WORDS for w in words):
        meaningful = [w for w in words if w not in _VAGUE_WORDS and w not in _STOP]
        if not meaningful:
            return "vague", VAGUE
    return None
