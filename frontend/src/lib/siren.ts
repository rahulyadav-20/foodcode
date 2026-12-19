/**
 * A wailing siren made by the browser, so no sound file is needed: ordinary for
 * five seconds, then loud. It is timed on the audio clock, so it turns loud on
 * time in a background tab too. It rings until stopped, or for `seconds`.
 * Returns what stops it.
 */
export function startSiren(context: BaseAudioContext, seconds?: number): () => void {
  const now = context.currentTime;
  const loudAt = now + 5;

  const tone = context.createOscillator();
  tone.type = "sawtooth";
  tone.frequency.value = 900;

  // The wail: the pitch climbs and falls, twice as fast once it is loud.
  const wail = context.createOscillator();
  const depth = context.createGain();
  wail.frequency.setValueAtTime(1, now);
  wail.frequency.setValueAtTime(2, loudAt);
  depth.gain.value = 300;
  wail.connect(depth).connect(tone.frequency);

  const volume = context.createGain();
  volume.gain.setValueAtTime(0.15, now);
  volume.gain.setValueAtTime(0.15, loudAt);
  volume.gain.linearRampToValueAtTime(1, loudAt + 0.1);
  tone.connect(volume).connect(context.destination);

  tone.start(now);
  wail.start(now);
  if (seconds) {
    tone.stop(now + seconds);
    wail.stop(now + seconds);
  }
  return () => {
    tone.stop();
    wail.stop();
    volume.disconnect();
  };
}

/**
 * Buzzes the phone from when the siren turns loud, until stopped or for
 * `seconds` in all. Android phones can do this; iPhones give web pages no
 * vibration, and computers have no motor. Returns what stops it.
 */
function startBuzz(seconds?: number): () => void {
  if (!("vibrate" in navigator)) return () => {};
  const buzz = () => navigator.vibrate([700, 300, 700, 300]);
  let again: ReturnType<typeof setInterval> | undefined;
  // That pattern lasts two seconds, so it is asked for again as it ends.
  const first = setTimeout(() => {
    buzz();
    again = setInterval(buzz, 2000);
  }, 5000);
  const stop = () => {
    clearTimeout(first);
    clearInterval(again);
    navigator.vibrate(0);
  };
  if (seconds) setTimeout(stop, seconds * 1000);
  return stop;
}

/** The siren, with the phone buzzing once it turns loud. Returns what stops both. */
export function startAlarm(context: AudioContext, seconds?: number): () => void {
  const sound = startSiren(context, seconds);
  const buzz = startBuzz(seconds);
  return () => {
    sound();
    buzz();
  };
}
