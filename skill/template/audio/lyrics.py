"""
lyrics.py - the SUNG text of the film, one list of lines per music section.  [TEMPLATE]

>>> DEMO: a fictional Acme Robotics film (one verse, one hook). Replace every line with your film's lyrics. <<<

FORMAT (read by audio/build.py through filmaudio.load_text)
    V      = {section: [line, line, ...]}
             section keys are the composition-plan section names (plan_<part>.json sections[].section_name) and
             become the timeline section ids; rap sections start with V (verse) or H (hook), which is how the
             build finds them for vocal loudness matching. Each line becomes one caption pill, id '<section>.<i>'.
    PART1, PART2 (, PART3 ...) = the sections each music generation sings, in order (build.py block 5 maps them).

WRITING RULES (each one cost a rejected draft; reference/03-story-and-script.md has the full method)
    - Numbers spelled as sung ("twenty-two percent", "P and L"); display.py carries the numerals.
    - Complete, specific sentences: name the noun ("250 customers who used to order every month stopped ordering").
    - Explain each concept in plain words with an example from the client's world; never just name it.
    - Problems are missing systems, never people failing. No money terms in the rap: the narrator reads them.
    - One idea per line, 8-18 words; pair each clip with the line that sets it up; never repeat a beat.
    - D in display.py must have the SAME sections and the SAME number of lines per section as V.
"""
# The demo as a rap. Numbers spelled for singing; captions use numerals.
V = {
'V1': ["Every order that comes in at night gets an answer in one minute,",
       "with live stock, a fair price and a quote the customer can sign."],
'H1': ["No more waiting for the morning, no more replies that slip away,",
       "Acme keeps the desk awake while the whole team gets some sleep."],
}
PART1 = ['V1', 'H1']
