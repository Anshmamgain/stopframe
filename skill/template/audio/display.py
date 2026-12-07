"""
display.py - the CAPTION text of every sung line (D) and every narration line (ND).  [TEMPLATE]

>>> DEMO: the captions of a fictional Acme Robotics film. Replace with your film's text. <<<

FORMAT (read by audio/build.py through filmaudio.load_text)
    D  = {section: [caption line, ...]}  same sections and same line count as V in lyrics.py; the words may differ
         only where a number/symbol stands for sung words ("1" = "one", "22%" = "twenty-two percent",
         "P&L" = "P and L"). caps_w() lights each such token on the first sung word it stands for.
    ND = {key: text}  narration shown on screen, one entry per TTS file audio/narr/<key>.mp3. The keys are used by
         build.py block 3 (placement sequences). Convention: n1.. = intro, o1.. = outro.
    NS = {key: text}  the SPOKEN form of ND sent to TTS: numbers spelled out, acronyms spaced ("E R P") so the voice
         says them right. Generate with: scripts/voice/gemini_tts.py (or tts.py) --lines audio/display.py --var NS
         build.py does not read NS. Keep it the same sentence as ND: only numbers, symbols and acronyms change form
         (the caption tokens of ND are mapped onto the spoken words of NS, and emph.py frm/to use the NS words).

RULES: numerals in captions ($1,200, 22%, 6x); verbatim to what is sung/spoken; no em dashes; terms and money
       only in narration; split narration over ~25 words into two keys (two caption pills).
"""
# Caption text for every sung line (numerals, symbols). Same line order as lyrics.py.
D = {
'V1': ["Every order that comes in at night gets an answer in 1 minute,",
       "with live stock, a fair price and a quote the customer can sign."],
'H1': ["No more waiting for the morning, no more replies that slip away,",
       "Acme keeps the desk awake while the whole team gets some sleep."],
}
ND = {
'n1': "This is Acme Robotics, and this is how our order desk works.",
'n2': "Last quarter, 3,000 orders arrived after 6 in the evening, and each one waited for the morning.",
'n3': "Here is what changed, and what it means for your team.",
'o1': "The plan starts at $1,200 a month, with no lock-in.",
'o2': "Book a call, and your first desk goes live in 2 weeks.",
}
# spoken form of ND, as sent to the TTS voice
NS = {
'n1': "This is Acme Robotics, and this is how our order desk works.",
'n2': "Last quarter, three thousand orders arrived after six in the evening, and each one waited for the morning.",
'n3': "Here is what changed, and what it means for your team.",
'o1': "The plan starts at twelve hundred dollars a month, with no lock-in.",
'o2': "Book a call, and your first desk goes live in two weeks.",
}
