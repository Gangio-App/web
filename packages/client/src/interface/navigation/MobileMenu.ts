import { createContext } from "solid-js";

export const MobileMenu = createContext<{ mobile: () => boolean; open: () => void }>();
