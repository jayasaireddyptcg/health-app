/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        teal: { 50: "#f0fdfa", 100: "#ccfbf1", 500: "#0A9396", 600: "#008286", 700: "#005F73", 800: "#004652" },
        coral: { 50: "#fff7ed", 100: "#ffedd5", 500: "#E86830", 600: "#c2521a", 700: "#BB3E03" },
        prana: { bg: "#F8F8F6", warm: "#F3F1ED", cool: "#F0F4F8", border: "#E8E6E1" },
      },
      fontFamily: {
        display: ['"Fraunces"', "serif"],
        body: ['"Outfit"', "sans-serif"],
        mono: ['"IBM Plex Mono"', "monospace"],
      },
    },
  },
  plugins: [],
};
