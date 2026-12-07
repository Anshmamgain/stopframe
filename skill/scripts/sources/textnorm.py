#!/usr/bin/env python3
"""textnorm.py - text canonicalisation shared by find_quote.py (sources) and takes.py (music).

Lyrics and TTS scripts spell numbers out ("thirteen and a half percent", "four hundred").
Whisper and tl;dv transcripts write digits ("13.5%", "400"). Comparing them raw scores every
number as a miss. canon_tokens() maps both sides to the same tokens:

  "eight hundred and fifty thousand"  -> ['850000']        "850,000"      -> ['850000']
  "thirteen and a half percent"       -> ['13.5','percent'] "13.5%"        -> ['13.5','percent']
  "two hundred million dollars"       -> ['200000000','dollars']   "$200 million" -> same
  "ninety-seven" / "97"               -> ['97']            "a hundred buttons" -> ['100','buttons']
  "twenty twenty-seven" / "2027"      -> ['2027']          "P and L" / "P&L" -> ['p','and','l']
  "the fourth of September" / "the 4th of September" -> ['the','4th','of','september']
  "twenty-first" / "21st" -> ['21st']
  "I'm" -> ['im']   (punctuation and apostrophes dropped, lower-case)

USAGE (library):  from textnorm import canon_tokens, raw_tokens
USAGE (CLI):      textnorm.py "Thirteen and a half percent of $200 million"   # prints the tokens
"""
import re
import sys

UNITS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen '
                                    'fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
TENS = {w: 10 * i for i, w in enumerate('_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split()) if w != '_'}
SCALES = {'thousand': 1_000, 'million': 1_000_000, 'billion': 1_000_000_000}
NUMWORD = set(UNITS) | set(TENS) | set(SCALES) | {'hundred'}
ORD = {w: i + 1 for i, w in enumerate('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth '
                                      'thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth '
                                      'nineteenth'.split())}
ORD.update({'twentieth': 20, 'thirtieth': 30, 'fortieth': 40, 'fiftieth': 50, 'sixtieth': 60, 'seventieth': 70,
            'eightieth': 80, 'ninetieth': 90, 'hundredth': 100})


def _ordfmt(n):
    return f"{n}{'th' if 10 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def raw_tokens(text):
    """exactly the old score.py normalisation: split on spaces, keep [a-z0-9] only."""
    return [re.sub(r'[^a-z0-9]', '', x.lower()) for x in text.split()]


def _is_digit(t):
    return re.fullmatch(r'\d+(\.\d+)?', t) is not None


def _pre(text):
    s = text.lower()
    s = re.sub(r'\bp\s*&\s*l\b', ' p and l ', s).replace('&', ' and ')
    prev = None
    while prev != s:
        prev = s; s = re.sub(r'(\d),(\d{3})', r'\1\2', s)
    s = re.sub(r'(\d)\s*(k)\b', r'\1 thousand', s)
    s = re.sub(r'(\d)\s*(mn|m)\b', r'\1 million', s)
    s = re.sub(r'(\d)\s*(bn|b)\b', r'\1 billion', s)
    # "$200 million" -> "200 million dollars"
    s = re.sub(r'\$\s*(\d+(?:\.\d+)?)(\s+(?:thousand|million|billion))?',
               lambda m: f" {m.group(1)}{m.group(2) or ''} dollars ", s)
    s = s.replace('%', ' percent ')
    s = re.sub(r'[‐-―-]', ' ', s)            # hyphens and dashes split words
    toks = []
    for w in s.split():
        w = w.replace("'", '').replace('’', '')
        stop = re.search(r'[,;:.?!]["”)]*$', w) is not None
        w = re.sub(r'[^a-z0-9.]', '', w)
        w = re.sub(r'(?<!\d)\.|\.(?!\d)', '', w)       # keep dots only between digits
        if w:
            toks.append(w)
        if stop and toks and toks[-1] != '|':
            toks.append('|')   # punctuation boundary: "ninety-seven, twenty" must not merge into a year
    return toks


def _parse(toks, i):
    """parse a number phrase at toks[i]; return (value, next_index, from_words) or None."""
    total = 0.0; cur = 0.0; last = None; j = i; consumed = False; words = False; half = False
    while j < len(toks):
        t = toks[j]
        nxt = toks[j + 1] if j + 1 < len(toks) else None
        if t == 'a' and not consumed and nxt in ('hundred',) + tuple(SCALES):
            cur = 1; last = 'unit'; consumed = True; words = True; j += 1; continue
        if t == 'and' and consumed:
            if toks[j + 1:j + 3] == ['a', 'half']:
                half = True; j += 3; break
            if nxt is not None and (nxt in UNITS or nxt in TENS) and (total > 0 or cur >= 100):
                j += 1; continue
            break
        if _is_digit(t):
            if consumed and last not in ('scale', 'hundred'):
                break
            cur += float(t); last = 'digit'
        elif t in UNITS:
            v = UNITS[t]
            if consumed and last in ('unit', 'digit'):
                break
            if last == 'tens' and v >= 10:
                break
            cur += v; last = 'unit'; words = True
        elif t in TENS:
            if consumed and last in ('unit', 'tens', 'digit'):
                break
            cur += TENS[t]; last = 'tens'; words = True
        elif t == 'hundred':
            if not consumed:
                break
            cur = (cur or 1) * 100; last = 'hundred'; words = True
        elif t in SCALES:
            if not consumed:
                break
            total += (cur or 1) * SCALES[t]; cur = 0; last = 'scale'; words = True
        else:
            break
        consumed = True; j += 1
    if not consumed:
        return None
    return total + cur + (0.5 if half else 0), j, words


def _fmt(v):
    return str(int(v)) if float(v).is_integer() else f'{v:g}'


def canon_tokens(text):
    toks = _pre(text); out = []; kinds = []; i = 0
    while i < len(toks):
        if toks[i] == '|':
            if kinds and kinds[-1] == 'w':
                kinds[-1] = 'b'   # a spoken number closed by punctuation: no year / ordinal merge across it
            i += 1; continue
        if toks[i] in ORD:   # "fourth" == "4th", "twenty-first" == "21st"
            v = ORD[toks[i]]
            if (v < 10 and kinds and kinds[-1] == 'w' and out[-1].isdigit() and 20 <= int(out[-1]) <= 90
                    and int(out[-1]) % 10 == 0):
                out[-1] = _ordfmt(int(out[-1]) + v); kinds[-1] = 'o'
            else:
                out.append(_ordfmt(v)); kinds.append('o')
            i += 1; continue
        p = _parse(toks, i) if (toks[i] in NUMWORD or _is_digit(toks[i]) or toks[i] == 'a') else None
        if p is None:
            out.append(toks[i]); kinds.append(None); i += 1; continue
        v, j, words = p
        # spoken years: "twenty twenty-seven" -> 2027, "nineteen ninety-seven" -> 1997
        if (words and kinds and kinds[-1] == 'w' and out and out[-1].isdigit() and 10 <= int(out[-1]) <= 99
                and float(v).is_integer() and 10 <= v <= 99):
            out[-1] = str(int(out[-1]) * 100 + int(v)); kinds[-1] = 'y'; i = j; continue
        out.append(_fmt(v)); kinds.append('w' if words else 'd'); i = j
    return out


if __name__ == '__main__':
    if any(x in ('-h', '--help') for x in sys.argv[1:]):
        print(__doc__); sys.exit(0)
    print(canon_tokens(' '.join(sys.argv[1:]) or 'Thirteen and a half percent of $200 million, in ninety-seven'))
