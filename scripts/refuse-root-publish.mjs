console.error(
  "This monorepo root is a private workspace, not an npm SDK package. Public release uses the scoped @mobinkaram/ucs-* packages through the protected GitHub release workflow after `pnpm release:ready` passes. See RELEASE_GUIDE.md.",
);
process.exitCode = 1;
