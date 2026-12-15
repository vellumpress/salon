/**
 * Named palettes. The live default is v2 (navy and orange accents).
 * Switch the document back with one attribute: `data-palette="v1"` on <html>.
 * v1 is the 13 Dec handoff, kept intact. Chrome, paper, and the reader
 * daylight clock are not part of the accent swap.
 */

export const V1_PALETTE = {
  id: "v1",
  name: "13 Dec handoff",
  day: {
    ground: "#28508e",
    groundInk: "#f7f0e0",
    groundMuted: "#c1c6cb",
    groundRule: "#5673a0",
    groundGreen: "#8fd0b8",
    paper: "#b9a97f",
    paperInk: "#17140f",
    paperMuted: "#413b2c",
    paperRule: "#958866",
    paperGreen: "#1d5a4a",
    circle: "#8c2b25",
    circleInk: "#f7f0e0",
    circleMuted: "#d9b9ac",
    circleRule: "#a4564e",
    circleGreen: "#8fd0b8",
    grain: "#8c2b25",
  },
  dusk: {
    ground: "#203c68",
    groundInk: "#f7f0e0",
    groundMuted: "#a5acb2",
    groundRule: "#4f6482",
    groundGreen: "#8fd0b8",
    paper: "#948866",
    paperInk: "#17140f",
    paperMuted: "#242018",
    paperRule: "#786e53",
    paperGreen: "#163a30",
    circle: "#6d231e",
    circleInk: "#f7f0e0",
    circleMuted: "#c3a296",
    circleRule: "#8b5049",
    circleGreen: "#8fd0b8",
    grain: "#6e1a10",
  },
  night: {
    ground: "#152033",
    groundInk: "#f7f0e0",
    groundMuted: "#8b8c8d",
    groundRule: "#474e59",
    groundGreen: "#8cc9b1",
    paper: "#625a44",
    paperInk: "#f7f0e0",
    paperMuted: "#dcd5c4",
    paperRule: "#837b66",
    paperGreen: "#8cc9b1",
    circle: "#411815",
    circleInk: "#f7f0e0",
    circleMuted: "#a0887f",
    circleRule: "#694842",
    circleGreen: "#8cc9b1",
    grain: "#ffb27a",
  },
  ink: { dark: "#17140f", light: "#f7f0e0" },
  verdigris: { dark: "#1d5a4a", light: "#8fd0b8", night: "#8cc9b1", deep: "#163a30" },
} as const;

/** v2 accents. Header, paper, and hairlines stay on the v1 clock. */
export const V2_PALETTE = {
  id: "v2",
  name: "Navy and orange",
  navy: "#1f2f5a",
  orange: "#e07b39",
  navyInk: "#f7f0e0",
  navyMuted: "#c1c6cb",
  navyGreen: "#8fd0b8",
  navyTrack: "#3d4d73",
  orangeInk: "#1a1a1a",
  orangeMuted: "#2a1c14",
} as const;

export const PALETTES = { v1: V1_PALETTE, v2: V2_PALETTE } as const;
