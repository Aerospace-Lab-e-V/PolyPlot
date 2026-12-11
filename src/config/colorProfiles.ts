/** A fixed list of colors that is assigned to the material color entries in order. */
export type ColorProfile = {
  id: string
  name: string
  colors: string[]
  /** Only offered while the attribution key is unlocked (a convenience gate in the editor, not a secret). */
  requiresKey?: boolean
}

export const COLOR_PROFILES: ColorProfile[] = [
  { id: 'okabe-ito', name: 'Okabe-Ito (colorblind safe)', colors: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#000000'] },
  { id: 'tableau-10', name: 'Tableau 10', colors: ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'] },
  { id: 'aerospace-lab', name: 'Aerospace Lab', requiresKey: true, colors: ['#219DD3', '#D69D20', '#3BD420', '#B52ED6', '#7BBFD9', '#E3B768', '#85E064', '#CE82E0'] },
]
