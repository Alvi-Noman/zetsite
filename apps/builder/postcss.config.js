import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import canvasBreakpoints from './postcss-canvas-breakpoints.js';

export default {
  // canvasBreakpoints runs after Tailwind so it sees the generated responsive variants.
  plugins: [tailwindcss(), autoprefixer(), canvasBreakpoints()],
};
