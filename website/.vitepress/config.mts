import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

const base = "/Universal-Communication-SDK/";
const host = "https://mobin-karam.github.io";
const link = (text: string, slug: string) => ({ text, link: `/guide/${slug}` });

export default withMermaid(
  defineConfig({
    title: "Universal Communication SDK",
    description:
      "Architecture, integration guides, and verified alpha status for a tenant-scoped SMS SDK.",
    lang: "en-US",
    base,
    cleanUrls: true,
    lastUpdated: true,
    head: [
      ["meta", { name: "theme-color", content: "#172033" }],
      ["meta", { property: "og:type", content: "website" }],
      [
        "meta",
        { property: "og:site_name", content: "Universal Communication SDK" },
      ],
    ],
    transformHead({ pageData }) {
      const path =
        pageData.relativePath === "index.md"
          ? ""
          : pageData.relativePath.replace(/\.md$/, "");
      return [["link", { rel: "canonical", href: `${host}${base}${path}` }]];
    },
    themeConfig: {
      logo: "/mark.svg",
      siteTitle: "UCS",
      nav: [
        { text: "Start", link: "/guide/getting-started" },
        { text: "Guides", link: "/guide/nextjs" },
        { text: "Architecture", link: "/reference/01-Master-Architecture" },
        { text: "Mock lab", link: "/lab" },
        { text: "Configurator", link: "/configurator" },
        { text: "Release status", link: "/status" },
      ],
      sidebar: [
        {
          text: "Start",
          items: [
            { text: "Home", link: "/" },
            link("Getting started", "getting-started"),
            link("Installation", "installation"),
            { text: "Mock lab", link: "/lab" },
            { text: "Configurator", link: "/configurator" },
            { text: "Current status", link: "/status" },
          ],
        },
        {
          text: "Integrate",
          items: [
            link("Next.js", "nextjs"),
            link("React", "react"),
            link("SQLite", "sqlite"),
            link("Database adapters", "database-adapters"),
            link("ORM adapters", "orm-adapters"),
            link("Examples", "examples"),
          ],
        },
        {
          text: "Use the SDK",
          items: [
            link("SMS providers", "providers"),
            link("Feature configuration", "features"),
            link("Text templates", "templates"),
            link("Components", "components"),
            link("React hooks", "react-hooks"),
            link("API reference", "api"),
            link("Automation", "automation"),
            link("Queue and scheduler", "queue"),
            link("CLI", "cli"),
          ],
        },
        {
          text: "Operate",
          items: [
            link("Security", "security"),
            link("Multi-tenancy", "multi-tenancy"),
            link("Deployment", "deployment"),
            link("Troubleshooting", "troubleshooting"),
            link("Contributing", "contributing"),
            link("Changelog", "changelog"),
          ],
        },
        {
          text: "Architecture source",
          collapsed: true,
          items: [
            {
              text: "Master architecture",
              link: "/reference/01-Master-Architecture",
            },
            {
              text: "Design specification",
              link: "/reference/02-Software-Design-Specification",
            },
            {
              text: "Monorepo and integration",
              link: "/reference/03-Monorepo-and-Integration",
            },
            { text: "Feature catalog", link: "/reference/04-Feature-Catalog" },
            {
              text: "Provider adapters",
              link: "/reference/05-Adapters-and-Providers",
            },
            {
              text: "Data and reliability",
              link: "/reference/06-Data-and-Reliability",
            },
            { text: "API design", link: "/reference/07-API" },
            {
              text: "Security and tenancy",
              link: "/reference/08-Security-and-Tenancy",
            },
            { text: "Frontend design", link: "/reference/09-Frontend" },
            {
              text: "CLI and configuration",
              link: "/reference/10-CLI-and-Configuration",
            },
            {
              text: "Testing roadmap",
              link: "/reference/11-Testing-and-Roadmap",
            },
            {
              text: "Next.js and SQLite runbook",
              link: "/reference/12-NextJS-SQLite-Runbook",
            },
            {
              text: "Decisions and sources",
              link: "/reference/13-ADR-and-Sources",
            },
            { text: "Traceability", link: "/reference/14-Traceability" },
          ],
        },
      ],
      search: { provider: "local" },
      socialLinks: [
        {
          icon: "github",
          link: "https://github.com/Mobin-Karam/Universal-Communication-SDK",
        },
      ],
      footer: {
        message:
          "Architecture and alpha implementation. Live provider behavior is not yet verified.",
        copyright: "MIT License",
      },
      editLink: {
        pattern:
          "https://github.com/Mobin-Karam/Universal-Communication-SDK/edit/main/website/:path",
      },
    },
  }),
);
