/** One palette per chapter. Colour drains as the story goes on. */
export interface Palette {
  sky: [string, string, string]; sun: string; sunAt: [number, number]; far: string; mid: string; near: string;
  ground: string; groundEdge: string; trimA: string; trimB: string;
  ink: string; coat: string; light: string; balloon: string;
}
export const PALETTES: Record<number, Palette> = {
  1: {
    sky: ['#51406b', '#c9707a', '#f7c48c'], sun: '#ffe3b0', sunAt: [660, 330], far: '#a9617a', mid: '#7d4a6c', near: '#5a3859',
    ground: '#33213d', groundEdge: '#43294c', trimA: '#fbe6c2', trimB: '#cf4b45',
    ink: '#1f1429', coat: '#2b1c39', light: '#ffdf9a', balloon: '#e5383b',
  },
  // Later in the evening. A little paler, and the reds have begun to go.
  2: {
    sky: ['#3f4470', '#9c7f9e', '#ecc3a0'], sun: '#fff0d0', sunAt: [250, 380], far: '#8b7296', mid: '#665680', near: '#4a4166',
    ground: '#2a2540', groundEdge: '#3a3352', trimA: '#f1e6d3', trimB: '#3f8088',
    ink: '#1f1429', coat: '#2b1c39', light: '#ffe2a6', balloon: '#e5383b',
  },
  // Winter, and one cold light.
  3: {
    sky: ['#1e2740', '#465a78', '#93a3b0'], sun: '#dfe9f0', sunAt: [480, 250], far: '#4a5b77', mid: '#36445f', near: '#27324b',
    ground: '#171d30', groundEdge: '#252e47', trimA: '#dde3e8', trimB: '#5b7290',
    ink: '#1f1429', coat: '#2b1c39', light: '#f3ead0', balloon: '#e5383b',
  },
  // Nearly grey. The balloon is the only red thing left.
  4: {
    sky: ['#4c4f57', '#85888d', '#bcbab5'], sun: '#e6e4de', sunAt: [700, 300], far: '#8d8f93', mid: '#74767c', near: '#5c5e66',
    ground: '#34363d', groundEdge: '#44464e', trimA: '#dcdad4', trimB: '#96979b',
    ink: '#1f1429', coat: '#2b1c39', light: '#efe3c4', balloon: '#e5383b',
  },
  // Morning.
  5: {
    sky: ['#7fa3b5', '#f0c9a4', '#ffe9c4'], sun: '#fff6dc', sunAt: [300, 330], far: '#d9a98f', mid: '#b98377', near: '#8f6168',
    ground: '#4d3646', groundEdge: '#604556', trimA: '#fff3da', trimB: '#d9584f',
    ink: '#1f1429', coat: '#2b1c39', light: '#fff0c0', balloon: '#e5383b',
  },
};
