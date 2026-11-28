/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#0f172a",
        "primary-foreground": "#ffffff",
        background: "#f8fafc",
        surface: "#ffffff",
        foreground: "#0f172a",
        muted: "#475569",
        border: "#cbd5e1",
        "border-subtle": "#e2e8f0",
        danger: "#b91c1c",
        "danger-bg": "#fef2f2",
        "danger-border": "#fecaca",
        success: "#047857",
        "success-bg": "#ecfdf5",
        "success-border": "#a7f3d0",
        warning: "#92400e",
        "warning-bg": "#fffbeb",
        "warning-border": "#fde68a",
      },
      borderRadius: {
        sm: "6px",
        md: "8px",
        lg: "12px",
      },
      fontSize: {
        xs: ["12px", { lineHeight: "18px" }],
        sm: ["14px", { lineHeight: "21px" }],
        base: ["15px", { lineHeight: "23px" }],
        lg: ["18px", { lineHeight: "27px" }],
        xl: ["22px", { lineHeight: "32px" }],
        "2xl": ["24px", { lineHeight: "35px" }],
      },
    },
  },
  plugins: [],
};
