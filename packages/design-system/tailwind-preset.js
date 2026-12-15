/** @type {import('tailwindcss').Config} */
export default {
  theme: {
    extend: {
      colors: {
        photo: 'var(--photo)',
        canvas: 'var(--canvas)',
        surface: {
          DEFAULT: 'var(--surface)',
          secondary: 'var(--surface-secondary)',
          hover: 'var(--surface-hover)',
          selected: 'var(--surface-selected)',
        },
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
        ink: {
          DEFAULT: 'var(--ink)',
          secondary: 'var(--ink-secondary)',
          tertiary: 'var(--ink-tertiary)',
        },
        // Lime fill; always pair with text-accent-ink.
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          ink: 'var(--accent-ink)',
        },
        // Interactive: links, focus rings, selection.
        link: {
          DEFAULT: 'var(--link)',
          hover: 'var(--link-hover)',
          subtle: 'var(--link-subtle)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          subtle: 'var(--danger-subtle)',
        },
        success: {
          DEFAULT: 'var(--success)',
          subtle: 'var(--success-subtle)',
        },
        warning: {
          DEFAULT: 'var(--warning)',
          subtle: 'var(--warning-subtle)',
        },
        info: {
          DEFAULT: 'var(--info)',
          subtle: 'var(--info-subtle)',
        },
        chart: {
          1: 'var(--chart-1)',
          2: 'var(--chart-2)',
          3: 'var(--chart-3)',
          4: 'var(--chart-4)',
          muted: 'var(--chart-muted)',
        },
      },
      fontFamily: {
        sans: ['var(--font-ui)'],
        speed: ['var(--font-speed)'],
      },
      fontSize: {
        xs: ['var(--p-font-size-300)', { lineHeight: 'var(--p-font-line-height-400)' }],
        sm: ['var(--p-font-size-325)', { lineHeight: 'var(--p-font-line-height-500)' }],
        base: ['var(--p-font-size-350)', { lineHeight: 'var(--p-font-line-height-500)' }],
        lg: ['var(--p-font-size-450)', { lineHeight: 'var(--p-font-line-height-600)' }],
        xl: ['var(--p-font-size-600)', { lineHeight: 'var(--p-font-line-height-800)' }],
        '2xl': ['var(--title-size)', { lineHeight: 'var(--title-line)' }],
      },
      fontWeight: {
        normal: 'var(--p-font-weight-regular)',
        medium: 'var(--p-font-weight-medium)',
        semibold: 'var(--p-font-weight-semibold)',
        bold: 'var(--p-font-weight-bold)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        xs: 'var(--shadow-sm)',
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        focus: '0 0 0 3px var(--link-subtle)',
      },
      transitionTimingFunction: {
        DEFAULT: 'var(--p-motion-ease)',
      },
      transitionDuration: {
        DEFAULT: 'var(--motion-duration)',
      },
    },
  },
};
