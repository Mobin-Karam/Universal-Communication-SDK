import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import Landing from "../components/Landing.vue";
import MockLab from "../components/MockLab.vue";
import Configurator from "../components/Configurator.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("Landing", Landing);
    app.component("MockLab", MockLab);
    app.component("Configurator", Configurator);
  },
} satisfies Theme;
