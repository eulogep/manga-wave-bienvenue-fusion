
import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Manga Wave Design Tokens
        manga: {
          dark: "#131216",
          surface: "#1d1b21",
          surface2: "#29262e",
          coral: "#ff4b33",
          "coral-light": "#ff9a89",
          electric: "#ffb7c5",
          // Legacy aliases preserved for backward compatibility
          purple: "#ff4b33",
          "purple-light": "#ff9a89",
          pink: "#ff4b33",
          "pink-light": "#ff9a89",
          cyan: "#ffb7c5",
          gold: "#ffd95c",
          success: "#a9dfb8",
          error: "#ff4b33",
        },
        wave: {
          bg: "#131216",
          card: "#1d1b21",
          hover: "#29262e",
          border: "#3b3742",
          "border-glow": "rgba(255,75,51,0.35)",
        },
      },
      fontFamily: {
        outfit: ["'Zen Kaku Gothic New'", "system-ui", "sans-serif"],
        inter: ["'Zen Kaku Gothic New'", "system-ui", "sans-serif"],
        japanese: ["'Zen Kaku Gothic New'", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "0.25rem",
        "2xl": "0.25rem",
        "3xl": "0.25rem",
      },
      boxShadow: {
        card: "0 12px 32px -20px rgba(0,0,0,0.9)",
        "glow-purple": "0 0 22px -10px rgba(255,75,51,0.5)",
        "glow-pink": "0 0 22px -10px rgba(255,75,51,0.45)",
        "glow-cyan": "0 0 22px -10px rgba(255,183,197,0.4)",
        "card-hover": "0 20px 48px -24px rgba(0,0,0,0.95)",
        "inner-glow": "inset 0 1px 0 rgba(255,255,255,0.08)",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic": "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
        "shine": "linear-gradient(90deg, transparent, rgba(255,255,255,0.08), transparent)",
        "card-gradient": "linear-gradient(135deg, rgba(255,183,197,0.08) 0%, transparent 50%)",
        "hero-overlay": "linear-gradient(to bottom, rgba(19,18,22,0.3) 0%, rgba(19,18,22,0.7) 50%, rgba(19,18,22,1) 100%)",
        "cover-overlay": "linear-gradient(to top, rgba(19,18,22,1) 0%, rgba(19,18,22,0.6) 50%, transparent 100%)",
        "purple-glow": "radial-gradient(ellipse at center, rgba(255,183,197,0.15) 0%, transparent 70%)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "shimmer": {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "slide-up-fade": {
          from: { opacity: "0", transform: "translateY(24px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-blur-in": {
          from: { opacity: "0", filter: "blur(8px)" },
          to: { opacity: "1", filter: "blur(0)" },
        },
        "float": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        "float-glow": {
          "0%, 100%": { transform: "translateY(0px)", opacity: "0.6" },
          "50%": { transform: "translateY(-8px)", opacity: "1" },
        },
        "glow-pulse": {
          "0%, 100%": { filter: "brightness(1) drop-shadow(0 0 8px rgba(255,183,197,0.4))" },
          "50%": { filter: "brightness(1.15) drop-shadow(0 0 20px rgba(255,183,197,0.8))" },
        },
        "shine-sweep": {
          from: { backgroundPosition: "-200% center" },
          to: { backgroundPosition: "200% center" },
        },
        "pop": {
          "0%": { transform: "scale(0.9)", opacity: "0" },
          "70%": { transform: "scale(1.04)" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "slide-in-right": {
          from: { transform: "translateX(100%)", opacity: "0" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        "ticker": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "gradient-shift": {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        "badge-pulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(34,211,165,0.4)" },
          "50%": { boxShadow: "0 0 0 6px rgba(34,211,165,0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "shimmer": "shimmer 2s linear infinite",
        "slide-up-fade": "slide-up-fade 0.5s cubic-bezier(0.16,1,0.3,1) forwards",
        "fade-blur-in": "fade-blur-in 0.6s ease-out forwards",
        "float": "float 6s ease-in-out infinite",
        "float-glow": "float-glow 4s ease-in-out infinite",
        "glow-pulse": "glow-pulse 2s ease-in-out infinite",
        "shine-sweep": "shine-sweep 3s linear infinite",
        "pop": "pop 0.4s cubic-bezier(0.16,1,0.3,1) forwards",
        "slide-in-right": "slide-in-right 0.35s cubic-bezier(0.16,1,0.3,1)",
        "ticker": "ticker 30s linear infinite",
        "gradient-shift": "gradient-shift 6s ease infinite",
        "badge-pulse": "badge-pulse 2s ease-in-out infinite",
      },
      transitionTimingFunction: {
        "spring": "cubic-bezier(0.16, 1, 0.3, 1)",
        "smooth": "cubic-bezier(0.4, 0, 0.2, 1)",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
