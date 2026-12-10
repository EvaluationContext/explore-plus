import { createLightTheme, type BrandVariants, type Theme } from "@fluentui/react-components";

/** A Fluent brand ramp around the Fabric teal used in the design (#117865 at step 80). */
const exploreBrand: BrandVariants = {
    10: "#020403",
    20: "#0e1b18",
    30: "#122d27",
    40: "#133a32",
    50: "#13473d",
    60: "#125549",
    70: "#106355",
    80: "#117865",
    90: "#2b8674",
    100: "#439483",
    110: "#5aa293",
    120: "#71b0a2",
    130: "#89beb2",
    140: "#a1ccc2",
    150: "#b9dad3",
    160: "#d2e9e3",
};

/** Theme for the Fluent components the app uses (dialogs, tooltips). The shell itself is styled by src/styles/tokens.css. */
export const exploreTheme: Theme = {
    ...createLightTheme(exploreBrand),
    fontFamilyBase: '"Segoe UI", "Segoe UI Variable Text", system-ui, sans-serif',
};
