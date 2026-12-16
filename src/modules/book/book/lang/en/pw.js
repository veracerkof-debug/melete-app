// Book (en): "Worship" course — playing in a team at a service, 12 lessons (author 11.12.2026). Ideas from the Upperroom Source notes, in our own words: no foreign texts or scores.
const tip = (t) => '<aside class="btip"><b>Try it</b>' + t + '</aside>';
const key = (t) => '<aside class="bkey"><b>Remember</b>' + t + '</aside>';

export const S = {
  "bk.part10": "Worship",
  "bk.sec.worship": "Worship",
  "bk.sub.worship": "Team playing at a service. Visible in church mode.",
  "lp.worship.kicker": "Worship",
  "lp.worship.title": "Worship: playing in a team",
  "lp.worship.sub": "12 lessons: role in the band, numbers instead of letters, rhythm, dynamics, pads, parts, spontaneous",
  "lp.worship.lead": "For those who already play and want to serve in a team. Not “how to play cooler”, but how to play so that the song and the people hear what matters: your role, Nashville numbers, key, rhythm, song dynamics, pads, guitar, keys and bass parts, working with the team and free playing in prayer.",
  "lx.open.drone": "Pads (drone)",
  "ls.w1": "Your role in the band",
  "lx.w1.p": "Play the chord with one note in the left hand and three in the right, on beat one of each bar. Metronome 70.",
  "lx.w1.g": "Play only the bass strings of the chord on beat one of each bar. Metronome 70.",
  "lx.w1.b": "Play the root of the chord as a whole note in every bar. Metronome 70.",
  "lx.w1.t": "Start the metronome at 70 and play eight bars where each bar has just one note or one chord.",
  "lx.w1.easy": "The goal is not to “play beautifully” but to hear what is around you and leave space. Fewer notes, more music.",
  "ls.w2": "Numbers instead of letters",
  "lx.w2.p": "Play 4–1–5–6 in C (F C G Am) and in G (C G D Em), one chord per bar.",
  "lx.w2.g": "Play 4–1–5–6 in G (C G D Em) and in D (G D A Bm), one chord per bar.",
  "lx.w2.b": "Play the roots of 4–1–5–6 in C: F C G A, one note per bar.",
  "lx.w2.t": "Say aloud the numbers of the chords in “C G Am F”: 1–5–6–4.",
  "lx.w2.easy": "A number is the order of a note in the scale. The first note is 1, the second is 2, and so on to seven.",
  "ls.w3": "Key and capo",
  "lx.w3.p": "Play 1–5–6–4 in G (G D Em C), then in A (A E F#m D) — same numbers.",
  "lx.w3.g": "Play 1–5–6–4 in G (G D Em C); put a capo on fret 2 and play the same shapes — you get A.",
  "lx.w3.b": "Play the roots of 1–5–6–4 in G (G D E C), then in A (A E F# D).",
  "lx.w3.t": "Open “Theory” and find, on the circle of fifths, the key a tone above G.",
  "lx.w3.easy": "The key is the “height” of the whole song. Move the height — every chord moves, the numbers stay.",
  "ls.w4": "Rhythm at a service",
  "lx.w4.p": "Play chord C on beat one: 4 bars in 4/4, 4 bars in 3/4. Metronome 72.",
  "lx.w4.g": "Strum C down on every beat: 4 bars in 4/4, then 4 bars in 3/4. Metronome 72.",
  "lx.w4.b": "Play C as a whole note: 4 bars in 4/4, then 4 bars in 3/4. Metronome 72.",
  "lx.w4.t": "Tap the screen in 6/8: twice three beats, “one-and-a, two-and-a”.",
  "lx.w4.easy": "Meter is how often the strong beat comes. In 4/4 once in four counts, in 3/4 once in three.",
  "ls.w5": "Chords: sus, add, slash",
  "lx.w5.p": "Play the notes C–F–G (sus4), then C–E–G, then C–D–G (sus2), then C–E–G.",
  "lx.w5.g": "Play the notes C3, F3, G3 (sus4), then C3, E3, G3, then C3, D3, G3 (sus2).",
  "lx.w5.b": "Play the bass walk 1 → 1/3 → 4: C2, E2, F2.",
  "lx.w5.t": "Name aloud which chord was played: Csus4, Csus2, C/E, C.",
  "lx.w5.easy": "Sus is a chord without the “happy” or “sad” note: it is neutral and waits for resolution.",
  "ls.w6": "Song dynamics",
  "lx.w6.p": "Play the same chord three times: quiet in one octave, medium in two, loud in three.",
  "lx.w6.g": "Play one chord three times: quiet — on three bass strings, medium — on five, loud — on all six.",
  "lx.w6.b": "Play the root three times: quiet — one note, medium — note and fifth, loud — note, fifth and octave.",
  "lx.w6.t": "Open pads and press the “Level” button three times: quiet, medium, loud.",
  "lx.w6.easy": "Quieter is not always worse. A quiet verse makes the chorus louder without touching the volume knob.",
  "ls.w7": "Pads and drone",
  "lx.w7.p": "Press pad G, then D, then A: each time hold until the sound is even.",
  "lx.w7.g": "Play three bass strings over the G pad: check that the guitar does not cover the pad.",
  "lx.w7.b": "Play whole-note roots over the G pad; listen whether the bass fights the low end of the pad.",
  "lx.w7.t": "Open pads and switch the layers on one by one: low, middle, high.",
  "lx.w7.easy": "A pad is like a stage backdrop: you only notice it when it is gone. Its job is to tie sounds together, not to draw attention.",
  "ls.w8": "Guitar: rhythm and lead",
  "lx.w8.p": "Left hand — chord C, right hand — three notes of the chord above: E4, G4, C5.",
  "lx.w8.g": "Play C–G–Am–F on the three low strings (D, A, low E), then on the three high strings (G, B, high E).",
  "lx.w8.b": "Play roots C G A F while the guitarist plays low strings; check that the low end is not doubled.",
  "lx.w8.t": "Name aloud which strings sound as rhythm and which as lead.",
  "lx.w8.easy": "Rhythm is the “bed” of the song, lead is the “pillow” on top. The bed must be firm, the pillow soft.",
  "ls.w9": "Keys: hands and pedal",
  "lx.w9.p": "Left hand: C2+G2, G1+D2, A1+E2, F1+C2; right hand: chords C, G, Am, F. Metronome 66.",
  "lx.w9.g": "Play C–G–Am–F once per bar under metronome 66; check that the changes are clean.",
  "lx.w9.b": "Play whole-note roots while the keys change the pedal: the changes match yours.",
  "lx.w9.t": "Tap the rhythm on the screen: left on “one”, right on the “and” of beat two. Metronome 66.",
  "lx.w9.easy": "The left hand is like a bass guitar, the right is like a guitar. One hand is the base, the other the decoration.",
  "ls.w10": "Bass: the foundation",
  "lx.w10.p": "Left hand plays the bass line 4–1–5–6: F1, C2, G1, A1. Metronome 72.",
  "lx.w10.g": "Play C G Am F keeping the bass note of each chord on beat one.",
  "lx.w10.b": "Play 4–1–5–6 in C (F1 C2 G1 A1) as whole notes, then eighths, then root and fifth. Metronome 72.",
  "lx.w10.t": "Tap the kick rhythm (beats one and three) and play the bass in the same places.",
  "lx.w10.easy": "Bass is like the foundation of a house: you do not see it, but without it everything collapses. Good bass is the one you do not notice until it is gone.",
  "ls.w11": "Playing with the team",
  "lx.w11.p": "Play C–G–Am–F, leaving a pause on beat one of every second bar. Metronome 68.",
  "lx.w11.g": "Play chords C–G–Am–F, leaving a pause on beat four of every bar. Metronome 68.",
  "lx.w11.b": "Play roots C–G–Am–F, skipping the first bar of each phrase and coming back on the second. Metronome 68.",
  "lx.w11.t": "Start the metronome at 68 and count aloud the bars where a pause is needed.",
  "lx.w11.easy": "A team plays together when everyone hears the others. If you cannot hear — play quieter or do not play.",
  "ls.w12": "Spontaneous",
  "lx.w12.p": "Over the G pad play root G2 and third B3, then D4; change no more than once per four counts.",
  "lx.w12.g": "Over the G pad play sparse notes G3, B3, D4 on the high strings; pause for at least four counts.",
  "lx.w12.b": "Over the G pad play sparse whole notes G1 and D2; watch the pauses.",
  "lx.w12.t": "Open pads, choose G and change the level: quiet, medium, loud and back.",
  "lx.w12.easy": "It is not “play everything you know”, it is “let the sound breathe”. The simpler, the better."
};
export const TERMS = {};
export const CH = [
  { id: "w1", t: "Your role in the band", s: "Serve the song, not yourself", src: '', h: `
<p>A song sounds good when everyone plays what <b>it</b> needs, not what they can. If guitars, keys and drums already fill the space, a “busy” part on one more instrument breaks the whole. A good question before you start: what does the song need right now?</p>
<p>Simple does not mean bad. Whole notes on bass, one chord per bar on keys, steady rhythm on guitar — this is the base everything else stands on. Save the bright stuff for a special place, otherwise it tires both the band and the room by the end.</p>${key("Play no more than the song needs. Simple and exact beats complex and late.")}${tip("Pick a familiar song and play only the essentials: bass in whole notes, guitar and keys on beat one.")}
` },
  { id: "w2", t: "Numbers instead of letters", s: "The Nashville system: saying “4–1–5–6”", src: '', h: `
<p>A music director says: “chorus is 4–1–5–6”. These are <b>Nashville numbers</b>: chords are named by the number of the major scale degree. In C major: <b>1</b> — C, <b>2</b> — Dm, <b>3</b> — Em, <b>4</b> — F, <b>5</b> — G, <b>6</b> — Am, <b>7</b> — diminished.</p>
<p>The advantage: “4–1–5–6” is the same in every key. In G major it is C–G–D–Em, in D major — G–D–A–Bm. Learn the numbers once and play a song in any key without a new list of letters. Related pairs 1 and 6, 2 and 4, 3 and 5 differ by one note only.</p>${key("1, 4, 5 — major; 2, 3, 6 — minor; 7 — diminished. “4–1–5–6” in C is F–C–G–Am.")}${tip("Play 4–1–5–6 in C, then in G; hear that the movement is the same.")}
` },
  { id: "w3", t: "Key and capo", s: "Play the song where it is comfortable to sing and play", src: '', h: `
<p>The key is chosen for the <b>voice</b>: the leader should be comfortable, not the guitarist. Songs are often moved a tone or two. Numbers from the last lesson let you move a song without writing a new chart.</p>
<p>On guitar the key can be changed with a capo: same shapes, higher sound. On keys — play the same numbers from another note. On bass — move the roots. Agree beforehand: “we play in A, guitar with capo on fret 2, shapes from G”.</p>${key("A capo on fret n raises every chord by n semitones. The numbers stay the same.")}${tip("Play 1–5–6–4 in G, then in A: hear the rise by a tone with the same pattern.")}
` },
  { id: "w4", t: "Rhythm at a service", s: "Meters 4/4, 6/8, 3/4 and counting", src: '', h: `
<p>4/4 has four beats per bar: even, “businesslike”. 6/8 has six eighths in groups of three: “one-and-a, two-and-a” — a swaying, dance-like feel. 3/4 has three beats: “one-two-three” — a hymn-like feel. These are three different “breaths”; do not mix them.</p>
<p>The metronome is a friend: it builds an inner pulse and helps you be on the beat, not behind it. Groups for odd meters: 5/4 — 3+2, 7/8 — 4+3. Count aloud in groups, not in a row.</p>${key("4/4 — four beats; 6/8 — two groups of three; 3/4 — three beats; 5/4 = 3+2; 7/8 = 4+3.")}${tip("Start the metronome and play one chord on “one” in 4/4, then in 3/4, then in 6/8.")}
` },
  { id: "w5", t: "Chords: sus, add, slash", s: "Three ways to widen the “basic” chords", src: '', h: `
<p><b>Sus</b> (suspended): the third is replaced by the fourth (sus4: C–F–G) or the second (sus2: C–D–G). The chord “asks” to resolve into the plain one. <b>Add9</b>: a second is added above a major triad; it sounds “open”.</p>
<p>A <b>slash chord</b> C/E reads: chord C, bass note E. It is played when you need a smooth bass line (1 → 1/3 → 4). The right bass note matters more than a lush chord: let keys and guitar hold C while the bass walks by steps.</p>${key("Sus: second or fourth instead of the third. Slash: chord on the left, bass note on the right.")}${tip("Play C, Csus4, C, then C, Csus2, C and hear how sus “asks” to return.")}
` },
  { id: "w6", t: "Song dynamics", s: "In steps, not on a swing", src: '', h: `
<p>A song is a journey: quiet verse, bigger chorus, tense bridge, a “breath out” at the end. Dynamics are raised in <b>steps</b>: each next section is a bit fuller than the last. If you start loud and busy, there is nowhere to grow.</p>
<p>A simple set of steps: quiet — low and middle registers only, top closed; medium — normal sound; loud — more top notes, brighter, wider. Save the brightest for the biggest section. Before the end a “breath out” can help: go down or remove some sounds, then play the last time fuller.</p>${key("Grow in steps: quiet → medium → loud. The brightest is for the biggest section.")}${tip("Turn on a pad and press the “Level” button: hear three levels of the same sound.")}
` },
  { id: "w7", t: "Pads and drone", s: "Layers, entrance and exit", src: '', h: `
<p>A <b>pad</b> is a sustained background sound: it fills the space under the playing and the vocal. A pad is built in layers: low (dark, centered), middle and high (brighter, wider). Cut the low end of a pad so it does not fight the bass, and soften the top so it does not disturb the vocal.</p>
<p>Pad dynamics are changed by <b>brightness</b> (closed filter — quieter, open — brighter) and by switching layers. The entrance is slow, so the sound “grows” from silence. When changing key, leave one sound, move smoothly, and only then add layers. Neighboring keys (G → D, D → A) move softly; distant ones (E → D) need a pause.</p>${key("Pad: slow entrance, low end cut, dynamics by brightness and layers. Neighboring keys — a soft change.")}${tip("Start a pad on G; add the high layer; then move to D and hear that it sounds softer than a move to F♯.")}
` },
  { id: "w8", t: "Guitar: rhythm and lead", s: "Low strings — rhythm, high strings — line", src: '', h: `
<p>A guitar has two roles in a team. <b>Rhythm</b> lives on the bass strings — D, A and low E: it holds the chords and does not get in the way. <b>Lead</b> lives on the high strings — E, B and G: short lines, chords on the top strings, answers to the vocal.</p>
<p>When there is one guitarist, they switch: verse — rhythm (low), chorus — full chords, intro — single notes on the top strings. Rolling the tone knob down cuts brightness: the sound is softer and sits under the pad. Extra notes of a chord are dropped when the keys already play the same harmony.</p>${key("Rhythm — bass strings D, A, low E. Lead — top strings E, B, G. Do not play extra notes.")}${tip("Play C–G–Am–F only on the three low strings, then only on the three high strings; hear where “rhythm” and “lead” are.")}
` },
  { id: "w9", t: "Keys: hands and pedal", s: "Left hand — foundation, right hand — melody and colour", src: '', h: `
<p>A pianist has bass, chords and melody all at once. To avoid overload, the hands share the work: the <b>left</b> holds the base (root and fifth, sometimes a slash note), the <b>right</b> plays a chord or melody above. The hands should be independent: they have different rhythms and need not coincide.</p>
<p>The <b>sustain</b> pedal prolongs sound, but holding it all the time makes chords blur into mush. The rule: <b>release and press again</b> on every chord change. Change the pedal by chords, not by melody notes. In time it becomes a habit.</p>${key("Left — root and fifth; right — chord above. Pedal: release and press on every chord change.")}${tip("Play C–G–Am–F: left — root and fifth, right — chord; change the pedal on every chord.")}
` },
  { id: "w10", t: "Bass: the foundation", s: "Lock in with the drums and do not overplay", src: '', h: `
<p>Bass is the glue of the band. When it is missing, people feel that “something is off” without knowing what. Two main tasks: know the next chord and <b>lock in with the kick</b>. When that works you can play simply: whole notes, root and fifth, steady eighths.</p>
<p>Bass dynamics change by <b>where you play</b> and <b>technique</b>: fingers — softer, pick — sharper; closer to the neck — rounder, near the bridge — thinner. On a build the bass moves higher up the neck, in the finale it comes back down. Save bright effects for the biggest section.</p>${key("Know the next chord and lock in with the kick. Play little: whole notes, root, fifth.")}${tip("Play roots of 4–1–5–6 as whole notes, then eighths, then with the fifth: hear how the feel changes.")}
` },
  { id: "w11", t: "Playing with the team", s: "Listen, agree, give signals", src: '', h: `
<p>Two habits of a strong team: <b>look at each other</b> and <b>listen to everyone</b>. The pianist shows with a hand where the chord goes; the drummer shows with the kick which pattern comes; the leader nods when to change sections. Agree beforehand: who plays what, where the pause is, how to end.</p>
<p>Offer an idea to the leader in words and in advance, not in the middle of a song. A pause is also music: knowing when not to play matters as much as playing. Coming to rehearsal, learn the parts and ask: “what do we want today: play exactly like the recording or is there room to improvise?”</p>${key("Look and listen. Ideas — beforehand and in words. Know when not to play.")}${tip("Play a song as a duo: agree who plays in the verse, who in the chorus, and who gives the sign to change.")}
` },
  { id: "w12", t: "Spontaneous", s: "Prayer and free playing outside the chart", src: '', h: `
<p>In spontaneous moments there is no ready chart. <b>Simple</b> helps here: one sounding pad, slow movement between two or three chords, a quiet melody from scale notes. The band listens to the leader and follows, not leads.</p>
<p>Working tools: a pad in the key of the song; root and third on top as a “chord” for a quiet moment; drone layers an octave below and above to slowly “lift” the moment; a “breath out” — return to a single sound. Know beforehand two or three keys you can move to if the leader asks.</p>${key("Spontaneous: pad, two or three chords, a quiet melody. Listen to the leader and follow.")}${tip("Start a pad on G, add and remove layers while playing a quiet melody from the notes of the G major scale.")}
` },
];
