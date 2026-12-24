/* How every strip of tape comes and goes: laid down from the left, still, pulled off to the right. */
const [NONE, ALL, GONE] = [
  'inset(-20% 100% -20% -5%)',
  'inset(-20% -5% -20% -5%)',
  'inset(-20% -5% -20% 100%)',
];

/** Seconds from and to; without `to` the strip stays. */
function lay(timeline, strip, from, to) {
  timeline.fromTo(
    strip,
    { clipPath: NONE },
    { clipPath: ALL, duration: 0.42, ease: 'expo.out' },
    from,
  );
  if (to) timeline.to(strip, { clipPath: GONE, duration: 0.22, ease: 'power3.in' }, to - 0.24);
}
