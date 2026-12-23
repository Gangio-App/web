import { createContext } from "solid-js";

export const MobileMenu = createContext<{
  mobile: () => boolean;
  /** Show the server and channel list */
  open: () => void;
  /** The member list on phones: closed until asked for, and again in every chat */
  members: () => boolean;
  setMembers: (open: boolean) => void;
}>();
