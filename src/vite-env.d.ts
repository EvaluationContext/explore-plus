/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `fixture` or `rayfin`. Unset means fixture unless Rayfin env vars are present. See src/mode.ts. */
  readonly VITE_EXPLORE_MODE?: string;
  /** Rayfin API base URL (e.g. http://localhost:5168). */
  readonly VITE_RAYFIN_API_URL?: string;
  /** Rayfin publishable key (pk-...). */
  readonly VITE_RAYFIN_PUBLISHABLE_KEY?: string;
  /** Fabric workspace ID — maps to FabricAuthOptions.workspaceId. */
  readonly VITE_FABRIC_WORKSPACE_ID?: string;
  /** Fabric/Rayfin item ID — maps to FabricAuthOptions.projectId. */
  readonly VITE_FABRIC_ITEM_ID?: string;
  /** The deployed models, from RAYFIN_PUBLIC_MODELS in rayfin/.env. See src/model/registry.ts for the format. */
  readonly VITE_RAYFIN_MODELS?: string;
  /** `off` turns Format off, from RAYFIN_PUBLIC_FORMAT in rayfin/.env. See src/editor/format-dax.ts. */
  readonly VITE_RAYFIN_FORMAT?: string;
  /** `on` offers Platform checks on the Help tab, from RAYFIN_PUBLIC_PLATFORM_CHECKS in rayfin/.env. See src/spikes/available.ts. */
  readonly VITE_RAYFIN_PLATFORM_CHECKS?: string;
  /** `off` withholds the Linked table and PivotTable exports. Only the demo build sets it. See vite.config.ts. */
  readonly VITE_EXPLORE_CONNECTED_EXPORTS?: string;
  /** Fabric portal base URL (e.g. https://app.fabric.microsoft.com/). */
  readonly VITE_FABRIC_PORTAL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
