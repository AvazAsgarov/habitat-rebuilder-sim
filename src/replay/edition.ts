/**
 * Runs with the same number can be compared: the same keys give the same drive. Raise it by one when a
 * release changes the physics, a robot or the course of a drill. Then the best runs of the release
 * before stay visible, but nobody has to beat them. A release without such a change keeps the number,
 * and every player keeps the best runs.
 */
export const EDITION = 2;
