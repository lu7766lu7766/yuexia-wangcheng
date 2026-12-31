"""FluidR3 把 MIDI 渲染成 wav（48k 立體聲）。用法：SF2=<FluidR3_GM.sf2> python render94.py mid/a.mid out.wav [秒數]
音色庫：FluidR3_GM（Frank Wen，MIT）。"""
import os, sys
import numpy as np
import pretty_midi as pm
import soundfile as sf
import tinysoundfont as T

SR = 48000


def render(midi, seconds=None, gain=-6):
    syn = T.Synth(samplerate=SR, gain=gain)
    sid = syn.sfload(os.environ['SF2'])
    m = pm.PrettyMIDI(midi)
    events = []
    melodic = iter([c for c in range(16) if c != 9])
    for inst in m.instruments:
        ch = 9 if inst.is_drum else next(melodic)
        syn.program_select(ch, sid, 128 if inst.is_drum else 0, inst.program)
        for k in inst.control_changes:
            syn.control_change(ch, k.number, k.value)
        for n in inst.notes:
            events += [(n.start, 1, ch, n.pitch, n.velocity), (n.end, 0, ch, n.pitch, 0)]
    events.sort()
    end = seconds or max(e[0] for e in events) + 2
    t, out = 0, []
    for at, on, ch, p, v in events + [(end, 2, 0, 0, 0)]:
        k = int(min(at, end) * SR) - t
        if k > 0:
            out.append(np.frombuffer(bytes(syn.generate(k)), np.float32).reshape(-1, 2).copy())
            t += k
        if at > end:
            break
        if on == 1:
            syn.noteon(ch, p, v)
        elif on == 0:
            syn.noteoff(ch, p)
    return np.concatenate(out)


if __name__ == '__main__':
    x = render(sys.argv[1], float(sys.argv[3]) if len(sys.argv) > 3 else None)
    peak = np.abs(x).max()
    sf.write(sys.argv[2], x / peak * .8, SR)
    print(sys.argv[2], round(len(x) / SR, 2), 's', 'raw peak', round(float(peak), 3))
