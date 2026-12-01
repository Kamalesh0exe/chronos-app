/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        chronos: {
          bg: "#090c15",
          sidebar: "#0c101d",
          surface: "#101626",
          elevated: "#161e33",
          border: "#1e2742",
          borderHover: "#2e3b63",
          accent: "#6366f1",
        },
      },
    },
  },
  plugins: [],
};
