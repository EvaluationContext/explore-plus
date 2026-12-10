/**
 * Whether Platform checks is offered on the Help tab. It is a tool for the person deploying the app, to find
 * out what the platform allows: it queries every registered model and calls DAX Formatter once. So it is off
 * unless a deployment turns it on with `RAYFIN_PUBLIC_PLATFORM_CHECKS=on` in rayfin/.env, and a build with it
 * off does not hold its code.
 */
export const PLATFORM_CHECKS_AVAILABLE = import.meta.env.VITE_RAYFIN_PLATFORM_CHECKS === "on";
