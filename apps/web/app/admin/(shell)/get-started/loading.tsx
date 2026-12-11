// Each section needs its own boundary: on a client navigation only the
// segment below the shared admin layout re-renders, so the shell-level
// loading.tsx does not cover it.
export { default } from "../loading";
