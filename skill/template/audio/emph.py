"""
emph.py - the punchline list: where the film must SOUND, READ and LOOK like a punchline at the same instant.  [TEMPLATE]

>>> DEMO: the punchlines of a fictional Acme Robotics film. Replace with your film's. <<<

FORMAT: EMPH = [dict(line, frm, to, ops, cap, vis, big, hit_at), ...]
    line   timeline line id: '<section>.<i>' for rap (V2.3 = 4th line of V2), the ND key for narration ('o4')
    frm/to first and last SUNG/SPOKEN word of the phrase (prefix match on the word list: 'Twenty' matches 'Twenty';
           use the spoken form, 'seventy' not '70'); frm == to for one word
    ops    audio treatment, any of (filmaudio.PUNCH_OPS; an unknown op stops the build):
             vgain         +1.5 dB on the words (+2 dB when big). vgain, double and throw act on the RAP vocal bus only:
                           on a narration line they do nothing (a narrated film uses the ops below instead)
             dropout       drums + bass out, pads down to .55, from the beat before the phrase to the beat after
                           it, then everything SLAMS back on that beat (the slam = TL.emph[].slam)
             dropout_all   everything out: a cappella for the phrase (a line that must stand alone)
             dropout_word  like dropout_all but the cut lands exactly on the first word (the "switch it off" gag)
             tapestop      the music winds down over the beat before the dropout (use with dropout_all)
             double        vocal stack: 2 copies, +-9 cents, 16/24 ms late, hard L/R, gain .5
             throw         echo of the LAST word: band-passed 450-4500 Hz, 4 ping-pong repeats every 3/4 beat
             subhit        sfx/hit.mp3 on the slam beat (rap) or on the first word (narration); hit_at='t0'|'gb'
                           overrides. RESERVE for the BIG slams (6-7 in a 5 min film), clip ends get whooshes
             tick/shimmer  sfx/tick.mp3 / shimmer.mp3 on the first word (lists, reveals)
             duckbed       narration only: bed down to .35 and low-passed .6 under the phrase
             duckbed_deep  narration only: bed down to .15 (the price in the terms)
    cap    [(display token, level)] caption accents; tokens are the EXACT display tokens incl. punctuation
           ('22%,' 'memory.'), level 1 accent colour, 2 accent + bold, hidden until sung, 1.15x pop, 3 = 2 with a 1.24x pop + pill pulse + hold.
           A token that matches nothing is skipped and the build prints "emph caption token not found".
    vis    picture hits at the slam: 'punch' (+3% scale, +4.5% when big), 'flash' (white .42, under the type), 'shake' (7 px)
    big    1 = one of the 6-8 biggest moments (louder vgain and sub-hit)

BUDGET: about one punchline every 8 s (35 in a 5:40 film), 6-8 big; vary the treatment; put the biggest on the lines
that carry the pitch. Check every cap token against the caption text: ('yes,', 3) on a line whose token is 'yes'
matches nothing, and only the build's "not found" line tells you.
"""
# Punchlines / key words. Anchored to words (line id + first/last word), so they follow any re-timing.
# ops: dropout (drums+bass out, pads stay, slam back on the next beat), dropout_all (everything out: a cappella),
#      dropout_word (beat cut exactly on the word), tapestop (music winds down into the drop), vgain (+dB on the vocal),
#      double (vocal stack), throw (echo of the last word), subhit (boom on the slam), tick, shimmer,
#      duckbed / duckbed_deep (narration: bed down + low-passed)
# cap: display tokens to accent in the caption (level 1 accent, 2 bold+scale, 3 big hit). vis: punch / flash / shake
EMPH = [
 dict(line='n2', frm='three', to='orders', ops=['duckbed', 'tick'], cap=[('3,000', 2)], vis=['punch']),
 dict(line='V1.0', frm='one', to='minute', ops=['vgain', 'double'], cap=[('1', 2), ('minute,', 2)]),
 dict(line='V1.1', frm='quote', to='sign', ops=['throw'], cap=[('sign.', 2)]),
 dict(line='H1.1', frm='awake', to='awake', ops=['dropout', 'vgain', 'double', 'subhit'], cap=[('awake', 3)], vis=['punch', 'flash'], big=1),
 dict(line='o1', frm='twelve', to='month', ops=['duckbed_deep', 'dropout_all'], cap=[('$1,200', 3)], vis=['punch'], big=1),
 dict(line='o2', frm='two', to='weeks', ops=['subhit', 'shimmer'], cap=[('2', 3), ('weeks.', 3)], vis=['flash']),
]
