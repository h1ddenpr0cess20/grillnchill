/**
 * A floor that curves up into a wall, from its profile: `[radius, height]`
 * pairs out from the middle, and the height read off between them.
 */
export function floorFrom(profile) {
  return (r) => {
    if (r <= profile[0][0]) return profile[0][1];
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
      if (r <= r1) return y0 + ((y1 - y0) * (r - r0)) / (r1 - r0);
    }
    return profile[profile.length - 1][1];
  };
}
